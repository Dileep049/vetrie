import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { StaffModel, type StaffLifecyclePhase } from '../models/Staff.js'
import { StaffAppraisalModel } from '../models/StaffAppraisal.js'
import { withTimestamps } from '../models/base.js'
import { AppError, paginate, parseListQuery, sortItems } from '../utils/response.js'
import {
  matchesDateExact,
  matchesEmployeeType,
  matchesIdExact,
  matchesPhone,
  matchesSelectExact,
  matchesTextPartial,
  resolveAllowlistedSearchBy,
} from '../utils/fieldSearch.js'
import { getHrFilterOptions, matchStaffSearchFields } from './hrFilterOptions.service.js'
import { cacheDelPattern } from '../config/redis.js'
import { createEntityService } from './base/entity.service.js'
import { notificationService } from './notification.service.js'
import { User } from '../models/User.js'
import {
  clampIncrementPercent,
  defaultIncrementPercent,
  resolveAppraisalBand,
} from '../constants/appraisalMatrix.js'
import {
  computeEvaluation,
  inferStaffCategory,
  type StaffCategory,
} from '../constants/appraisalFramework.js'
import {
  addDays,
  clampNoticePeriodDays,
  defaultNoticePeriodDays,
  isExitType,
} from '../constants/exitPolicy.js'
import { resolveDesignationSpec } from '../constants/setupDefaults.js'

const PROCESS_ROLES = new Set(['hr', 'hod', 'admin', 'super_admin'])

const ALLOWED: Record<StaffLifecyclePhase, string[]> = {
  induction: ['complete_induction'],
  appraisal: ['record_appraisal'],
  lifecycle: ['record_appraisal', 'record_lifecycle', 'start_exit'],
  exit_initiated: ['acknowledge_exit'],
  exit_acknowledged: ['complete_notice'],
  exit_notice: ['complete_handover'],
  exit_handover: ['complete_clearance'],
  exit_clearance: ['record_exit_interview'],
  exit_interview: ['record_fnf'],
  fnf_settlement: ['record_fnf', 'issue_exit_docs'],
  exit_documents: ['deactivate_access'],
  exit_access: ['close_exit'],
  exit_closed: [],
}

function assertCanProcess(req: AuthRequest) {
  const role = req.user?.role
  if (!role || !PROCESS_ROLES.has(role)) {
    throw new AppError(403, 'Only HR, HOD, Admin, or Super Admin can update staff lifecycle')
  }
}

function actorName(req: AuthRequest) {
  return req.user?.email || req.user?.sub || 'User'
}

async function invalidateCaches() {
  await Promise.all([
    cacheDelPattern('cache:*/school/staff*'),
    cacheDelPattern('cache:*/school/academic-mapping*'),
    cacheDelPattern('cache:*/school/classes*'),
    cacheDelPattern('cache:*/hrms*'),
  ])
}

async function saveAppraisalHistory(
  doc: { id: string; tenantId: string; schoolId: string },
  input: {
    cycle: string
    staffCategory: StaffCategory
    rating: number
    kraScore: number
    feedbackScore: number
    compositeScore: number
    band: string
    incrementPercent: number
    hrAction: string
    kras: ReturnType<typeof computeEvaluation>['kras']
    feedback: ReturnType<typeof computeEvaluation>['feedback']
    remarks?: string
    recordedBy: string
    now: string
  },
) {
  const existing = await StaffAppraisalModel.findOne({
    schoolId: doc.schoolId,
    staffId: doc.id,
    cycle: input.cycle,
  })
  const patch = {
    staffCategory: input.staffCategory,
    rating: input.rating,
    kraScore: input.kraScore,
    feedbackScore: input.feedbackScore,
    compositeScore: input.compositeScore,
    band: input.band,
    incrementPercent: input.incrementPercent,
    hrAction: input.hrAction,
    kras: input.kras,
    feedback: input.feedback,
    remarks: input.remarks,
    recordedBy: input.recordedBy,
    recordedAt: input.now,
  }
  if (existing) {
    Object.assign(existing, patch)
    existing.updatedAt = input.now
    existing.markModified('kras')
    existing.markModified('feedback')
    await existing.save()
    return
  }
  await StaffAppraisalModel.create(withTimestamps({
    id: `apr-${uuidv4().slice(0, 8)}`,
    tenantId: doc.tenantId,
    schoolId: doc.schoolId,
    staffId: doc.id,
    cycle: input.cycle,
    ...patch,
  }))
}

