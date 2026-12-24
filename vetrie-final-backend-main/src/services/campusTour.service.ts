import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { AdmissionModel } from '../models/Admission.js'
import { AuditLogModel } from '../models/AuditLog.js'
import {
  CampusTourModel,
  type ICampusTour,
  type ICampusTourParticipant,
  type TourParticipantStatus,
} from '../models/CampusTour.js'
import { ParentModel } from '../models/Parent.js'
import { ParentVisitModel } from '../models/ParentVisit.js'
import { StaffModel } from '../models/Staff.js'
import { withTimestamps } from '../models/base.js'
import { AppError, parseListQuery, paginate, sortItems } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { logger } from '../config/logger.js'

const TOUR_MANAGE_ROLES = new Set([
  'super_admin',
  'admin',
  'principal',
  'cre',
  'crm',
  'admission_officer',
  'admissions',
  'hr',
  'staff',
])

const ACTIVE_SEAT_STATUSES = new Set<TourParticipantStatus>([
  'invited',
  'pending_confirmation',
  'confirmed',
  'checked_in',
  'visited',
  'rescheduled',
])

const VALID_PARTICIPANT_STATUSES = new Set<TourParticipantStatus>([
  'invited',
  'pending_confirmation',
  'confirmed',
  'checked_in',
  'visited',
  'no_show',
  'cancelled',
  'rescheduled',
  'waitlisted',
])

function actorLabel(req: AuthRequest): string {
  return req.user?.email || req.user?.sub || 'System'
}

function assertCanManageTours(req: AuthRequest) {
  const role = req.user?.role?.toLowerCase() || ''
  if (!TOUR_MANAGE_ROLES.has(role)) {
    throw new AppError(403, 'Not allowed to manage campus tours')
  }
}

async function invalidateCaches() {
  await Promise.all([
    cacheDelPattern('cache:*/campus-tours*'),
    cacheDelPattern('cache:*/parent-visits*'),
    cacheDelPattern('cache:*/admissions*'),
    cacheDelPattern('cache:*/parents*'),
    cacheDelPattern('cache:*/school/*'),
  ])
}

async function writeTourAudit(
  req: AuthRequest,
  scope: { tenantId: string; schoolId: string },
  action: string,
  details: string,
) {
  try {
    await AuditLogModel.create(
      withTimestamps({
        id: `aud-${uuidv4().slice(0, 8)}`,
        tenantId: scope.tenantId,
        schoolId: scope.schoolId,
        userId: req.user?.sub || 'system',
        userName: actorLabel(req),
        action,
        module: 'campus_tours',
        details,
      }),
    )
  } catch (err) {
    logger.warn('Failed to write campus tour audit log', err)
  }
}

function tourCapacity(type: 'group' | 'individual', capacity?: number): number {
  if (type === 'individual') return 1
  return Math.max(1, Number(capacity) || 20)
}

function countSeatedVisitors(participants: ICampusTourParticipant[]): number {
  return participants
    .filter((p) => ACTIVE_SEAT_STATUSES.has(p.status || 'invited'))
    .reduce((sum, p) => sum + Math.max(1, Number(p.visitorCount) || 1), 0)
}

function sanitizeTourForCaller<T extends Record<string, unknown>>(tour: T, role: string, userParentIds: Set<string>): T {
  const r = role.toLowerCase()
  if (r !== 'parent' && r !== 'student' && r !== 'teacher') {
    return tour
  }
  const participants = Array.isArray(tour.participants) ? (tour.participants as ICampusTourParticipant[]) : []
  return {
    ...tour,
    participants: participants
      .filter((p) => (r === 'parent' ? Boolean(p.parentId && userParentIds.has(p.parentId)) : true))
      .map((p) => ({
        ...p,
        privateNotes: undefined,
        visitNotes: undefined,
        parentFeedback: undefined,
        questionsConcerns: undefined,
      })),
  }
}

