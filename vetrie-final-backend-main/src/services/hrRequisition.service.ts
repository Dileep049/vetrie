import { v4 as uuidv4 } from 'uuid'
import { randomBytes } from 'crypto'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { HrRequisitionModel, type IHrCandidate, type HrRequisitionStatus, type IHrRequisition, type IHrActionHistoryEntry, type IHrOnboardingTask } from '../models/HrRequisition.js'
import { JobModel } from '../models/Job.js'
import { StaffModel } from '../models/Staff.js'
import { SchoolModel } from '../models/School.js'
import { User } from '../models/User.js'
import { Role } from '../models/Role.js'
import { withTimestamps } from '../models/base.js'
import { AppError, parseListQuery, paginate, sortItems } from '../utils/response.js'
import {
  matchesDateExact,
  matchesEmployeeType,
  matchesIdExact,
  matchesPhone,
  matchesSelectExact,
  matchesTextPartial,
  resolveAllowlistedSearchBy,
} from '../utils/fieldSearch.js'
import { getHrFilterOptions } from './hrFilterOptions.service.js'
import { cacheDelPattern } from '../config/redis.js'
import { logger } from '../config/logger.js'
import { env } from '../config/env.js'
import { isValidEmail, sendTenantEmail } from './mail.service.js'
import { offerLetterTemplateService, renderOfferLetter } from './offerLetterTemplate.service.js'
import { isOfferDeclineReason, OFFER_DECLINE_REASONS } from '../constants/offerDeclineReasons.js'
import { hashPassword } from '../utils/password.js'
import { notificationService } from './notification.service.js'
import { DEFAULT_HR_REQUIRED_DOCS } from '../models/HrApplicationFormConfig.js'

const SEARCH_KEYS = ['requisitionNumber', 'department', 'designation', 'raisedByName', 'selectedCandidateName', 'recruiterName']

async function invalidateCaches() {
  await Promise.all([
    cacheDelPattern('cache:*/hrms*'),
    cacheDelPattern('cache:*/hr-requisitions*'),
    cacheDelPattern('cache:*/operations/jobs*'),
    cacheDelPattern('cache:*/school/staff*'),
  ])
}

function actorName(req: AuthRequest) {
  return req.user?.email || req.user?.sub || 'User'
}

function pushHistory(
  doc: IHrRequisition,
  entry: Omit<IHrActionHistoryEntry, 'id'>,
) {
  const history = [...(doc.actionHistory || [])]
  history.push({ id: uuidv4(), ...entry })
  doc.actionHistory = history
}

function defaultOnboardingTasks(joiningDate: string): IHrOnboardingTask[] {
  return [
    { id: uuidv4(), title: 'Create school email / login', assigneeRole: 'it', completed: false, dueDate: joiningDate },
    { id: uuidv4(), title: 'Issue employee ID card', assigneeRole: 'admin', completed: false, dueDate: joiningDate },
    { id: uuidv4(), title: 'Allocate assets / workstation', assigneeRole: 'it', completed: false, dueDate: joiningDate },
    { id: uuidv4(), title: 'Collect joining documents', assigneeRole: 'hr', completed: false, dueDate: joiningDate },
    { id: uuidv4(), title: 'Induction orientation', assigneeRole: 'hr', completed: false, dueDate: joiningDate },
  ]
}

async function safeStageEmail(options: Parameters<typeof sendTenantEmail>[0]) {
  try {
    await sendTenantEmail(options)
    return { sent: true as const }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Email failed'
    logger.warn('HR stage email failed', { to: options.to, err })
    return { sent: false as const, error: message }
  }
}

