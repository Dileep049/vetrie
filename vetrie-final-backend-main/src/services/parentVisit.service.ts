import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { AdmissionModel } from '../models/Admission.js'
import { AuditLogModel } from '../models/AuditLog.js'
import { ParentModel } from '../models/Parent.js'
import {
  ParentVisitModel,
  type IParentVisit,
  type VisitPurposeType,
  type VisitStatusType,
} from '../models/ParentVisit.js'
import { StaffModel } from '../models/Staff.js'
import { withTimestamps } from '../models/base.js'
import { cacheDelPattern } from '../config/redis.js'
import { AppError, paginate, parseListQuery, sortItems } from '../utils/response.js'
import { logger } from '../config/logger.js'

const VISIT_MANAGE_ROLES = new Set([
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

const VALID_PURPOSES = new Set<VisitPurposeType>([
  'campus_tour',
  'admission_enquiry',
  'counselling',
  'document_submission',
  'fee_discussion',
  'academic_discussion',
  'principal_meeting',
  'other',
])

const VALID_STATUSES = new Set<VisitStatusType>([
  'scheduled',
  'confirmed',
  'checked_in',
  'visited',
  'completed',
  'no_show',
  'cancelled',
  'rescheduled',
])

function actorLabel(req: AuthRequest): string {
  return req.user?.email || req.user?.sub || 'System'
}

function assertCanManageVisits(req: AuthRequest) {
  const role = req.user?.role?.toLowerCase() || ''
  if (!VISIT_MANAGE_ROLES.has(role)) {
    throw new AppError(403, 'Not allowed to manage parent visits')
  }
}

async function invalidateCaches() {
  await Promise.all([
    cacheDelPattern('cache:*/parent-visits*'),
    cacheDelPattern('cache:*/campus-tours*'),
    cacheDelPattern('cache:*/admissions*'),
    cacheDelPattern('cache:*/parents*'),
    cacheDelPattern('cache:*/families*'),
  ])
}

async function writeVisitAudit(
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
        module: 'parent_visits',
        details,
      }),
    )
  } catch (err) {
    logger.warn('Failed to write parent visit audit log', err)
  }
}