export const campusTourService = {
  async list(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const { page, limit, search, sortBy, sortOrder, status, extra } = parseListQuery(req.query as Record<string, unknown>)
    const filter: Record<string, unknown> = { ...tenantFilter }
    if (status && status !== 'all') filter.status = status
    if (extra.type && extra.type !== 'all') filter.type = extra.type
    if (extra.campus) filter.campus = extra.campus
    if (extra.assignedCreId) filter.assignedCreId = extra.assignedCreId
    if (extra.guideId) filter.guideId = extra.guideId

    let items = await CampusTourModel.find(filter).lean()
    if (extra.dateFrom) {
      const from = String(extra.dateFrom).slice(0, 10)
      items = items.filter((t) => String(t.visitDate).slice(0, 10) >= from)
    }
    if (extra.dateTo) {
      const to = String(extra.dateTo).slice(0, 10)
      items = items.filter((t) => String(t.visitDate).slice(0, 10) <= to)
    }
    if (extra.interestedGrade) {
      const g = String(extra.interestedGrade).toLowerCase()
      items = items.filter((t) => (t.participants || []).some((p) => String(p.applyingForClass || '').toLowerCase() === g))
    }
    if (extra.admissionStage) {
      const stg = String(extra.admissionStage).toLowerCase()
      items = items.filter((t) => (t.participants || []).some((p) => String(p.admissionStage || '').toLowerCase() === stg))
    }
    if (search) {
      const q = search.toLowerCase()
      items = items.filter((t) =>
        [
          t.title,
          t.guideName,
          t.assignedCreName,
          t.meetingPoint,
          t.notes,
          t.description,
          t.campus,
          ...(t.participants || []).map((p) => `${p.parentName || ''} ${p.applicantName || ''} ${p.enquiryId || ''} ${p.applicationNumber || ''}`),
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q)),
      )
    }

    const callerRole = req.user?.role || ''
    const callerParentIds = new Set<string>()
    if (callerRole === 'parent' && req.user?.parentId) callerParentIds.add(req.user.parentId)

    const order: 'asc' | 'desc' = sortOrder === 'asc' ? 'asc' : 'desc'
    const sorted = sortItems(items as unknown as Record<string, unknown>[], sortBy || 'visitDate', order).map((t) =>
      sanitizeTourForCaller(t, callerRole, callerParentIds),
    )
    return paginate(sorted, page, limit)
  },

  async getById(req: AuthRequest, id: string) {
    const tenantFilter = buildTenantFilter(req)
    const tour = await CampusTourModel.findOne({ id, ...tenantFilter }).lean()
    if (!tour) throw new AppError(404, 'Campus tour not found')
    const callerRole = req.user?.role || ''
    const callerParentIds = new Set<string>(req.user?.parentId ? [req.user.parentId] : [])
    return sanitizeTourForCaller(tour as unknown as Record<string, unknown>, callerRole, callerParentIds)
  },

  async getEligibleParticipants(req: AuthRequest, query: Record<string, unknown> = {}) {
    assertCanManageTours(req)
    const tenantFilter = buildTenantFilter(req)
    const search = String(query.search || '').trim().toLowerCase()
    const gradeFilter = String(query.interestedGrade || '').trim().toLowerCase()
    const stageFilter = String(query.admissionStage || '').trim().toLowerCase()
    const creFilter = String(query.assignedCre || '').trim().toLowerCase()

    const [admissions, parents] = await Promise.all([
      AdmissionModel.find({
        ...tenantFilter,
        status: { $nin: ['rejected', 'closed', 'withdrawn'] },
      })
        .sort({ createdAt: -1 })
        .limit(400)
        .lean(),
      ParentModel.find({ ...tenantFilter, status: 'active' })
        .sort({ firstName: 1 })
        .limit(300)
        .lean(),
    ])

    const items: Array<{
      participantId: string
      participantType: 'admission' | 'parent'
      admissionId?: string
      parentId?: string
      familyId?: string
      enquiryId?: string
      applicationNumber?: string
      applicantName?: string
      parentName: string
      mobile?: string
      email?: string
      applyingForClass?: string
      admissionStage?: string
      assignedCreName?: string
    }> = []

    const seenKeys = new Set<string>()
    for (const a of admissions) {
      const applicantName = `${a.applicantFirstName} ${a.applicantLastName}`.trim()
      const parentName = String(a.parentName || '').trim() || applicantName
      seenKeys.add(`adm:${a.id}`)
      items.push({
        participantId: a.id,
        participantType: 'admission',
        admissionId: a.id,
        parentId: a.enrolledParentId,
        familyId: a.familyId,
        enquiryId: a.enquiryId,
        applicationNumber: a.applicationNumber,
        applicantName,
        parentName,
        mobile: a.parentPhone,
        email: a.parentEmail,
        applyingForClass: a.applyingForClass,
        admissionStage: a.status,
        assignedCreName: a.creAssigned || a.counsellorAssigned,
      })
    }

    for (const p of parents) {
      const parentName = `${p.firstName} ${p.lastName}`.trim()
      const childSummary = (p.childrenNames || []).join(', ')
      items.push({
        participantId: p.id,
        participantType: 'parent',
        parentId: p.id,
        familyId: p.familyId,
        applicantName: childSummary || 'Existing Family',
        parentName,
        mobile: p.phone,
        email: p.email,
        applyingForClass: undefined,
        admissionStage: 'existing_parent',
        assignedCreName: undefined,
      })
    }

    return items.filter((row) => {
      if (gradeFilter && String(row.applyingForClass || '').toLowerCase() !== gradeFilter) return false
      if (stageFilter && String(row.admissionStage || '').toLowerCase() !== stageFilter) return false
      if (creFilter && !String(row.assignedCreName || '').toLowerCase().includes(creFilter)) return false
      if (search) {
        return [
          row.parentName,
          row.applicantName,
          row.mobile,
          row.email,
          row.enquiryId,
          row.applicationNumber,
          row.applyingForClass,
          row.admissionStage,
          row.assignedCreName,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(search))
      }
      return true
    })
  },

  async create(req: AuthRequest, body: Record<string, unknown>) {
    assertCanManageTours(req)
    const tenantFilter = buildTenantFilter(req)
    const type = (body.type === 'group' ? 'group' : 'individual') as 'group' | 'individual'
    const id = `tour-${uuidv4().slice(0, 8)}`
    const tenantId = String(tenantFilter.tenantId ?? body.tenantId ?? '')
    const schoolId = String(tenantFilter.schoolId ?? body.schoolId ?? '')
    const visitDate = String(body.visitDate || '').trim()
    if (!visitDate) throw new AppError(400, 'Visit date is required')
    if (!tenantId || !schoolId) throw new AppError(400, 'School scope required')

    const startTime = String(body.startTime || body.visitTime || '10:00')
    const endTime = body.endTime ? String(body.endTime) : undefined

    let assignedCreName = body.assignedCreName ? String(body.assignedCreName) : undefined
    if (body.assignedCreId) {
      const creStaff = await StaffModel.findOne({ id: String(body.assignedCreId), schoolId }).lean()
      if (creStaff) assignedCreName = `${creStaff.firstName} ${creStaff.lastName}`.trim()
    }
    let guideName = body.guideName ? String(body.guideName) : undefined
    if (body.guideId) {
      const guideStaff = await StaffModel.findOne({ id: String(body.guideId), schoolId }).lean()
      if (guideStaff) guideName = `${guideStaff.firstName} ${guideStaff.lastName}`.trim()
    }

    const cap = tourCapacity(type, body.capacity as number | undefined)
    const status = body.status === 'draft' ? ('draft' as const) : ('scheduled' as const)
    const now = new Date().toISOString()

    const doc = withTimestamps({
      id,
      tenantId,
      schoolId,
      title: String(body.title || '').trim() || (type === 'group' ? 'Group Campus Tour' : 'Individual Campus Visit'),
      type,
      visitDate,
      visitTime: startTime,
      startTime,
      endTime,
      capacity: cap,
      meetingPoint: body.meetingPoint ? String(body.meetingPoint) : undefined,
      assignedCreId: body.assignedCreId ? String(body.assignedCreId) : undefined,
      assignedCreName,
      guideId: body.guideId ? String(body.guideId) : undefined,
      guideName,
      campus: body.campus ? String(body.campus) : undefined,
      description: body.description ? String(body.description) : undefined,
      instructions: body.instructions ? String(body.instructions) : undefined,
      notes: body.notes ? String(body.notes) : undefined,
      status,
      participants: [] as ICampusTourParticipant[],
      history: [{ id: `th-${uuidv4().slice(0, 8)}`, action: 'created', actor: actorLabel(req), detail: `Tour ${status} with capacity ${cap}`, timestamp: now }],
    })

    await CampusTourModel.create(doc)

    // Optionally add initial participants selected in Step 2 of multi-step modal
    const initialList = Array.isArray(body.participants)
      ? body.participants
      : Array.isArray(body.admissionIds)
        ? body.admissionIds.map((admId) => ({ admissionId: String(admId), participantId: String(admId) }))
        : []

    if (initialList.length > 0) {
      await this.addParticipants(req, id, initialList, Boolean(body.allowWaitlist))
    }

    await writeTourAudit(req, { tenantId, schoolId }, 'campus_tour_created', `Created campus tour "${doc.title}" (${id})`)
    await invalidateCaches()
    return this.getById(req, id)
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    assertCanManageTours(req)
    const tenantFilter = buildTenantFilter(req)
    const tour = await CampusTourModel.findOne({ id, ...tenantFilter })
    if (!tour) throw new AppError(404, 'Campus tour not found')

    if (body.title !== undefined) tour.title = String(body.title)
    if (body.visitDate !== undefined) tour.visitDate = String(body.visitDate)
    if (body.startTime !== undefined) {
      tour.startTime = String(body.startTime)
      tour.visitTime = String(body.startTime)
    } else if (body.visitTime !== undefined) {
      tour.visitTime = String(body.visitTime)
      tour.startTime = String(body.visitTime)
    }
    if (body.endTime !== undefined) tour.endTime = String(body.endTime || '') || undefined
    if (body.meetingPoint !== undefined) tour.meetingPoint = String(body.meetingPoint || '') || undefined
    if (body.assignedCreId !== undefined) {
      tour.assignedCreId = body.assignedCreId ? String(body.assignedCreId) : undefined
      if (tour.assignedCreId) {
        const s = await StaffModel.findOne({ id: tour.assignedCreId, schoolId: tour.schoolId }).lean()
        tour.assignedCreName = s ? `${s.firstName} ${s.lastName}`.trim() : body.assignedCreName ? String(body.assignedCreName) : undefined
      }
    }
    if (body.assignedCreName !== undefined && !body.assignedCreId) {
      tour.assignedCreName = String(body.assignedCreName || '') || undefined
    }
    if (body.guideId !== undefined) {
      tour.guideId = body.guideId ? String(body.guideId) : undefined
      if (tour.guideId) {
        const s = await StaffModel.findOne({ id: tour.guideId, schoolId: tour.schoolId }).lean()
        tour.guideName = s ? `${s.firstName} ${s.lastName}`.trim() : body.guideName ? String(body.guideName) : undefined
      }
    }
    if (body.guideName !== undefined && !body.guideId) tour.guideName = String(body.guideName || '') || undefined
    if (body.campus !== undefined) tour.campus = String(body.campus || '') || undefined
    if (body.description !== undefined) tour.description = String(body.description || '') || undefined
    if (body.instructions !== undefined) tour.instructions = String(body.instructions || '') || undefined
    if (body.notes !== undefined) tour.notes = String(body.notes || '') || undefined
    if (body.status !== undefined) tour.status = body.status as ICampusTour['status']
    if (body.type !== undefined) {
      tour.type = body.type === 'group' ? 'group' : 'individual'
      tour.capacity = tourCapacity(tour.type, body.capacity as number | undefined ?? tour.capacity)
    } else if (body.capacity !== undefined && tour.type === 'group') {
      tour.capacity = tourCapacity('group', body.capacity as number)
    }

    const seatedCount = countSeatedVisitors(tour.participants)
    if (seatedCount > tour.capacity) {
      throw new AppError(400, `Cannot set capacity (${tour.capacity}) below confirmed/active visitors (${seatedCount})`)
    }

    tour.history = [
      { id: `th-${uuidv4().slice(0, 8)}`, action: 'updated', actor: actorLabel(req), detail: 'Updated tour details', timestamp: new Date().toISOString() },
      ...(tour.history || []),
    ].slice(0, 100)
    tour.updatedAt = new Date().toISOString()
    await tour.save()
    await invalidateCaches()
    return tour.toObject()
  },

  async remove(req: AuthRequest, id: string) {
    assertCanManageTours(req)
    const tenantFilter = buildTenantFilter(req)
    const tour = await CampusTourModel.findOne({ id, ...tenantFilter })
    if (!tour) throw new AppError(404, 'Campus tour not found')

    const admissionIds = tour.participants.map((p) => p.admissionId).filter((v): v is string => Boolean(v))
    if (admissionIds.length > 0) {
      await AdmissionModel.updateMany(
        { id: { $in: admissionIds }, ...tenantFilter },
        { $unset: { campusTourId: 1 }, updatedAt: new Date().toISOString() },
      )
    }
    await CampusTourModel.deleteOne({ id, ...tenantFilter })
    await writeTourAudit(req, { tenantId: tour.tenantId, schoolId: tour.schoolId }, 'campus_tour_deleted', `Deleted campus tour "${tour.title}" (${id})`)
    await invalidateCaches()
  },

  async addParticipants(
    req: AuthRequest,
    tourId: string,
    items: Array<Record<string, unknown>>,
    allowWaitlist = false,
  ) {
    assertCanManageTours(req)
    const tenantFilter = buildTenantFilter(req)
    const tour = await CampusTourModel.findOne({ id: tourId, ...tenantFilter })
    if (!tour) throw new AppError(404, 'Campus tour not found')
    if (tour.status === 'cancelled') throw new AppError(400, 'Cannot add participants to a cancelled tour')

    const now = new Date().toISOString()
    let currentSeated = countSeatedVisitors(tour.participants)
    const addedParticipants: ICampusTourParticipant[] = []

    for (const raw of items) {
      const admissionId = raw.admissionId ? String(raw.admissionId).trim() : undefined
      const parentId = raw.parentId ? String(raw.parentId).trim() : undefined
      const participantId = String(raw.participantId || admissionId || parentId || '').trim()
      if (!participantId) continue

      const alreadyExists = tour.participants.some(
        (p) =>
          p.participantId === participantId ||
          (admissionId && p.admissionId === admissionId) ||
          (parentId && p.parentId === parentId && !admissionId),
      )
      if (alreadyExists) {
        throw new AppError(409, 'Participant is already registered on this tour')
      }

      const visitors = Math.max(1, Number(raw.visitorCount) || 1)
      let status: TourParticipantStatus = (raw.status as TourParticipantStatus) || 'invited'
      if (!VALID_PARTICIPANT_STATUSES.has(status)) status = 'invited'

      if (currentSeated + visitors > tour.capacity) {
        if (allowWaitlist) {
          status = 'waitlisted'
        } else {
          throw new AppError(
            400,
            `Tour capacity (${tour.capacity}) exceeded: ${currentSeated} active visitors + ${visitors} requested`,
          )
        }
      }

      let resolvedAdm = null
      if (admissionId) {
        resolvedAdm = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter }).lean()
        if (!resolvedAdm) throw new AppError(404, `Admission record ${admissionId} not found`)
      }
      let resolvedParent = null
      if (parentId || resolvedAdm?.enrolledParentId) {
        resolvedParent = await ParentModel.findOne({
          id: parentId || resolvedAdm?.enrolledParentId,
          ...tenantFilter,
        }).lean()
      }

      const entry: ICampusTourParticipant = {
        participantId,
        participantType: admissionId ? 'admission' : 'parent',
        admissionId,
        parentId: resolvedParent?.id || parentId,
        familyId: resolvedAdm?.familyId || resolvedParent?.familyId,
        enquiryId: resolvedAdm?.enquiryId || (raw.enquiryId ? String(raw.enquiryId) : undefined),
        applicationNumber: resolvedAdm?.applicationNumber || (raw.applicationNumber ? String(raw.applicationNumber) : undefined),
        applicantName: resolvedAdm
          ? `${resolvedAdm.applicantFirstName} ${resolvedAdm.applicantLastName}`.trim()
          : (raw.applicantName ? String(raw.applicantName) : resolvedParent?.childrenNames?.join(', ')),
        parentName: resolvedAdm?.parentName || (resolvedParent ? `${resolvedParent.firstName} ${resolvedParent.lastName}`.trim() : String(raw.parentName || 'Parent')),
        mobile: resolvedAdm?.parentPhone || resolvedParent?.phone || (raw.mobile ? String(raw.mobile) : undefined),
        email: resolvedAdm?.parentEmail || resolvedParent?.email || (raw.email ? String(raw.email) : undefined),
        applyingForClass: resolvedAdm?.applyingForClass || (raw.applyingForClass ? String(raw.applyingForClass) : undefined),
        admissionStage: resolvedAdm?.status || (raw.admissionStage ? String(raw.admissionStage) : 'existing_parent'),
        assignedCreName: resolvedAdm?.creAssigned || tour.assignedCreName,
        visitorCount: visitors,
        status,
        addedAt: now,
        updatedAt: now,
      }

      tour.participants.push(entry)
      addedParticipants.push(entry)
      if (ACTIVE_SEAT_STATUSES.has(status)) currentSeated += visitors

      if (resolvedAdm) {
        const preservedEarly = ['enquiry_new', 'enquiry_contacted', 'enquiry_interested', 'counselling'].includes(resolvedAdm.status)
        await AdmissionModel.updateOne(
          { id: resolvedAdm.id },
          {
            $set: {
              ...(preservedEarly ? { status: 'campus_visit' } : {}),
              campusTourId: tourId,
              campusVisitDate: tour.visitDate,
              campusVisitTime: tour.startTime || tour.visitTime,
              campusVisitType: tour.type,
              updatedAt: now,
            },
            $push: {
              contactLog: {
                contactedAt: now,
                method: 'in_person',
                contactedBy: actorLabel(req),
                response: `Added to campus tour: ${tour.title}`,
                notes: `Scheduled for ${tour.visitDate} ${tour.startTime || tour.visitTime}`,
              },
            },
          },
        )
      }
    }

    if (addedParticipants.length === 0) {
      throw new AppError(400, 'At least one valid participant is required')
    }

    tour.history = [
      {
        id: `th-${uuidv4().slice(0, 8)}`,
        action: 'participants_added',
        actor: actorLabel(req),
        detail: `Added ${addedParticipants.length} participant(s)`,
        timestamp: now,
      },
      ...(tour.history || []),
    ].slice(0, 100)
    tour.updatedAt = now
    await tour.save()
    await invalidateCaches()
    return { tour: tour.toObject(), added: addedParticipants.length, addedParticipants }
  },

  async addApplicant(req: AuthRequest, tourId: string, admissionId: string) {
    const res = await this.addParticipants(req, tourId, [{ participantId: admissionId, admissionId }])
    const adm = await AdmissionModel.findOne({ id: admissionId }).lean()
    return { tour: res.tour, admission: adm }
  },

  async addApplicants(req: AuthRequest, tourId: string, admissionIds: string[]) {
    const uniqueIds = [...new Set(admissionIds.map(String).filter(Boolean))]
    if (uniqueIds.length === 0) throw new AppError(400, 'admissionIds required')
    const res = await this.addParticipants(
      req,
      tourId,
      uniqueIds.map((id) => ({ participantId: id, admissionId: id })),
    )
    const adms = await AdmissionModel.find({ id: { $in: uniqueIds } }).lean()
    return { tour: res.tour, added: res.added, admissions: adms }
  },

  async removeApplicant(req: AuthRequest, tourId: string, participantOrAdmissionId: string) {
    assertCanManageTours(req)
    const tenantFilter = buildTenantFilter(req)
    const tour = await CampusTourModel.findOne({ id: tourId, ...tenantFilter })
    if (!tour) throw new AppError(404, 'Campus tour not found')

    const removed = tour.participants.find(
      (p) => p.participantId === participantOrAdmissionId || p.admissionId === participantOrAdmissionId,
    )
    tour.participants = tour.participants.filter(
      (p) => p.participantId !== participantOrAdmissionId && p.admissionId !== participantOrAdmissionId,
    )
    tour.history = [
      {
        id: `th-${uuidv4().slice(0, 8)}`,
        action: 'participant_removed',
        actor: actorLabel(req),
        detail: `Removed participant ${removed?.parentName || participantOrAdmissionId}`,
        timestamp: new Date().toISOString(),
      },
      ...(tour.history || []),
    ].slice(0, 100)
    tour.updatedAt = new Date().toISOString()
    await tour.save()

    if (removed?.admissionId) {
      await AdmissionModel.updateOne(
        { id: removed.admissionId, ...tenantFilter },
        { $unset: { campusTourId: 1 }, updatedAt: new Date().toISOString() },
      )
    }
    await invalidateCaches()
    return tour.toObject()
  },

  async updateParticipantStatus(
    req: AuthRequest,
    tourId: string,
    participantId: string,
    body: Record<string, unknown>,
  ) {
    assertCanManageTours(req)
    const tenantFilter = buildTenantFilter(req)
    const tour = await CampusTourModel.findOne({ id: tourId, ...tenantFilter })
    if (!tour) throw new AppError(404, 'Campus tour not found')

    const idx = tour.participants.findIndex(
      (p) => p.participantId === participantId || p.admissionId === participantId,
    )
    if (idx < 0) throw new AppError(404, 'Participant not found on this tour')

    const rawCurrent = tour.participants[idx]
    const current = (rawCurrent as unknown as { toObject?: () => ICampusTourParticipant }).toObject
      ? (rawCurrent as unknown as { toObject: () => ICampusTourParticipant }).toObject()
      : rawCurrent
    const nextStatus = (body.status ? String(body.status) : current.status) as TourParticipantStatus
    if (!VALID_PARTICIPANT_STATUSES.has(nextStatus)) {
      throw new AppError(400, `Invalid participant status: ${nextStatus}`)
    }

    const nextVisitorCount = body.visitorCount !== undefined ? Math.max(1, Number(body.visitorCount) || 1) : (current.visitorCount || 1)
    if (ACTIVE_SEAT_STATUSES.has(nextStatus)) {
      const otherSeated = countSeatedVisitors(tour.participants.filter((_, i) => i !== idx))
      if (otherSeated + nextVisitorCount > tour.capacity) {
        throw new AppError(400, `Tour capacity (${tour.capacity}) exceeded`)
      }
    }

    const now = new Date().toISOString()
    const updatedParticipant: ICampusTourParticipant = {
      ...current,
      status: nextStatus,
      visitorCount: nextVisitorCount,
      actualVisitDate: body.actualVisitDate !== undefined ? String(body.actualVisitDate) : (nextStatus === 'visited' ? (current.actualVisitDate || now.slice(0, 10)) : current.actualVisitDate),
      checkInTime: body.checkInTime !== undefined ? String(body.checkInTime) : (nextStatus === 'checked_in' && !current.checkInTime ? now.slice(11, 16) : current.checkInTime),
      checkOutTime: body.checkOutTime !== undefined ? String(body.checkOutTime) : (nextStatus === 'visited' && !current.checkOutTime ? now.slice(11, 16) : current.checkOutTime),
      creName: body.creName !== undefined ? String(body.creName) : (current.creName || tour.assignedCreName || actorLabel(req)),
      parentFeedback: body.parentFeedback !== undefined ? String(body.parentFeedback) : current.parentFeedback,
      interestLevel: (body.interestLevel !== undefined ? String(body.interestLevel) : current.interestLevel) as 'high' | 'medium' | 'low' | undefined,
      questionsConcerns: body.questionsConcerns !== undefined ? String(body.questionsConcerns) : current.questionsConcerns,
      visitNotes: body.visitNotes !== undefined ? String(body.visitNotes) : current.visitNotes,
      privateNotes: body.privateNotes !== undefined ? String(body.privateNotes) : current.privateNotes,
      nextFollowUpDate: body.nextFollowUpDate !== undefined ? String(body.nextFollowUpDate) : current.nextFollowUpDate,
      followUpRemarks: body.followUpRemarks !== undefined ? String(body.followUpRemarks) : current.followUpRemarks,
      followUpExecutiveId: body.followUpExecutiveId !== undefined ? String(body.followUpExecutiveId) : current.followUpExecutiveId,
      followUpExecutiveName: body.followUpExecutiveName !== undefined ? String(body.followUpExecutiveName) : current.followUpExecutiveName,
      updatedAt: now,
    }

    tour.participants[idx] = updatedParticipant
    tour.history = [
      {
        id: `th-${uuidv4().slice(0, 8)}`,
        action: `participant_${nextStatus}`,
        actor: actorLabel(req),
        detail: `${updatedParticipant.parentName || participantId} marked as ${nextStatus}`,
        timestamp: now,
      },
      ...(tour.history || []),
    ].slice(0, 100)
    tour.updatedAt = now
    await tour.save()

    // Sync contact log on linked Admission WITHOUT overriding admission approval progression
    if (updatedParticipant.admissionId) {
      await AdmissionModel.updateOne(
        { id: updatedParticipant.admissionId, ...tenantFilter },
        {
          $set: {
            campusVisitCompleted: nextStatus === 'visited' ? true : undefined,
            followUpDate: updatedParticipant.nextFollowUpDate || undefined,
            updatedAt: now,
          },
          $push: {
            contactLog: {
              contactedAt: now,
              method: 'in_person',
              contactedBy: updatedParticipant.creName || actorLabel(req),
              response: `Campus Tour: ${nextStatus.replace(/_/g, ' ')}`,
              notes: [
                updatedParticipant.visitNotes,
                updatedParticipant.parentFeedback ? `Feedback: ${updatedParticipant.parentFeedback}` : null,
                updatedParticipant.followUpRemarks ? `Follow-up: ${updatedParticipant.followUpRemarks}` : null,
              ]
                .filter(Boolean)
                .join(' · ') || undefined,
              nextFollowUpDate: updatedParticipant.nextFollowUpDate,
            },
          },
        },
      )
    }

    await writeTourAudit(
      req,
      { tenantId: tour.tenantId, schoolId: tour.schoolId },
      'campus_tour_participant_status',
      `Updated participant ${updatedParticipant.parentName || participantId} in tour ${tourId} to ${nextStatus}`,
    )
    await invalidateCaches()
    return { tour: tour.toObject(), participant: updatedParticipant }
  },

  async getDashboardAndReports(req: AuthRequest, query: Record<string, unknown> = {}) {
    assertCanManageTours(req)
    const tenantFilter = buildTenantFilter(req)
    const [toursRaw, visitsRaw, admissionsRaw] = await Promise.all([
      CampusTourModel.find(tenantFilter).sort({ visitDate: -1 }).lean(),
      ParentVisitModel.find(tenantFilter).sort({ visitDate: -1 }).lean(),
      AdmissionModel.find(tenantFilter).select('id enquiryId status applyingForClass creAssigned').lean(),
    ])

    let tours = toursRaw
    let visits = visitsRaw
    const dateFrom = query.dateFrom ? String(query.dateFrom).slice(0, 10) : ''
    const dateTo = query.dateTo ? String(query.dateTo).slice(0, 10) : ''
    const campus = query.campus ? String(query.campus).toLowerCase() : ''
    const cre = query.assignedCre ? String(query.assignedCre).toLowerCase() : ''

    if (dateFrom) {
      tours = tours.filter((t) => String(t.visitDate).slice(0, 10) >= dateFrom)
      visits = visits.filter((v) => String(v.visitDate).slice(0, 10) >= dateFrom)
    }
    if (dateTo) {
      tours = tours.filter((t) => String(t.visitDate).slice(0, 10) <= dateTo)
      visits = visits.filter((v) => String(v.visitDate).slice(0, 10) <= dateTo)
    }
    if (campus) {
      tours = tours.filter((t) => String(t.campus || '').toLowerCase() === campus)
      visits = visits.filter((v) => String(v.campus || '').toLowerCase() === campus)
    }
    if (cre) {
      tours = tours.filter((t) => String(t.assignedCreName || '').toLowerCase().includes(cre))
      visits = visits.filter((v) => String(v.assignedCreName || '').toLowerCase().includes(cre))
    }

    const today = new Date().toISOString().slice(0, 10)
    const admissionMap = new Map(admissionsRaw.map((a) => [a.id, a]))

    let confirmedVisitors = 0
    let completedVisits = 0
    let noShows = 0
    let cancelledVisits = 0
    let pendingFollowUps = 0
    let availableSeats = 0
    let convertedAdmissions = 0
    let totalLinkedAdmissions = 0

    const creStatsMap = new Map<string, { creName: string; totalHandled: number; completed: number; pendingFollowUps: number }>()
    const feedbackList: Array<{ parentName: string; feedback: string; interestLevel?: string; date: string; source: string }> = []
    const followUpQueue: Array<{ id: string; parentName: string; studentName?: string; nextFollowUpDate: string; creName?: string; source: string }> = []

    for (const t of tours) {
      const seated = countSeatedVisitors(t.participants || [])
      if (t.status === 'scheduled') {
        availableSeats += Math.max(0, t.capacity - seated)
      }
      for (const p of t.participants || []) {
        const guests = Math.max(1, Number(p.visitorCount) || 1)
        if (p.status === 'confirmed' || p.status === 'checked_in') confirmedVisitors += guests
        if (p.status === 'visited') {
          completedVisits += guests
          if (p.admissionId) {
            totalLinkedAdmissions += 1
            const adm = admissionMap.get(p.admissionId)
            if (adm?.status === 'enrolled') convertedAdmissions += 1
          }
        }
        if (p.status === 'no_show') noShows += guests
        if (p.status === 'cancelled') cancelledVisits += guests
        if (p.nextFollowUpDate && p.nextFollowUpDate >= today) {
          pendingFollowUps += 1
          followUpQueue.push({
            id: `${t.id}:${p.participantId}`,
            parentName: p.parentName || 'Parent',
            studentName: p.applicantName,
            nextFollowUpDate: p.nextFollowUpDate,
            creName: p.followUpExecutiveName || p.creName || t.assignedCreName,
            source: t.title,
          })
        }
        if (p.parentFeedback) {
          feedbackList.push({
            parentName: p.parentName || 'Parent',
            feedback: p.parentFeedback,
            interestLevel: p.interestLevel,
            date: p.actualVisitDate || String(t.visitDate).slice(0, 10),
            source: t.title,
          })
        }
        const creKey = p.creName || t.assignedCreName || 'Unassigned'
        const st = creStatsMap.get(creKey) || { creName: creKey, totalHandled: 0, completed: 0, pendingFollowUps: 0 }
        st.totalHandled += 1
        if (p.status === 'visited') st.completed += 1
        if (p.nextFollowUpDate && p.nextFollowUpDate >= today) st.pendingFollowUps += 1
        creStatsMap.set(creKey, st)
      }
    }

    for (const v of visits) {
      const guests = Math.max(1, Number(v.visitorCount) || 1)
      if (v.status === 'confirmed' || v.status === 'checked_in') confirmedVisitors += guests
      if (v.status === 'completed' || v.status === 'visited') {
        completedVisits += guests
        if (v.admissionId) {
          totalLinkedAdmissions += 1
          const adm = admissionMap.get(v.admissionId)
          if (adm?.status === 'enrolled') convertedAdmissions += 1
        }
      }
      if (v.status === 'no_show') noShows += guests
      if (v.status === 'cancelled') cancelledVisits += guests
      if (v.nextFollowUpDate && v.nextFollowUpDate >= today) {
        pendingFollowUps += 1
        followUpQueue.push({
          id: v.id,
          parentName: v.parentName,
          studentName: v.studentName,
          nextFollowUpDate: v.nextFollowUpDate,
          creName: v.followUpExecutiveName || v.assignedCreName,
          source: `Individual Visit (${v.purpose.replace(/_/g, ' ')})`,
        })
      }
      if (v.feedback) {
        feedbackList.push({
          parentName: v.parentName,
          feedback: v.feedback,
          interestLevel: v.interestLevel,
          date: String(v.visitDate).slice(0, 10),
          source: `Individual Visit`,
        })
      }
    }

    const conversionRatePercent =
      totalLinkedAdmissions > 0 ? Math.round((convertedAdmissions / totalLinkedAdmissions) * 100) : 0

    return {
      summary: {
        totalCampusTours: tours.length,
        upcomingTours: tours.filter((t) => t.status === 'scheduled' && String(t.visitDate).slice(0, 10) >= today).length,
        scheduledIndividualVisits: visits.filter((v) => ['scheduled', 'confirmed', 'rescheduled'].includes(v.status)).length,
        confirmedVisitors,
        completedVisits,
        noShows,
        cancelledVisits,
        pendingFollowUps,
        availableSeats,
      },
      reports: {
        visitToAdmissionConversion: {
          completedWithAdmissionLink: totalLinkedAdmissions,
          enrolledCount: convertedAdmissions,
          conversionRatePercent,
        },
        creFollowUpPerformance: [...creStatsMap.values()],
        pendingFollowUps: followUpQueue.sort((a, b) => a.nextFollowUpDate.localeCompare(b.nextFollowUpDate)),
        visitorFeedback: feedbackList,
      },
    }
  },
}