function nextReqNumber() {
  const year = new Date().getFullYear()
  return `HR-${year}-${uuidv4().slice(0, 5).toUpperCase()}`
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function letterBodyToHtml(letterBody: string) {
  return letterBody
    .split('\n')
    .map((line) => {
      const escaped = escapeHtml(line)
      return escaped.trim() ? `<p>${escaped}</p>` : '<br/>'
    })
    .join('')
}

function offerAcceptanceButtonsHtml(token: string) {
  const base = `${env.FRONTEND_URL.replace(/\/$/, '')}/offer-response?token=${encodeURIComponent(token)}`
  const acceptUrl = `${base}&decision=accept`
  const rejectUrl = `${base}&decision=reject`
  return `
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0 20px" />
    <p style="font-size:16px;font-weight:700;color:#0f172a;margin:0 0 8px">Candidate Acceptance</p>
    <p style="font-size:14px;color:#475569;margin:0 0 16px">Please accept or reject this offer. If you reject, you will choose a reason and the offer will be cancelled.</p>
    <table role="presentation" cellpadding="0" cellspacing="0">
      <tr>
        <td style="padding-right:12px">
          <a href="${acceptUrl}" style="display:inline-block;background:#0D6B68;color:#ffffff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">Accept</a>
        </td>
        <td>
          <a href="${rejectUrl}" style="display:inline-block;background:#EF4444;color:#ffffff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">Reject</a>
        </td>
      </tr>
    </table>
  `
}

export function applyCandidateOfferDecision(
  doc: IHrRequisition & { markModified?: (key: string) => void },
  input: { decision: 'accepted' | 'declined'; reason?: string; notes?: string; now: string },
) {
  if (input.decision === 'accepted' && (doc.offerResponse === 'accepted' || doc.status === 'onboarding')) {
    const notes = input.notes ? String(input.notes).trim() : ''
    if (notes) doc.offerResponseNotes = notes
    doc.offerResponse = 'accepted'
    doc.status = 'onboarding'
    return
  }

  if (doc.offerResponse === 'accepted' || doc.offerResponse === 'declined') {
    throw new AppError(400, 'This offer has already been responded to')
  }
  if (doc.status !== 'offer_accepted') {
    throw new AppError(400, 'This offer is no longer awaiting a candidate response')
  }

  if (input.decision === 'declined') {
    const reason = String(input.reason || '').trim()
    if (!isOfferDeclineReason(reason)) {
      throw new AppError(400, 'Please select a reason for rejection')
    }
    const notes = String(input.notes || '').trim()
    if (reason === 'Other' && !notes) {
      throw new AppError(400, 'Please add a short note for “Other”')
    }
    doc.offerResponse = 'declined'
    doc.offerDeclineReason = reason
    doc.offerResponseNotes = notes || reason
    doc.offerRespondedAt = input.now
    for (const candidate of doc.candidates) candidate.selected = false
    doc.markModified?.('candidates')
    doc.selectedCandidateId = undefined
    doc.selectedCandidateName = undefined
    doc.status = 'screening'
    return
  }

  doc.offerResponse = 'accepted'
  doc.offerRespondedAt = input.now
  doc.offerResponseNotes = input.notes ? String(input.notes).trim() || undefined : undefined
  doc.offerDeclineReason = undefined
  doc.status = 'onboarding'
}

const ALLOWED: Record<HrRequisitionStatus, string[]> = {
  hod_raised: ['submit_to_principal', 'withdraw'],
  principal_review: ['principal_approve', 'principal_reject', 'principal_hold'],
  hr_initiated: ['initiate_hiring'],
  job_posted: ['post_job'],
  screening: ['shortlist_candidates'],
  interview: ['record_interviews'],
  final_selection: ['select_candidate'],
  offer_released: ['release_offer'],
  offer_accepted: ['record_offer_response'],
  onboarding: ['complete_onboarding'],
  hired: [],
  // Legacy post-onboarding statuses — controlled in Staff section now
  induction: [],
  appraisal: [],
  lifecycle: [],
  exit_initiated: [],
  fnf_settlement: [],
  exit_closed: [],
  rejected: [],
  on_hold: ['principal_approve', 'withdraw'],
  withdrawn: [],
}

const RAISE_ROLES = new Set(['hod', 'principal', 'hr', 'admin', 'super_admin'])
const PRINCIPAL_DECISION_ROLES = new Set(['principal'])
const PROCESS_ROLES = new Set(['hr', 'admin', 'super_admin'])
const PRINCIPAL_DECISION_ACTIONS = new Set(['principal_approve', 'principal_reject', 'principal_hold'])
const HOD_HANDOFF_ACTIONS = new Set(['submit_to_principal', 'withdraw'])

function assertCanRaise(req: AuthRequest) {
  const role = req.user?.role
  if (!role || !RAISE_ROLES.has(role)) {
    throw new AppError(403, 'Only HOD, Principal, HR, Admin, or Super Admin can raise a staff requisition')
  }
}

function assertCanPerformAction(req: AuthRequest, action: string) {
  const role = req.user?.role
  if (!role) throw new AppError(403, 'Authentication required')

  if (PRINCIPAL_DECISION_ACTIONS.has(action)) {
    if (!PRINCIPAL_DECISION_ROLES.has(role)) {
      throw new AppError(403, 'Only the Principal can approve or decline this requisition')
    }
    return
  }

  if (HOD_HANDOFF_ACTIONS.has(action)) {
    if (!RAISE_ROLES.has(role) && !PROCESS_ROLES.has(role)) {
      throw new AppError(403, 'You are not allowed to perform this requisition action')
    }
    return
  }

  if (!PROCESS_ROLES.has(role)) {
    throw new AppError(403, 'Only HR, Admin, or Super Admin can process hiring stages')
  }
}

const HR_PIPELINE_SEARCH_FIELDS = new Set([
  'all',
  'requisitionNumber',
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

export const hrRequisitionService = {
  async getFilterOptions(req: AuthRequest) {
    return getHrFilterOptions(req)
  },

  async list(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const { page, limit, search, searchBy: rawSearchBy, sortBy, sortOrder, status, extra } = parseListQuery(
      req.query as Record<string, unknown>,
    )
    const filter: Record<string, unknown> = { ...tenantFilter }
    if (status === 'active') {
      filter.status = {
        $in: [
          'hod_raised',
          'principal_review',
          'hr_initiated',
          'job_posted',
          'screening',
          'interview',
          'final_selection',
          'offer_released',
          'offer_accepted',
          'onboarding',
          'on_hold',
        ],
      }
    } else if (status) {
      filter.status = status
    }
    if (extra.department) filter.department = extra.department

    let items = (await HrRequisitionModel.find(filter).lean()) as unknown as Record<string, unknown>[]
    if (search) {
      const q = search.toLowerCase()
      const searchBy = resolveAllowlistedSearchBy(rawSearchBy ?? req.query.searchBy, HR_PIPELINE_SEARCH_FIELDS)
      items = items.filter((r) => {
        const candidates = Array.isArray(r.candidates) ? (r.candidates as Array<Record<string, unknown>>) : []
        switch (searchBy) {
          case 'requisitionNumber':
          case 'employeeId':
            return matchesIdExact(r.requisitionNumber, q) || matchesIdExact(r.employeeId, q)
          case 'staffName':
            return (
              matchesTextPartial(r.selectedCandidateName, q) ||
              matchesTextPartial(r.raisedByName, q) ||
              matchesTextPartial(r.recruiterName, q) ||
              candidates.some((c) => matchesTextPartial(c.name, q))
            )
          case 'department':
            return matchesSelectExact(r.department, q)
          case 'designation':
            return matchesSelectExact(r.designation, q)
          case 'phone':
            return candidates.some((c) => matchesPhone(c.phone, q))
          case 'email':
            return matchesTextPartial(r.offerEmailTo, q) || candidates.some((c) => matchesTextPartial(c.email, q))
          case 'employeeType':
            return matchesEmployeeType(undefined, r.employmentType, undefined, q)
          case 'joiningDate':
            return (
              matchesDateExact(r.offerJoiningDate, q) ||
              matchesDateExact(r.onboardingDate, q) ||
              matchesDateExact(r.requiredByDate, q)
            )
          case 'status':
            return matchesSelectExact(r.status, q)
          default:
            return (
              matchesTextPartial(r.requisitionNumber, q) ||
              matchesTextPartial(r.employeeId, q) ||
              matchesTextPartial(r.department, q) ||
              matchesTextPartial(r.designation, q) ||
              matchesTextPartial(r.raisedByName, q) ||
              matchesTextPartial(r.selectedCandidateName, q) ||
              matchesTextPartial(r.recruiterName, q) ||
              matchesTextPartial(r.offerEmailTo, q) ||
              candidates.some(
                (c) => matchesTextPartial(c.name, q) || matchesPhone(c.phone, q) || matchesTextPartial(c.email, q),
              )
            )
        }
      })
    }
    const order: 'asc' | 'desc' = sortOrder === 'asc' ? 'asc' : 'desc'
    const sorted = sortItems(items, sortBy, order)
    return paginate(sorted, page, limit)
  },

  async getById(req: AuthRequest, id: string) {
    const tenantFilter = buildTenantFilter(req)
    const doc = await HrRequisitionModel.findOne({ id, ...tenantFilter }).lean()
    if (!doc) throw new AppError(404, 'HR requisition not found')
    return doc
  },

  async previewOffer(req: AuthRequest, id: string, query: Record<string, unknown> = {}) {
    const doc = await this.getById(req, id)
    const selected = doc.candidates.find((c) => c.id === doc.selectedCandidateId)
    const ctc = query.ctc != null ? String(query.ctc) : (doc.offerCtc != null ? String(doc.offerCtc) : '')
    const joiningDate = String(query.joiningDate || doc.offerJoiningDate || '')
    const notes = String(query.notes ?? doc.offerNotes ?? '')
    return offerLetterTemplateService.previewForRequisition(req, {
      schoolId: doc.schoolId,
      tenantId: doc.tenantId,
      candidateName: selected?.name || doc.selectedCandidateName || '',
      designation: doc.designation,
      department: doc.department,
      ctc,
      joiningDate,
      requisitionNumber: doc.requisitionNumber,
      notes,
    })
  },

  async create(req: AuthRequest, body: Record<string, unknown>) {
    assertCanRaise(req)
    const tenantFilter = buildTenantFilter(req)
    const designation = String(body.designation ?? '').trim()
    const department = String(body.department ?? '').trim()
    const justification = String(body.justification ?? '').trim()
    if (!designation || !department || !justification) {
      throw new AppError(400, 'Department, designation and justification are required')
    }

    const doc = withTimestamps({
      id: `hrq-${uuidv4().slice(0, 8)}`,
      tenantId: tenantFilter.tenantId || String(body.tenantId || ''),
      schoolId: tenantFilter.schoolId || String(body.schoolId || ''),
      requisitionNumber: nextReqNumber(),
      status: 'hod_raised',
      department,
      designation,
      positions: Math.max(1, Number(body.positions ?? 1)),
      employmentType: body.employmentType === 'non_teaching' || body.employmentType === 'admin'
        ? body.employmentType
        : 'teaching',
      justification,
      requiredByDate: body.requiredByDate ? String(body.requiredByDate) : undefined,
      qualificationRequired: body.qualificationRequired ? String(body.qualificationRequired) : undefined,
      experienceRequired: body.experienceRequired ? String(body.experienceRequired) : undefined,
      raisedByName: String(body.raisedByName || actorName(req)),
      raisedByRole: String(body.raisedByRole || req.user?.role || 'hod'),
      raisedAt: new Date().toISOString(),
      candidates: [],
      notes: body.notes ? String(body.notes) : undefined,
    })
    await HrRequisitionModel.create(doc)
    await invalidateCaches()
    return doc
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const doc = await HrRequisitionModel.findOne({ id, ...tenantFilter })
    if (!doc) throw new AppError(404, 'HR requisition not found')
    const allowed = [
      'department', 'designation', 'positions', 'employmentType', 'justification',
      'requiredByDate', 'qualificationRequired', 'experienceRequired', 'notes',
    ]
    for (const key of allowed) {
      if (body[key] !== undefined) (doc as unknown as Record<string, unknown>)[key] = body[key]
    }
    doc.updatedAt = new Date().toISOString()
    await doc.save()
    await invalidateCaches()
    return doc.toObject()
  },

  async remove(req: AuthRequest, id: string) {
    const tenantFilter = buildTenantFilter(req)
    const doc = await HrRequisitionModel.findOneAndDelete({ id, ...tenantFilter })
    if (!doc) throw new AppError(404, 'HR requisition not found')
    await invalidateCaches()
  },

  async applyStageAction(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const doc = await HrRequisitionModel.findOne({ id, ...tenantFilter })
    if (!doc) throw new AppError(404, 'HR requisition not found')

    const action = String(body.action ?? '')
    const status = doc.status as HrRequisitionStatus
    const allowed = ALLOWED[status] ?? []
    const alreadyAccepted =
      action === 'record_offer_response'
      && (status === 'onboarding' || doc.offerResponse === 'accepted')
    if (alreadyAccepted && String(body.offerResponse) === 'declined') {
      throw new AppError(400, 'Candidate already accepted this offer; it cannot be cancelled from here')
    }
    if (!allowed.includes(action) && !(alreadyAccepted && String(body.offerResponse) !== 'declined')) {
      throw new AppError(400, `Action "${action}" is not allowed from status "${status}"`)
    }
    assertCanPerformAction(req, action)

    const now = new Date().toISOString()
    const name = actorName(req)
    const fromStatus = doc.status
    let emailSent: boolean | undefined
    let emailError: string | undefined

    switch (action) {
      case 'submit_to_principal':
        doc.status = 'principal_review'
        break
      case 'principal_approve':
        doc.principalDecision = 'approved'
        doc.principalName = String(body.principalName || name)
        doc.principalDecidedAt = now
        doc.principalRemarks = body.principalRemarks ? String(body.principalRemarks) : undefined
        doc.status = 'hr_initiated'
        break
      case 'principal_reject':
        doc.principalDecision = 'rejected'
        doc.principalName = String(body.principalName || name)
        doc.principalDecidedAt = now
        doc.principalRemarks = body.principalRemarks ? String(body.principalRemarks) : undefined
        doc.status = 'rejected'
        break
      case 'principal_hold':
        doc.principalDecision = 'on_hold'
        doc.principalName = String(body.principalName || name)
        doc.principalDecidedAt = now
        doc.principalRemarks = body.principalRemarks ? String(body.principalRemarks) : undefined
        doc.status = 'on_hold'
        break
      case 'initiate_hiring':
        doc.recruiterName = String(body.recruiterName || '').trim()
        if (!doc.recruiterName) throw new AppError(400, 'Recruiter name is required')
        doc.recruiterAssignedAt = now
        doc.salaryBudget = body.salaryBudget != null ? Number(body.salaryBudget) : undefined
        doc.hiringPriority = (['low', 'medium', 'high', 'urgent'].includes(String(body.hiringPriority))
          ? String(body.hiringPriority)
          : 'medium') as typeof doc.hiringPriority
        doc.hrNotes = body.hrNotes ? String(body.hrNotes) : undefined
        doc.status = 'job_posted'
        break
      case 'post_job': {
        const channel = String(body.postingChannel || 'website') as 'website' | 'walk_in' | 'both'
        doc.postingChannel = channel
        doc.postedAt = now
        doc.closingDate = body.closingDate ? String(body.closingDate) : undefined
        doc.jobDescription = String(body.jobDescription || doc.justification)
        doc.applyToken = randomBytes(20).toString('hex')
        if (channel === 'website' || channel === 'both') {
          const job = withTimestamps({
            id: `job-${uuidv4().slice(0, 8)}`,
            tenantId: doc.tenantId,
            schoolId: doc.schoolId,
            title: doc.designation,
            department: doc.department,
            description: doc.jobDescription || doc.justification,
            positions: doc.positions,
            status: 'open',
            postedAt: now,
            closingDate: doc.closingDate,
          })
          await JobModel.create(job)
          doc.jobPostingId = job.id
        }
        doc.status = 'screening'
        break
      }
      case 'shortlist_candidates': {
        const incoming = Array.isArray(body.candidates) ? body.candidates as Record<string, unknown>[] : []
        if (incoming.length === 0) throw new AppError(400, 'Add at least one candidate to shortlist')
        doc.candidates = incoming.map((c) => ({
          id: String(c.id || `cand-${uuidv4().slice(0, 6)}`),
          name: String(c.name || '').trim(),
          phone: c.phone ? String(c.phone) : undefined,
          email: c.email ? String(c.email) : undefined,
          source: (['website', 'walk_in', 'referral', 'agency', 'internal'].includes(String(c.source))
            ? String(c.source)
            : 'walk_in') as IHrCandidate['source'],
          screeningNotes: c.screeningNotes ? String(c.screeningNotes) : undefined,
          shortlisted: c.shortlisted !== false,
        })).filter((c) => c.name)
        if (doc.candidates.length === 0) throw new AppError(400, 'Candidate name is required')
        doc.status = 'interview'
        break
      }
      case 'record_interviews': {
        const updates = Array.isArray(body.candidates) ? body.candidates as Record<string, unknown>[] : []
        if (updates.length === 0) throw new AppError(400, 'Record interview outcome for at least one candidate')
        const byId = new Map(doc.candidates.map((c) => [c.id, c]))
        for (const u of updates) {
          const existing = byId.get(String(u.id))
          if (!existing) continue
          existing.interviewType = (['demo_class', 'hod', 'demo_and_hod', 'hr', 'management'].includes(String(u.interviewType))
            ? String(u.interviewType)
            : 'hod') as IHrCandidate['interviewType']
          existing.interviewDate = u.interviewDate ? String(u.interviewDate) : now
          existing.interviewNotes = u.interviewNotes ? String(u.interviewNotes) : undefined
          existing.interviewScore = u.interviewScore != null ? Number(u.interviewScore) : undefined
          if (!existing.documentChecklist?.length) {
            existing.documentChecklist = DEFAULT_HR_REQUIRED_DOCS.map((key) => ({
              key,
              label: key,
              status: 'pending' as const,
            }))
          }
          if (Array.isArray(u.documentChecklist)) {
            existing.documentChecklist = u.documentChecklist.map((d) => {
              const row = d as Record<string, unknown>
              return {
                key: String(row.key || 'doc'),
                label: String(row.label || row.key || 'Document'),
                status: (['pending', 'received', 'verified', 'rejected'].includes(String(row.status))
                  ? String(row.status)
                  : 'pending') as 'pending' | 'received' | 'verified' | 'rejected',
                url: row.url ? String(row.url) : undefined,
                notes: row.notes ? String(row.notes) : undefined,
              }
            })
          }
          if (existing.email && isValidEmail(existing.email) && existing.interviewDate) {
            const mail = await safeStageEmail({
              tenantId: String(doc.tenantId),
              to: existing.email,
              subject: `Interview scheduled — ${doc.designation}`,
              html: `<p>Hello ${escapeHtml(existing.name)},</p>
                <p>Your interview for <strong>${escapeHtml(doc.designation)}</strong> (${escapeHtml(doc.department)}) is scheduled on <strong>${escapeHtml(existing.interviewDate)}</strong>.</p>
                <p>Type: ${escapeHtml(existing.interviewType || 'interview')}</p>`,
              text: `Interview for ${doc.designation} on ${existing.interviewDate}`,
            })
            emailSent = mail.sent
            emailError = mail.error
          }
        }
        doc.markModified('candidates')
        doc.status = 'final_selection'
        break
      }
      case 'select_candidate': {
        const candidateId = String(body.selectedCandidateId || '')
        const candidate = doc.candidates.find((c) => c.id === candidateId)
        if (!candidate) throw new AppError(400, 'Select a shortlisted candidate')
        doc.candidates = doc.candidates.map((c) => ({ ...c, selected: c.id === candidateId }))
        doc.selectedCandidateId = candidate.id
        doc.selectedCandidateName = candidate.name
        doc.selectionDecidedBy = String(body.selectionDecidedBy || name)
        doc.selectionRemarks = body.selectionRemarks ? String(body.selectionRemarks) : undefined
        doc.selectedAt = now
        doc.status = 'offer_released'
        break
      }
      case 'release_offer': {
        doc.offerCtc = Number(body.offerCtc ?? 0)
        if (!doc.offerCtc) throw new AppError(400, 'Offer CTC / salary is required')
        doc.offerJoiningDate = body.offerJoiningDate ? String(body.offerJoiningDate) : undefined
        doc.offerNotes = body.offerNotes ? String(body.offerNotes) : undefined
        doc.offerReleasedAt = now
        doc.offerReleasedBy = String(body.offerReleasedBy || name)

        const selected = doc.candidates.find((c) => c.id === doc.selectedCandidateId)
        const toEmail = String(body.offerEmailTo || selected?.email || '').trim()
        const schoolName = await offerLetterTemplateService.resolveSchoolName(doc.schoolId)
        const template = await offerLetterTemplateService.getTemplate(req)
        const rendered = renderOfferLetter(template.subject, template.body, {
          candidateName: selected?.name || doc.selectedCandidateName || '',
          designation: doc.designation,
          department: doc.department,
          ctc: String(doc.offerCtc),
          joiningDate: doc.offerJoiningDate || '',
          schoolName,
          requisitionNumber: doc.requisitionNumber,
          notes: doc.offerNotes || '',
        })
        const subject = String(body.offerLetterSubject || rendered.subject).trim()
        const letterBody = String(body.offerLetterBody || rendered.body).trim()
        if (!subject || !letterBody) throw new AppError(400, 'Offer letter subject and body are required')
        doc.offerLetterSubject = subject
        doc.offerLetterBody = letterBody
        doc.offerEmailTo = toEmail || undefined
        doc.offerResponse = undefined
        doc.offerDeclineReason = undefined
        doc.offerResponseNotes = undefined
        doc.offerRespondedAt = undefined
        const responseToken = randomBytes(24).toString('hex')
        doc.offerResponseToken = responseToken

        const sendEmail = body.sendEmail !== false
        if (sendEmail) {
          if (!toEmail || !isValidEmail(toEmail)) {
            throw new AppError(400, 'Candidate email is required to send the offer letter')
          }
          try {
            const html = `${letterBodyToHtml(letterBody)}${offerAcceptanceButtonsHtml(responseToken)}`
            const text = `${letterBody}

Candidate Acceptance
Accept: ${env.FRONTEND_URL.replace(/\/$/, '')}/offer-response?token=${responseToken}&decision=accept
Reject: ${env.FRONTEND_URL.replace(/\/$/, '')}/offer-response?token=${responseToken}&decision=reject`
            await sendTenantEmail({
              tenantId: String(doc.tenantId),
              to: toEmail,
              subject,
              html,
              text,
            })
            doc.offerEmailSent = true
            doc.offerEmailError = undefined
          } catch (err) {
            const message = err instanceof Error ? err.message : 'Email failed'
            logger.error('Offer letter email failed', { err, to: toEmail })
            doc.offerEmailSent = false
            doc.offerEmailError = message
          }
        } else {
          doc.offerEmailSent = false
        }

        doc.status = 'offer_accepted'
        break
      }
      case 'record_offer_response':
        applyCandidateOfferDecision(doc, {
          decision: String(body.offerResponse) === 'declined' ? 'declined' : 'accepted',
          reason: body.offerDeclineReason ? String(body.offerDeclineReason) : undefined,
          notes: body.offerResponseNotes ? String(body.offerResponseNotes) : undefined,
          now,
        })
        break
      case 'complete_onboarding': {
        const firstName = String(body.firstName || doc.selectedCandidateName?.split(' ')[0] || 'New')
        const lastName = String(body.lastName || doc.selectedCandidateName?.split(' ').slice(1).join(' ') || 'Staff')
        const email = String(body.email || doc.candidates.find((c) => c.id === doc.selectedCandidateId)?.email || `${firstName.toLowerCase()}@school.local`)
        const phone = String(body.phone || doc.candidates.find((c) => c.id === doc.selectedCandidateId)?.phone || '0000000000')
        const employeeId = String(body.employeeId || `EMP-${uuidv4().slice(0, 5).toUpperCase()}`)
        const joiningDate = String(body.onboardingDate || doc.offerJoiningDate || now.slice(0, 10))
        const createUserAccount = body.createUserAccount !== false
        const inductionTasks = Array.isArray(body.onboardingTasks)
          ? (body.onboardingTasks as Record<string, unknown>[]).map((t) => ({
              id: String(t.id || uuidv4()),
              title: String(t.title || 'Task'),
              assigneeRole: t.assigneeRole ? String(t.assigneeRole) : undefined,
              assigneeName: t.assigneeName ? String(t.assigneeName) : undefined,
              dueDate: t.dueDate ? String(t.dueDate) : joiningDate,
              completed: Boolean(t.completed),
              completedAt: t.completedAt ? String(t.completedAt) : undefined,
              completedBy: t.completedBy ? String(t.completedBy) : undefined,
            }))
          : defaultOnboardingTasks(joiningDate)

        const staff = withTimestamps({
          id: `stf-${uuidv4().slice(0, 8)}`,
          tenantId: doc.tenantId,
          schoolId: doc.schoolId,
          employeeId,
          firstName,
          lastName,
          email,
          phone,
          department: doc.department,
          designation: doc.designation,
          joiningDate,
          qualification: doc.qualificationRequired,
          status: 'active' as const,
          address: String(body.address || 'To be updated'),
          city: String(body.city || '—'),
          state: String(body.state || '—'),
          hrRequisitionId: doc.id,
          currentCtc: doc.offerCtc || undefined,
          staffCategory: doc.employmentType === 'teaching' ? 'academic' as const : 'non_academic' as const,
          lifecyclePhase: 'induction' as const,
          inductionDate: joiningDate,
          inductionTopics: body.onboardingChecklist ? String(body.onboardingChecklist) : 'School policies, role orientation, systems access',
          trainerName: String(body.trainerName || name),
          documents: {
            identityProof: { status: doc.documentsVerified ? 'verified' : 'pending' },
            resume: { status: 'received' },
            contract: { status: 'pending' },
          },
          inductionChecklist: inductionTasks.map((t) => ({
            id: t.id,
            title: t.title,
            done: t.completed,
          })),
        })
        await StaffModel.create(staff)

        if (createUserAccount && isValidEmail(email)) {
          const existingUser = await User.findOne({ email: email.toLowerCase() })
          if (!existingUser) {
            const roleSlug = doc.employmentType === 'teaching' ? 'teacher' : 'staff'
            const role = await Role.findOne({ slug: roleSlug }).lean()
            const tempPassword = `Welcome@${employeeId.slice(-4) || '1234'}`
            await User.create({
              id: `usr-${uuidv4().slice(0, 8)}`,
              email: email.toLowerCase(),
              passwordHash: await hashPassword(tempPassword),
              firstName,
              lastName,
              role: roleSlug,
              roleId: role?.id || `role-${roleSlug}`,
              tenantId: doc.tenantId,
              schoolId: doc.schoolId,
              permissions: role?.permissions || [],
              isActive: true,
              createdAt: now,
              updatedAt: now,
            })
            if (isValidEmail(email)) {
              const mail = await safeStageEmail({
                tenantId: String(doc.tenantId),
                to: email,
                subject: `Welcome to the team — ${doc.designation}`,
                html: `<p>Hello ${escapeHtml(firstName)},</p>
                  <p>Your onboarding is complete for <strong>${escapeHtml(doc.designation)}</strong>.</p>
                  <p>Login email: <strong>${escapeHtml(email)}</strong></p>
                  <p>Temporary password: <strong>${escapeHtml(tempPassword)}</strong></p>
                  <p>Please sign in and change your password.</p>`,
                text: `Welcome. Login: ${email} / Temp password: ${tempPassword}`,
              })
              emailSent = mail.sent
              emailError = mail.error
            }
          }
        }

        doc.staffId = staff.id
        doc.employeeId = employeeId
        doc.onboardingDate = joiningDate
        doc.onboardingChecklist = body.onboardingChecklist ? String(body.onboardingChecklist) : undefined
        doc.documentsVerified = Boolean(body.documentsVerified)
        doc.onboardingTasks = inductionTasks
        doc.status = 'hired'

        try {
          const hrUsers = await User.find({
            schoolId: doc.schoolId,
            role: { $in: ['hr', 'admin'] },
            isActive: true,
          }).select('id email role').lean()
          await notificationService.notifyUsers({
            tenantId: String(doc.tenantId),
            schoolId: String(doc.schoolId),
            settingKey: 'hrHiring',
            users: hrUsers,
            type: 'hr_hiring',
            title: 'Onboarding completed',
            message: `${firstName} ${lastName} was hired for ${doc.designation}.`,
            sourceType: 'hr_requisition',
            sourceId: `hired:${doc.id}`,
          })
        } catch {
          // non-blocking
        }
        break
      }
      case 'withdraw':
        doc.status = 'withdrawn'
        doc.notes = body.notes ? String(body.notes) : doc.notes
        break
      default:
        throw new AppError(400, 'Unknown stage action')
    }

    pushHistory(doc, {
      action,
      fromStatus,
      toStatus: doc.status,
      actorId: req.user?.sub,
      actorName: name,
      comment: body.notes || body.principalRemarks || body.selectionRemarks || body.offerNotes
        ? String(body.notes || body.principalRemarks || body.selectionRemarks || body.offerNotes)
        : undefined,
      at: now,
    })

    if (emailSent !== undefined) {
      // expose last email outcome on offer fields when relevant
      if (action === 'release_offer') {
        // already set above
      }
    }

    doc.updatedAt = now
    await doc.save()
    await invalidateCaches()
    const result = doc.toObject() as unknown as Record<string, unknown>
    if (emailSent !== undefined) result.emailSent = emailSent
    if (emailError) result.emailError = emailError
    if (doc.applyToken && action === 'post_job') {
      result.careersApplyUrl = `${env.FRONTEND_URL.replace(/\/$/, '')}/embed/careers?token=${doc.applyToken}`
      if (doc.postingChannel === 'website' || doc.postingChannel === 'both') {
        const school = await SchoolModel.findOne({ id: doc.schoolId }).select('embedPublicKey embedEnabled').lean()
        if (school?.embedPublicKey && school.embedEnabled) {
          result.careersBoardUrl = `${env.FRONTEND_URL.replace(/\/$/, '')}/embed/careers?key=${encodeURIComponent(school.embedPublicKey)}`
        }
      }
    }
    return result
  },

  async getPublicOffer(token: string) {
    const value = token.trim()
    if (!value) throw new AppError(400, 'Offer token is required')
    const doc = await HrRequisitionModel.findOne({ offerResponseToken: value }).lean()
    if (!doc) throw new AppError(404, 'This offer link is invalid or has expired')
    const schoolName = await offerLetterTemplateService.resolveSchoolName(doc.schoolId)
    return {
      candidateName: doc.selectedCandidateName || '',
      designation: doc.designation,
      department: doc.department,
      schoolName,
      joiningDate: doc.offerJoiningDate || '',
      ctc: doc.offerCtc != null ? String(doc.offerCtc) : '',
      status: doc.status,
      offerResponse: doc.offerResponse || null,
      declineReason: doc.offerDeclineReason || null,
      awaitingResponse: doc.status === 'offer_accepted' && !doc.offerResponse,
      declineReasons: [...OFFER_DECLINE_REASONS],
    }
  },

  async submitPublicOffer(token: string, body: Record<string, unknown>) {
    const value = token.trim()
    if (!value) throw new AppError(400, 'Offer token is required')
    const doc = await HrRequisitionModel.findOne({ offerResponseToken: value })
    if (!doc) throw new AppError(404, 'This offer link is invalid or has expired')
    const raw = String(body.decision || body.offerResponse || '').toLowerCase()
    if (!['accept', 'accepted', 'reject', 'declined'].includes(raw)) {
      throw new AppError(400, 'Choose Accept or Reject')
    }
    applyCandidateOfferDecision(doc, {
      decision: raw === 'reject' || raw === 'declined' ? 'declined' : 'accepted',
      reason: body.reason || body.offerDeclineReason ? String(body.reason || body.offerDeclineReason) : undefined,
      notes: body.notes || body.offerResponseNotes ? String(body.notes || body.offerResponseNotes) : undefined,
      now: new Date().toISOString(),
    })
    doc.updatedAt = new Date().toISOString()
    await doc.save()
    await invalidateCaches()
    return {
      offerResponse: doc.offerResponse,
      status: doc.status,
      declineReason: doc.offerDeclineReason || null,
    }
  },
}
