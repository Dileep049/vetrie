import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { AdmissionModel } from '../models/Admission.js'
import { CampusTourModel, type ICampusTour } from '../models/CampusTour.js'
import { withTimestamps } from '../models/base.js'
import { AppError, parseListQuery, paginate, sortItems } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'

const ELIGIBLE_STATUSES = new Set([
  'enquiry_interested',
  'counselling',
  'campus_visit',
  'interested', // legacy alias if any
])

async function invalidateCaches() {
  await Promise.all([
    cacheDelPattern('cache:*/campus-tours*'),
    cacheDelPattern('cache:*/admissions*'),
    cacheDelPattern('cache:*/school/*'),
  ])
}

function tourCapacity(type: 'group' | 'individual', capacity?: number): number {
  if (type === 'individual') return 1
  return Math.max(1, Number(capacity) || 20)
}

export const campusTourService = {
  async list(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const { page, limit, search, sortBy, sortOrder, status, extra } = parseListQuery(req.query as Record<string, unknown>)
    const filter: Record<string, unknown> = { ...tenantFilter }
    if (status) filter.status = status
    if (extra.type) filter.type = extra.type

    let items = await CampusTourModel.find(filter).lean()
    if (search) {
      const q = search.toLowerCase()
      items = items.filter((t) =>
        [t.title, t.guideName, t.meetingPoint, t.notes]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q)),
      )
    }
    const order: 'asc' | 'desc' = sortOrder === 'asc' ? 'asc' : 'desc'
    const sorted = sortItems(items as unknown as Record<string, unknown>[], sortBy, order)
    return paginate(sorted, page, limit)
  },

  async getById(req: AuthRequest, id: string) {
    const tenantFilter = buildTenantFilter(req)
    const tour = await CampusTourModel.findOne({ id, ...tenantFilter }).lean()
    if (!tour) throw new AppError(404, 'Campus tour not found')
    return tour
  },

  async create(req: AuthRequest, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const type = (body.type === 'group' ? 'group' : 'individual') as 'group' | 'individual'
    const id = `tour-${uuidv4().slice(0, 8)}`
    const doc = withTimestamps({
      id,
      tenantId: tenantFilter.tenantId ?? body.tenantId,
      schoolId: tenantFilter.schoolId ?? body.schoolId,
      title: String(body.title || '').trim() || (type === 'group' ? 'Group Campus Tour' : 'Individual Campus Visit'),
      type,
      visitDate: String(body.visitDate || ''),
      visitTime: String(body.visitTime || '10:00'),
      capacity: tourCapacity(type, body.capacity as number | undefined),
      meetingPoint: body.meetingPoint ? String(body.meetingPoint) : undefined,
      guideName: body.guideName ? String(body.guideName) : undefined,
      notes: body.notes ? String(body.notes) : undefined,
      status: 'scheduled' as const,
      participants: [],
    })
    if (!doc.visitDate) throw new AppError(400, 'Visit date is required')
    if (!doc.tenantId || !doc.schoolId) throw new AppError(400, 'School scope required')

    await CampusTourModel.create(doc)
    await invalidateCaches()
    return doc
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const tour = await CampusTourModel.findOne({ id, ...tenantFilter })
    if (!tour) throw new AppError(404, 'Campus tour not found')

    if (body.title !== undefined) tour.title = String(body.title)
    if (body.visitDate !== undefined) tour.visitDate = String(body.visitDate)
    if (body.visitTime !== undefined) tour.visitTime = String(body.visitTime)
    if (body.meetingPoint !== undefined) tour.meetingPoint = String(body.meetingPoint)
    if (body.guideName !== undefined) tour.guideName = String(body.guideName)
    if (body.notes !== undefined) tour.notes = String(body.notes)
    if (body.status !== undefined) tour.status = body.status as ICampusTour['status']
    if (body.type !== undefined) {
      tour.type = body.type === 'group' ? 'group' : 'individual'
      tour.capacity = tourCapacity(tour.type, body.capacity as number | undefined ?? tour.capacity)
    } else if (body.capacity !== undefined && tour.type === 'group') {
      tour.capacity = tourCapacity('group', body.capacity as number)
    }
    if (tour.participants.length > tour.capacity) {
      throw new AppError(400, `Cannot set capacity below current participants (${tour.participants.length})`)
    }

    tour.updatedAt = new Date().toISOString()
    await tour.save()
    await invalidateCaches()
    return tour.toObject()
  },

  async remove(req: AuthRequest, id: string) {
    const tenantFilter = buildTenantFilter(req)
    const tour = await CampusTourModel.findOne({ id, ...tenantFilter })
    if (!tour) throw new AppError(404, 'Campus tour not found')

    const admissionIds = tour.participants.map((p) => p.admissionId)
    if (admissionIds.length > 0) {
      await AdmissionModel.updateMany(
        { id: { $in: admissionIds }, ...tenantFilter },
        { $unset: { campusTourId: 1 }, updatedAt: new Date().toISOString() },
      )
    }
    await CampusTourModel.deleteOne({ id, ...tenantFilter })
    await invalidateCaches()
  },

  async addApplicant(req: AuthRequest, tourId: string, admissionId: string) {
    const tenantFilter = buildTenantFilter(req)
    const tour = await CampusTourModel.findOne({ id: tourId, ...tenantFilter })
    if (!tour) throw new AppError(404, 'Campus tour not found')
    if (tour.status === 'cancelled') throw new AppError(400, 'Tour is cancelled')

    if (tour.participants.some((p) => p.admissionId === admissionId)) {
      throw new AppError(400, 'Applicant already on this tour')
    }
    if (tour.participants.length >= tour.capacity) {
      throw new AppError(400, 'Tour is full')
    }

    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter })
    if (!admission) throw new AppError(404, 'Admission not found')

    const status = String(admission.status)
    if (!ELIGIBLE_STATUSES.has(status) && status !== 'campus_visit') {
      // Allow if already campus_visit or interested/counselling
      if (!['enquiry_interested', 'counselling', 'campus_visit'].includes(status)) {
        throw new AppError(400, 'Only Interested (or later pre-registration) applicants can join a campus tour')
      }
    }

    // Remove from previous tour if any
    if (admission.campusTourId && admission.campusTourId !== tourId) {
      const prev = await CampusTourModel.findOne({ id: admission.campusTourId, ...tenantFilter })
      if (prev) {
        prev.participants = prev.participants.filter((p) => p.admissionId !== admissionId)
        prev.updatedAt = new Date().toISOString()
        await prev.save()
      }
    }

    const applicantName = `${admission.applicantFirstName} ${admission.applicantLastName}`.trim()
    tour.participants.push({
      admissionId,
      enquiryId: admission.enquiryId,
      applicantName,
      parentName: admission.parentName,
      applyingForClass: admission.applyingForClass,
      addedAt: new Date().toISOString(),
    })
    tour.updatedAt = new Date().toISOString()
    await tour.save()

    admission.status = 'campus_visit'
    admission.campusTourId = tourId
    admission.campusVisitDate = tour.visitDate
    admission.campusVisitTime = tour.visitTime
    admission.campusVisitType = tour.type
    admission.campusVisitNotes = tour.notes
    admission.campusVisitCompleted = tour.status === 'completed'
    admission.updatedAt = new Date().toISOString()
    await admission.save()

    await invalidateCaches()
    return { tour: tour.toObject(), admission: admission.toObject() }
  },

  async removeApplicant(req: AuthRequest, tourId: string, admissionId: string) {
    const tenantFilter = buildTenantFilter(req)
    const tour = await CampusTourModel.findOne({ id: tourId, ...tenantFilter })
    if (!tour) throw new AppError(404, 'Campus tour not found')

    tour.participants = tour.participants.filter((p) => p.admissionId !== admissionId)
    tour.updatedAt = new Date().toISOString()
    await tour.save()

    await AdmissionModel.updateOne(
      { id: admissionId, ...tenantFilter },
      {
        $unset: { campusTourId: 1 },
        updatedAt: new Date().toISOString(),
      },
    )
    await invalidateCaches()
    return tour.toObject()
  },

  async addApplicants(req: AuthRequest, tourId: string, admissionIds: string[]) {
    const uniqueIds = [...new Set(admissionIds.map(String).filter(Boolean))]
    if (uniqueIds.length === 0) throw new AppError(400, 'admissionIds required')

    const tenantFilter = buildTenantFilter(req)
    const tour = await CampusTourModel.findOne({ id: tourId, ...tenantFilter })
    if (!tour) throw new AppError(404, 'Campus tour not found')
    const alreadyOnTour = new Set(tour.participants.map((p) => p.admissionId))
    const toAdd = uniqueIds.filter((id) => !alreadyOnTour.has(id))
    if (tour.participants.length + toAdd.length > tour.capacity) {
      throw new AppError(
        400,
        `Tour only has ${tour.capacity - tour.participants.length} seat(s) left for ${toAdd.length} applicant(s)`,
      )
    }

    const results = []
    for (const admissionId of toAdd) {
      results.push(await this.addApplicant(req, tourId, admissionId))
    }
    if (results.length === 0) throw new AppError(400, 'All selected applicants are already on this tour')
    return {
      tour: results[results.length - 1]?.tour,
      added: results.length,
      admissions: results.map((r) => r.admission),
    }
  },
}