function parseRatingMap(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const next: Record<string, number> = {}
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const n = Number(raw)
    if (Number.isFinite(n)) next[key] = n
  }
  return next
}

const base = createEntityService({
  model: StaffModel,
  resource: 'staff',
  searchKeys: ['firstName', 'lastName', 'email', 'department', 'employeeId', 'designation'],
  beforeCreate: (data) => {
    const spec = typeof data.designation === 'string' ? resolveDesignationSpec(data.designation) : null
    return {
      ...data,
      lifecyclePhase: data.lifecyclePhase || 'lifecycle',
      systemRole: data.systemRole || spec?.meta.defaultRole,
      designationCategory: data.designationCategory || spec?.meta.category,
      staffCategory: inferStaffCategory(
        typeof data.department === 'string' ? data.department : undefined,
        typeof data.staffCategory === 'string' ? data.staffCategory : spec?.meta.staffCategory,
      ),
    }
  },
  beforeUpdate: (data) => {
    const spec = typeof data.designation === 'string' ? resolveDesignationSpec(data.designation) : null
    const next: Record<string, unknown> = { ...data }
    if (spec) {
      if (typeof next.systemRole !== 'string' || !next.systemRole) next.systemRole = spec.meta.defaultRole
      if (typeof next.designationCategory !== 'string' || !next.designationCategory) {
        next.designationCategory = spec.meta.category
      }
    }
    if (typeof data.staffCategory === 'string' || typeof data.department === 'string') {
      next.staffCategory = inferStaffCategory(
        typeof data.department === 'string' ? data.department : undefined,
        typeof data.staffCategory === 'string' ? data.staffCategory : undefined,
      )
    }
    return next
  },
})

const STAFF_SEARCH_FIELDS = new Set([
  'all',
  'employeeId',
  'staffName',
  'department',
  'designation',
  'phone',
  'email',
  'employeeType',
  'joiningDate',
  'status',
])

const FIELD_HELPERS = {
  matchesTextPartial,
  matchesIdExact,
  matchesSelectExact,
  matchesPhone,
  matchesDateExact,
  matchesEmployeeType,
}