export const parentVisitService = {
  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const tenantFilter = buildTenantFilter(req)
    const { page, limit, search, status, sortBy, sortOrder, extra } = parseListQuery(query)
    const filter: Record<string, unknown> = { ...tenantFilter }

    const role = String(req.user?.role || '').toLowerCase()
    if (role === 'parent') {
      const pDocs = await ParentModel.find({
        ...tenantFilter,
        $or: [
          ...(req.user?.parentId ? [{ id: req.user.parentId }] : []),
          ...(req.user?.email ? [{ email: req.user.email.toLowerCase() }] : []),
        ],
      })
        .select('id familyId')
        .lean()
      const pIds = pDocs.map((p) => p.id)
      const fIds = pDocs.map((p) => p.familyId).filter((v): v is string => Boolean(v))
      filter.$or = [{ parentId: { $in: pIds } }, { familyId: { $in: fIds } }]
    }

    if (status && status !== 'all') filter.status = status
    if (extra.parentId) filter.parentId = String(extra.parentId)
    if (extra.familyId) filter.familyId = String(extra.familyId)
    if (extra.admissionId) filter.admissionId = String(extra.admissionId)
    if (extra.purpose && extra.purpose !== 'all') filter.purpose = String(extra.purpose)
    if (extra.campus) filter.campus = String(extra.campus)
    if (extra.assignedCreId && extra.assignedCreId !== 'all') {
      filter.assignedCreId = String(extra.assignedCreId)
    }

    let items = await ParentVisitModel.find(filter).lean()
    if (extra.dateFrom) {
      const from = String(extra.dateFrom).slice(0, 10)
      items = items.filter((v) => String(v.visitDate).slice(0, 10) >= from)
    }
    if (extra.dateTo) {
      const to = String(extra.dateTo).slice(0, 10)
      items = items.filter((v) => String(v.visitDate).slice(0, 10) <= to)
    }
    if (search) {
      const q = search.toLowerCase()
      items = items.filter((v) =>
        [v.parentName, v.studentName, v.mobile, v.email, v.enquiryId, v.applicationNumber, v.assignedCreName, v.assignedStaffName]
          .filter(Boolean)
          .some((val) => String(val).toLowerCase().includes(q)),
      )
    }

    const sanitized = items.map((v) =>
      role === 'parent'
        ? { ...v, privateNotes: undefined, followUpRemarks: undefined }
        : v,
    )
    const sorted = sortItems(
      sanitized as unknown as Record<string, unknown>[],
      sortBy || 'visitDate',
      (sortOrder === 'asc' ? 'asc' : 'desc') as 'asc' | 'desc',
    )
    return paginate(sorted, page, limit)
  },

  async create(req: AuthRequest, body: Record<string, unknown>) {
    assertCanManageVisits(req)
    const tenantFilter = buildTenantFilter(req)
    const tenantId = String(tenantFilter.tenantId || body.tenantId || '')
    const schoolId = String(tenantFilter.schoolId || body.schoolId || '')
    if (!tenantId || !schoolId) throw new AppError(400, 'School scope required')

    const visitDate = String(body.visitDate || '').trim().slice(0, 10)
    const visitTime = String(body.visitTime || '10:00').trim()
    if (!visitDate) throw new AppError(400, 'Visit date is required')

    const purposeRaw = String(body.purpose || 'campus_tour') as VisitPurposeType
    const purpose = VALID_PURPOSES.has(purposeRaw) ? purposeRaw : 'other'

    const isWalkIn = Boolean(body.isWalkIn || body.recordCompleted)
    const statusRaw = (isWalkIn ? 'completed' : body.status || 'scheduled') as VisitStatusType
    const status = VALID_STATUSES.has(statusRaw) ? statusRaw : 'scheduled'

    const assignedStaffId = body.assignedStaffId ? String(body.assignedStaffId).trim() : undefined
    const assignedCreId = body.assignedCreId ? String(body.assignedCreId).trim() : undefined

    // Conflict check for active scheduled bookings (skip for already-completed walk-ins)
    if (!isWalkIn && (assignedStaffId || assignedCreId)) {
      const conflict = await ParentVisitModel.findOne({
        schoolId,
        visitDate,
        visitTime,
        status: { $in: ['scheduled', 'confirmed', 'rescheduled'] },
        ...(assignedStaffId ? { assignedStaffId } : { assignedCreId }),
      }).lean()
      if (conflict) {
        throw new AppError(
          409,
          `Scheduling conflict: assigned staff/CRE already has a visit booked on ${visitDate} at ${visitTime}`,
        )
      }
    }

    let parentName = String(body.parentName || '').trim()
    let mobile = body.mobile ? String(body.mobile).trim() : undefined
    let email = body.email ? String(body.email).trim() : undefined
    let studentName = body.studentName ? String(body.studentName).trim() : undefined
    let interestedClass = body.interestedClass ? String(body.interestedClass).trim() : undefined
    let familyId = body.familyId ? String(body.familyId).trim() : undefined
    let enquiryId = body.enquiryId ? String(body.enquiryId).trim() : undefined
    let applicationNumber = body.applicationNumber ? String(body.applicationNumber).trim() : undefined

    if (body.admissionId) {
      const adm = await AdmissionModel.findOne({ id: String(body.admissionId), ...tenantFilter }).lean()
      if (adm) {
        if (!parentName) parentName = adm.parentName
        if (!mobile) mobile = adm.parentPhone
        if (!email) email = adm.parentEmail
        if (!studentName) studentName = `${adm.applicantFirstName} ${adm.applicantLastName}`.trim()
        if (!interestedClass) interestedClass = adm.applyingForClass
        if (!familyId) familyId = adm.familyId
        if (!enquiryId) enquiryId = adm.enquiryId
        if (!applicationNumber) applicationNumber = adm.applicationNumber
      }
    }
    if (body.parentId) {
      const par = await ParentModel.findOne({ id: String(body.parentId), ...tenantFilter }).lean()
      if (par) {
        if (!parentName) parentName = `${par.firstName} ${par.lastName}`.trim()
        if (!mobile) mobile = par.phone
        if (!email) email = par.email
        if (!familyId) familyId = par.familyId
        if (!studentName && par.childrenNames?.length) studentName = par.childrenNames.join(', ')
      }
    }
    if (!parentName) throw new AppError(400, 'Parent name is required')

    let assignedCreName = body.assignedCreName ? String(body.assignedCreName) : undefined
    if (assignedCreId) {
      const cre = await StaffModel.findOne({ id: assignedCreId, schoolId }).lean()
      if (cre) assignedCreName = `${cre.firstName} ${cre.lastName}`.trim()
    }
    let assignedStaffName = body.assignedStaffName ? String(body.assignedStaffName) : undefined
    if (assignedStaffId) {
      const stf = await StaffModel.findOne({ id: assignedStaffId, schoolId }).lean()
      if (stf) assignedStaffName = `${stf.firstName} ${stf.lastName}`.trim()
    }

    const now = new Date().toISOString()
    const doc = withTimestamps({
      id: `pv-${uuidv4().slice(0, 8)}`,
      tenantId,
      schoolId,
      parentId: body.parentId ? String(body.parentId) : undefined,
      familyId,
      admissionId: body.admissionId ? String(body.admissionId) : undefined,
      enquiryId,
      applicationNumber,
      parentName,
      studentName,
      mobile,
      email,
      interestedClass,
      visitDate,
      visitTime,
      endTime: body.endTime ? String(body.endTime) : undefined,
      purpose,
      isWalkIn,
      assignedCreId,
      assignedCreName,
      assignedStaffId,
      assignedStaffName,
      meetingLocation: body.meetingLocation ? String(body.meetingLocation) : undefined,
      campus: body.campus ? String(body.campus) : undefined,
      visitorCount: Math.max(1, Number(body.visitorCount) || 1),
      status,
      checkInTime: body.checkInTime ? String(body.checkInTime) : (isWalkIn ? visitTime : undefined),
      checkOutTime: body.checkOutTime ? String(body.checkOutTime) : undefined,
      feedback: body.feedback ? String(body.feedback) : undefined,
      interestLevel: body.interestLevel as 'high' | 'medium' | 'low' | undefined,
      questionsConcerns: body.questionsConcerns ? String(body.questionsConcerns) : undefined,
      privateNotes: body.privateNotes ? String(body.privateNotes) : undefined,
      additionalNotes: body.additionalNotes ? String(body.additionalNotes) : undefined,
      nextFollowUpDate: body.nextFollowUpDate ? String(body.nextFollowUpDate) : undefined,
      followUpRemarks: body.followUpRemarks ? String(body.followUpRemarks) : undefined,
      followUpExecutiveId: body.followUpExecutiveId ? String(body.followUpExecutiveId) : undefined,
      followUpExecutiveName: body.followUpExecutiveName ? String(body.followUpExecutiveName) : undefined,
      createdBy: actorLabel(req),
    })

    await ParentVisitModel.create(doc)

    if (doc.admissionId) {
      await AdmissionModel.updateOne(
        { id: doc.admissionId, ...tenantFilter },
        {
          $set: {
            campusVisitDate: doc.visitDate,
            campusVisitTime: doc.visitTime,
            campusVisitType: 'individual',
            campusVisitCompleted: status === 'completed' || status === 'visited',
            ...(doc.nextFollowUpDate ? { followUpDate: doc.nextFollowUpDate } : {}),
            updatedAt: now,
          },
          $push: {
            contactLog: {
              contactedAt: now,
              method: 'in_person',
              contactedBy: doc.assignedCreName || actorLabel(req),
              response: `Individual visit (${purpose.replace(/_/g, ' ')}): ${status}`,
              notes: [doc.additionalNotes, doc.feedback].filter(Boolean).join(' · ') || undefined,
              nextFollowUpDate: doc.nextFollowUpDate,
            },
          },
        },
      )
    }

    await writeVisitAudit(
      req,
      { tenantId, schoolId },
      'individual_visit_created',
      `${isWalkIn ? 'Walk-in' : 'Scheduled'} visit for ${parentName} on ${visitDate} ${visitTime} (${status})`,
    )
    await invalidateCaches()
    return doc
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    assertCanManageVisits(req)
    const tenantFilter = buildTenantFilter(req)
    const visit = await ParentVisitModel.findOne({ id, ...tenantFilter })
    if (!visit) throw new AppError(404, 'Parent visit not found')

    const now = new Date().toISOString()
    if (body.status !== undefined) {
      const nextStatus = String(body.status) as VisitStatusType
      if (!VALID_STATUSES.has(nextStatus)) throw new AppError(400, 'Invalid visit status')
      visit.status = nextStatus
    }
    if (body.visitDate !== undefined) visit.visitDate = String(body.visitDate).slice(0, 10)
    if (body.visitTime !== undefined) visit.visitTime = String(body.visitTime)
    if (body.checkInTime !== undefined) visit.checkInTime = String(body.checkInTime)
    if (body.checkOutTime !== undefined) visit.checkOutTime = String(body.checkOutTime)
    if (body.feedback !== undefined) visit.feedback = String(body.feedback)
    if (body.interestLevel !== undefined) visit.interestLevel = String(body.interestLevel) as IParentVisit['interestLevel']
    if (body.questionsConcerns !== undefined) visit.questionsConcerns = String(body.questionsConcerns)
    if (body.privateNotes !== undefined) visit.privateNotes = String(body.privateNotes)
    if (body.additionalNotes !== undefined) visit.additionalNotes = String(body.additionalNotes)
    if (body.nextFollowUpDate !== undefined) visit.nextFollowUpDate = String(body.nextFollowUpDate)
    if (body.followUpRemarks !== undefined) visit.followUpRemarks = String(body.followUpRemarks)
    if (body.followUpExecutiveName !== undefined) visit.followUpExecutiveName = String(body.followUpExecutiveName)
    visit.updatedAt = now
    await visit.save()

    await writeVisitAudit(
      req,
      { tenantId: visit.tenantId, schoolId: visit.schoolId },
      'individual_visit_status_changed',
      `Updated individual visit ${id} (${visit.parentName}) to status ${visit.status}`,
    )
    await invalidateCaches()
    return visit.toObject()
  },

  async remove(req: AuthRequest, id: string) {
    assertCanManageVisits(req)
    const tenantFilter = buildTenantFilter(req)
    const visit = await ParentVisitModel.findOne({ id, ...tenantFilter }).lean()
    if (!visit) throw new AppError(404, 'Parent visit not found')
    await ParentVisitModel.deleteOne({ id, ...tenantFilter })
    await writeVisitAudit(req, { tenantId: visit.tenantId, schoolId: visit.schoolId }, 'individual_visit_deleted', `Deleted visit ${id}`)
    await invalidateCaches()
  },
}