export const staffService = {
  ...base,

  async getFilterOptions(req: AuthRequest) {
    return getHrFilterOptions(req)
  },

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const { page, limit, search, searchBy: rawSearchBy, sortBy, sortOrder, status, extra } = parseListQuery(query)
    const tenantFilter = buildTenantFilter(req)
    if (req.user?.role !== 'super_admin' && !tenantFilter.tenantId) {
      throw new AppError(403, 'Tenant scope required')
    }

    const filter: Record<string, unknown> = { ...tenantFilter }
    if (status) filter.status = status
    if (extra.department) filter.department = extra.department
    if (extra.designation) filter.designation = extra.designation
    if (extra.staffCategory) filter.staffCategory = extra.staffCategory

    let items = (await StaffModel.find(filter).lean()) as unknown as Record<string, unknown>[]

    if (search) {
      const q = search.toLowerCase()
      const searchBy = resolveAllowlistedSearchBy(rawSearchBy ?? query.searchBy, STAFF_SEARCH_FIELDS)
      items = items.filter((s) => matchStaffSearchFields(s, searchBy, q, FIELD_HELPERS))
    }

    const normalizedSortBy = sortBy === 'name' ? 'firstName' : sortBy
    items = sortItems(items, normalizedSortBy, sortOrder as 'asc' | 'desc')
    return paginate(items, page, limit)
  },

  async applyLifecycleAction(req: AuthRequest, id: string, body: Record<string, unknown>) {
    assertCanProcess(req)
    const tenantFilter = buildTenantFilter(req)
    const doc = await StaffModel.findOne({ id, ...tenantFilter })
    if (!doc) throw new AppError(404, 'Staff member not found')

    const action = String(body.action ?? '')
    const phase = (doc.lifecyclePhase || 'lifecycle') as StaffLifecyclePhase
    const allowed = ALLOWED[phase] ?? []
    if (!allowed.includes(action)) {
      throw new AppError(400, `Action "${action}" is not allowed from phase "${phase}"`)
    }

    const now = new Date().toISOString()
    const name = actorName(req)

    switch (action) {
      case 'complete_induction': {
        const checklist = Array.isArray(doc.inductionChecklist) ? doc.inductionChecklist : []
        const incomplete = checklist.filter((t) => t && !t.done)
        if (incomplete.length > 0 && !body.forceComplete) {
          throw new AppError(
            400,
            `Complete all induction tasks first (${incomplete.length} remaining). Open HR documents on the staff record to mark them done.`,
          )
        }
        if (Array.isArray(body.inductionChecklist)) {
          doc.inductionChecklist = body.inductionChecklist.map((item) => {
            const row = item as Record<string, unknown>
            return {
              id: String(row.id || uuidv4()),
              title: String(row.title || 'Task'),
              done: Boolean(row.done),
            }
          })
        }
        doc.inductionDate = String(body.inductionDate || now.slice(0, 10))
        doc.inductionTopics = body.inductionTopics ? String(body.inductionTopics) : undefined
        doc.trainerName = String(body.trainerName || name)
        doc.lifecyclePhase = 'appraisal'
        break
      }
      case 'record_appraisal': {
        if (doc.status !== 'active' && phase === 'lifecycle') {
          throw new AppError(400, 'Only active staff can be appraised in a new cycle')
        }
        const cycle = String(body.appraisalCycle || new Date().getFullYear()).trim()
        if (!cycle) throw new AppError(400, 'Appraisal cycle is required')
        const staffCategory = inferStaffCategory(
          doc.department,
          String(body.staffCategory || doc.staffCategory || ''),
        )
        const evaluation = computeEvaluation({
          staffCategory,
          kpiRatings: parseRatingMap(body.kpiRatings),
          feedbackScores: parseRatingMap(body.feedbackScores),
        })
        const rating = evaluation.compositeScore
        if (rating < 1 || rating > 5) {
          throw new AppError(400, 'Composite score must be between 1.00 and 5.00')
        }
        const band = resolveAppraisalBand(rating)
        const requestedIncrement = body.incrementPercent != null && body.incrementPercent !== ''
          ? Number(body.incrementPercent)
          : defaultIncrementPercent(band)
        if (!Number.isFinite(requestedIncrement)) {
          throw new AppError(400, 'Increment percent is required')
        }
        const incrementPercent = clampIncrementPercent(band, requestedIncrement)
        const remarks = body.appraisalRemarks ? String(body.appraisalRemarks) : undefined
        await saveAppraisalHistory(doc, {
          cycle,
          staffCategory,
          rating,
          kraScore: evaluation.kraScore,
          feedbackScore: evaluation.feedbackScore,
          compositeScore: evaluation.compositeScore,
          band: band.label,
          incrementPercent,
          hrAction: band.hrAction,
          kras: evaluation.kras,
          feedback: evaluation.feedback,
          remarks,
          recordedBy: name,
          now,
        })
        doc.staffCategory = staffCategory
        doc.appraisalCycle = cycle
        doc.appraisalRating = rating.toFixed(2)
        doc.appraisalBand = band.label
        doc.appraisalIncrementPercent = incrementPercent
        doc.appraisalHrAction = band.hrAction
        doc.appraisalKraScore = evaluation.kraScore
        doc.appraisalFeedbackScore = evaluation.feedbackScore
        doc.appraisalRemarks = remarks
        doc.lastAppraisalAt = now
        if (phase === 'appraisal') doc.lifecyclePhase = 'lifecycle'
        break
      }
      case 'record_lifecycle':
        doc.lifecycleEvent = (['promotion', 'transfer', 'increment', 'role_change', 'confirmation'].includes(String(body.lifecycleEvent))
          ? String(body.lifecycleEvent)
          : 'confirmation') as typeof doc.lifecycleEvent
        doc.lifecycleNotes = body.lifecycleNotes ? String(body.lifecycleNotes) : undefined
        doc.lastLifecycleAt = now
        doc.lifecyclePhase = 'lifecycle'
        break
      case 'start_exit': {
        const category = inferStaffCategory(doc.department, doc.staffCategory)
        const rawType = String(body.exitType || '')
        const exitType = isExitType(rawType) ? rawType : 'resignation'
        const noticeDays = clampNoticePeriodDays(
          category,
          body.noticePeriodDays != null && body.noticePeriodDays !== ''
            ? Number(body.noticePeriodDays)
            : defaultNoticePeriodDays(category),
        )
        const initiatedOn = now.slice(0, 10)
        doc.exitType = exitType as typeof doc.exitType
        doc.exitReason = String(body.exitReason || '')
        doc.noticePeriodDays = noticeDays
        doc.lastWorkingDay = body.lastWorkingDay
          ? String(body.lastWorkingDay).slice(0, 10)
          : addDays(initiatedOn, noticeDays)
        doc.skipNoticeHandover = exitType === 'absconding' && Boolean(body.skipNoticeHandover)
        doc.exitInitiatedAt = now
        doc.lifecyclePhase = 'exit_initiated'
        try {
          const hrUsers = await User.find({
            schoolId: doc.schoolId,
            role: { $in: ['hr', 'admin', 'principal'] },
            isActive: true,
          }).select('id email role').lean()
          await notificationService.notifyUsers({
            tenantId: String(doc.tenantId),
            schoolId: String(doc.schoolId),
            settingKey: 'hrExit',
            users: hrUsers,
            type: 'hr_exit',
            title: 'Exit initiated',
            message: `${doc.firstName} ${doc.lastName} exit started (${exitType}). LWD ${doc.lastWorkingDay}.`,
            sourceType: 'staff',
            sourceId: `exit:${doc.id}:${now}`,
          })
        } catch {
          // non-blocking
        }
        break
      }
      case 'acknowledge_exit': {
        const managerName = String(body.exitManagerName || name).trim()
        if (!managerName) throw new AppError(400, 'Manager name is required to confirm last working day')
        const confirmedLwd = String(body.exitManagerConfirmedLwd || doc.lastWorkingDay || now.slice(0, 10)).slice(0, 10)
        doc.exitAcknowledgedAt = now
        doc.exitAcknowledgedBy = String(body.exitAcknowledgedBy || name)
        doc.exitManagerName = managerName
        doc.exitManagerConfirmedLwd = confirmedLwd
        doc.lastWorkingDay = confirmedLwd
        const skip = Boolean(doc.skipNoticeHandover) || Boolean(body.skipNoticeHandover)
        if (skip && doc.exitType === 'absconding') {
          doc.skipNoticeHandover = true
          doc.noticeNotes = body.noticeNotes ? String(body.noticeNotes) : (doc.noticeNotes || 'Notice and handover skipped for absconding')
          doc.lifecyclePhase = 'exit_clearance'
        } else {
          doc.lifecyclePhase = 'exit_acknowledged'
        }
        break
      }
      case 'complete_notice':
        doc.noticePeriodDays = clampNoticePeriodDays(
          inferStaffCategory(doc.department, doc.staffCategory),
          body.noticePeriodDays != null && body.noticePeriodDays !== ''
            ? Number(body.noticePeriodDays)
            : Number(doc.noticePeriodDays || defaultNoticePeriodDays(doc.staffCategory)),
        )
        doc.noticeNotes = body.noticeNotes ? String(body.noticeNotes) : undefined
        doc.lifecyclePhase = 'exit_notice'
        break
      case 'complete_handover': {
        const signedBy = String(body.handoverSignedBy || '').trim()
        if (!signedBy) throw new AppError(400, 'Manager sign-off is required to complete handover')
        const items = Array.isArray(body.handoverItems)
          ? (body.handoverItems as unknown[]).map((item) => String(item)).filter(Boolean)
          : []
        if (items.length === 0) throw new AppError(400, 'Select at least one handover item')
        doc.handoverItems = items
        doc.handoverNotes = body.handoverNotes ? String(body.handoverNotes) : undefined
        doc.handoverSignedBy = signedBy
        doc.handoverSignedAt = now
        doc.lifecyclePhase = 'exit_handover'
        break
      }
      case 'complete_clearance': {
        const hr = Boolean(body.clearanceHr)
        const it = Boolean(body.clearanceIt)
        const admin = Boolean(body.clearanceAdmin)
        const finance = Boolean(body.clearanceFinance)
        const library = Boolean(body.clearanceLibrary)
        if (!hr || !it || !admin || !finance || !library) {
          throw new AppError(400, 'All clearance departments must sign off (HR, IT, Admin, Finance, Library)')
        }
        doc.clearanceHr = hr
        doc.clearanceIt = it
        doc.clearanceAdmin = admin
        doc.clearanceFinance = finance
        doc.clearanceLibrary = library
        doc.clearanceNotes = body.clearanceNotes ? String(body.clearanceNotes) : undefined
        doc.lifecyclePhase = 'exit_clearance'
        break
      }
      case 'record_exit_interview':
        doc.exitInterviewAt = String(body.exitInterviewAt || now.slice(0, 10))
        doc.exitInterviewBy = String(body.exitInterviewBy || name)
        doc.exitInterviewNotes = body.exitInterviewNotes ? String(body.exitInterviewNotes) : undefined
        doc.lifecyclePhase = 'exit_interview'
        break
      case 'record_fnf': {
        const salary = Number(body.fnfSalary ?? 0)
        const leaveEncashment = Number(body.fnfLeaveEncashment ?? 0)
        const gratuity = Number(body.fnfGratuity ?? 0)
        const noticeShortfall = Number(body.fnfNoticeShortfall ?? 0)
        const loanDeductions = Number(body.fnfLoanDeductions ?? 0)
        const credits = salary + leaveEncashment + gratuity
        const deductions = noticeShortfall + loanDeductions
        doc.fnfSalary = salary
        doc.fnfLeaveEncashment = leaveEncashment
        doc.fnfGratuity = gratuity
        doc.fnfNoticeShortfall = noticeShortfall
        doc.fnfLoanDeductions = loanDeductions
        doc.fnfAmount = Number.isFinite(Number(body.fnfAmount)) ? Number(body.fnfAmount) : credits
        doc.fnfDeductions = Number.isFinite(Number(body.fnfDeductions)) ? Number(body.fnfDeductions) : deductions
        doc.fnfPaidOn = body.fnfPaidOn ? String(body.fnfPaidOn) : now.slice(0, 10)
        doc.fnfNotes = body.fnfNotes ? String(body.fnfNotes) : undefined
        doc.fnfSettled = true
        doc.lifecyclePhase = 'fnf_settlement'
        break
      }
      case 'issue_exit_docs':
        if (!doc.fnfSettled) throw new AppError(400, 'Record full & final settlement before issuing exit documents')
        doc.relievingIssued = Boolean(body.relievingIssued)
        doc.experienceIssued = Boolean(body.experienceIssued)
        doc.taxDocsIssued = Boolean(body.taxDocsIssued)
        if (!doc.relievingIssued || !doc.experienceIssued || !doc.taxDocsIssued) {
          throw new AppError(400, 'Relieving letter, experience certificate, and tax documents must all be issued')
        }
        doc.docsIssuedAt = now
        doc.lifecyclePhase = 'exit_documents'
        break
      case 'deactivate_access':
        if (!doc.relievingIssued || !doc.experienceIssued || !doc.taxDocsIssued) {
          throw new AppError(400, 'Issue exit documents before deactivating access')
        }
        if (!body.accessSecurityConfirmed && !doc.accessSecurityConfirmed) {
          throw new AppError(400, 'Confirm data security before deactivating access')
        }
        doc.accessSecurityConfirmed = true
        doc.accessDeactivatedAt = now
        doc.accessDeactivatedBy = String(body.accessDeactivatedBy || name)
        doc.lifecyclePhase = 'exit_access'
        break
      case 'close_exit': {
        if (!doc.fnfSettled) throw new AppError(400, 'Record full & final settlement before closing exit')
        if (!doc.docsIssuedAt) throw new AppError(400, 'Issue exit documents before closing exit')
        if (!doc.accessDeactivatedAt) throw new AppError(400, 'Deactivate access before closing exit')
        doc.exitClosedAt = now
        doc.exitClosedBy = String(body.exitClosedBy || name)
        doc.status = (doc.exitType === 'termination' || doc.exitType === 'absconding') ? 'terminated' : 'resigned'
        doc.lifecyclePhase = 'exit_closed'
        break
      }
      default:
        throw new AppError(400, 'Unknown lifecycle action')
    }

    doc.updatedAt = now
    await doc.save()
    await invalidateCaches()
    return doc.toObject()
  },

  async getAppraisal(req: AuthRequest, id: string, cycle?: string) {
    const tenantFilter = buildTenantFilter(req)
    const staff = await StaffModel.findOne({ id, ...tenantFilter }).lean()
    if (!staff) throw new AppError(404, 'Staff member not found')
    const year = String(cycle || staff.appraisalCycle || new Date().getFullYear())
    const appraisal = await StaffAppraisalModel.findOne({
      schoolId: staff.schoolId,
      staffId: staff.id,
      cycle: year,
    }).lean()
    const staffCategory = inferStaffCategory(staff.department, staff.staffCategory)
    return {
      staffId: staff.id,
      cycle: year,
      staffCategory,
      appraisal: appraisal ?? null,
    }
  },

  async updateDocuments(req: AuthRequest, id: string, body: Record<string, unknown>) {
    assertCanProcess(req)
    const tenantFilter = buildTenantFilter(req)
    const doc = await StaffModel.findOne({ id, ...tenantFilter })
    if (!doc) throw new AppError(404, 'Staff member not found')
    const incoming = (body.documents && typeof body.documents === 'object'
      ? body.documents
      : body) as Record<string, unknown>
    const current = { ...(doc.documents || {}) } as Record<string, { status?: string; url?: string; verifiedAt?: string; notes?: string }>
    for (const [key, value] of Object.entries(incoming)) {
      if (!value || typeof value !== 'object') continue
      const row = value as Record<string, unknown>
      current[key] = {
        status: row.status ? String(row.status) : current[key]?.status || 'pending',
        url: row.url !== undefined ? String(row.url || '') : current[key]?.url,
        verifiedAt: row.verifiedAt ? String(row.verifiedAt) : current[key]?.verifiedAt,
        notes: row.notes !== undefined ? String(row.notes || '') : current[key]?.notes,
      }
    }
    doc.documents = current
    if (body.reportingManagerId !== undefined) {
      doc.reportingManagerId = String(body.reportingManagerId || '') || undefined
      doc.reportingManagerName = body.reportingManagerName
        ? String(body.reportingManagerName)
        : doc.reportingManagerName
    }
    if (Array.isArray(body.inductionChecklist)) {
      doc.inductionChecklist = body.inductionChecklist.map((item) => {
        const row = item as Record<string, unknown>
        return {
          id: String(row.id || uuidv4()),
          title: String(row.title || 'Task'),
          done: Boolean(row.done),
        }
      })
    }
    doc.updatedAt = new Date().toISOString()
    await doc.save()
    await invalidateCaches()
    return doc.toObject()
  },

  async updateAcademicAssignments(req: AuthRequest, id: string, body: Record<string, unknown>) {
    if (!req.user || !['admin', 'super_admin', 'principal', 'hr', 'hod'].includes(req.user.role)) {
      throw new AppError(403, 'Not allowed to configure staff academic assignments')
    }
    const tenantFilter = buildTenantFilter(req)
    const doc = await StaffModel.findOne({ id, ...tenantFilter })
    if (!doc) throw new AppError(404, 'Staff member not found')

    const toCleanArray = (raw: unknown): string[] =>
      Array.isArray(raw) ? [...new Set(raw.map((v) => String(v || '').trim()).filter(Boolean))] : []

    if (body.teachingSubjects !== undefined) doc.teachingSubjects = toCleanArray(body.teachingSubjects)
    if (body.eligibleGrades !== undefined) doc.eligibleGrades = toCleanArray(body.eligibleGrades)
    if (body.eligibleSections !== undefined) doc.eligibleSections = toCleanArray(body.eligibleSections)
    if (body.academicYears !== undefined) doc.academicYears = toCleanArray(body.academicYears)
    if (body.academicRoles !== undefined) doc.academicRoles = toCleanArray(body.academicRoles)
    if (body.department !== undefined && String(body.department).trim()) {
      doc.department = String(body.department).trim()
    }
    if (body.campus !== undefined) doc.campus = String(body.campus || '').trim() || undefined
    if (body.classTeacherEligible !== undefined) doc.classTeacherEligible = Boolean(body.classTeacherEligible)
    if (body.coordinatorEligible !== undefined) doc.coordinatorEligible = Boolean(body.coordinatorEligible)
    if (body.lmsInstructorEligible !== undefined) doc.lmsInstructorEligible = Boolean(body.lmsInstructorEligible)
    if (body.substituteEligible !== undefined) doc.substituteEligible = Boolean(body.substituteEligible)
    if (body.status !== undefined && ['active', 'on_leave', 'resigned', 'terminated'].includes(String(body.status))) {
      doc.status = String(body.status) as 'active' | 'on_leave' | 'resigned' | 'terminated'
    }

    doc.updatedAt = new Date().toISOString()
    await doc.save()
    await invalidateCaches()
    return doc.toObject()
  },
}
