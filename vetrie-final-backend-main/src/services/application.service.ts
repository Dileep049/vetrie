import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { AdmissionModel } from '../models/Admission.js'
import {
  ApplicationFormConfigModel,
  DEFAULT_APPLICATION_FIELDS,
  DEFAULT_MERIT_CRITERIA,
  type IApplicationFormField,
  type IMeritCriteria,
} from '../models/ApplicationFormConfig.js'
import { SchoolModel } from '../models/School.js'
import { TenantModel } from '../models/Tenant.js'
import { withTimestamps } from '../models/base.js'
import { env } from '../config/env.js'
import { AppError } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { isValidEmail, sendTenantEmail } from './mail.service.js'
import { logger } from '../config/logger.js'

async function invalidateAdmissionCaches() {
  await Promise.all([
    cacheDelPattern('cache:*/admissions*'),
    cacheDelPattern('cache:*/school/*'),
  ])
}

function buildAppNumber(): string {
  const year = new Date().getFullYear()
  return `APP-${year}-${uuidv4().slice(0, 4).toUpperCase()}`
}

function resolveSchoolScope(req: AuthRequest): { tenantId: string; schoolId: string } {
  const tenantFilter = buildTenantFilter(req)
  const schoolId = String(tenantFilter.schoolId || req.query.schoolId || req.body?.schoolId || '')
  const tenantId = String(tenantFilter.tenantId || req.query.tenantId || req.body?.tenantId || '')
  if (!schoolId || !tenantId) throw new AppError(400, 'School scope required')
  return { tenantId, schoolId }
}

function normalizeMeritCriteria(raw?: Partial<IMeritCriteria> | null): IMeritCriteria {
  const academicWeight = Number(raw?.academicWeight ?? DEFAULT_MERIT_CRITERIA.academicWeight)
  const testWeight = Number(raw?.testWeight ?? DEFAULT_MERIT_CRITERIA.testWeight)
  const interviewWeight = Number(raw?.interviewWeight ?? DEFAULT_MERIT_CRITERIA.interviewWeight)
  const extracurricularWeight = Number(raw?.extracurricularWeight ?? DEFAULT_MERIT_CRITERIA.extracurricularWeight)
  const total = academicWeight + testWeight + interviewWeight + extracurricularWeight
  if (!Number.isFinite(total) || total <= 0) return { ...DEFAULT_MERIT_CRITERIA }
  return { academicWeight, testWeight, interviewWeight, extracurricularWeight }
}

/** Mirrors frontend getStageActions for post-enquiry stages used on Applications page */
function getAllowedStageActions(status: string): string[] {
  switch (status) {
    case 'application_issued':
      return ['send_application_link', 'submit_application']
    case 'application_submitted':
      return ['verify_data', 'reject']
    case 'verification':
      return ['schedule_test', 'reject']
    case 'test_scheduled':
      return ['record_test_scores']
    case 'test_completed':
      return ['schedule_interview']
    case 'interview_scheduled':
      return ['record_interview']
    case 'interview_completed':
      return ['prepare_merit']
    case 'evaluation':
      return ['send_offer', 'waitlist', 'reject']
    case 'offer_sent':
      return ['mark_fee_pending']
    case 'fee_pending':
      return ['confirm_fee']
    case 'waitlisted':
      return ['send_offer', 'reject', 'close']
    case 'registration':
      return ['confirm_registration_fee']
    default:
      return []
  }
}

async function safeSendEmail(options: Parameters<typeof sendTenantEmail>[0]): Promise<string | undefined> {
  try {
    await sendTenantEmail(options)
    return undefined
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Email failed'
    logger.error('Admission stage email failed', { err, to: options.to, subject: options.subject })
    return message
  }
}

async function notifyTestScheduled(admission: Record<string, unknown>): Promise<string | undefined> {
  const parentEmail = String(admission.parentEmail || '')
  if (!parentEmail || !isValidEmail(parentEmail)) return 'Parent email missing'
  const test = (admission.test ?? {}) as Record<string, unknown>
  const name = `${admission.applicantFirstName ?? ''} ${admission.applicantLastName ?? ''}`.trim()
  return safeSendEmail({
    tenantId: String(admission.tenantId),
    to: parentEmail,
    subject: `Admission test scheduled — ${name}`,
    html: `
      <p>Dear ${admission.parentName || 'Parent'},</p>
      <p>An admission test has been scheduled for <strong>${name}</strong>
        (Application ${admission.applicationNumber || '—'}).</p>
      <ul>
        <li>Date: ${test.testDate || 'TBC'}</li>
        <li>Time: ${test.testTime || 'TBC'}</li>
        <li>Mode: ${test.testMode || 'TBC'}</li>
        <li>Center: ${test.testCenter || 'TBC'}</li>
        <li>Hall ticket: ${test.hallTicketNumber || '—'}</li>
      </ul>
      <p>Please ensure the applicant arrives on time with the required documents.</p>
    `,
    text: `Admission test scheduled for ${name} on ${test.testDate || 'TBC'} (${test.testMode || 'TBC'}).`,
  })
}

async function notifyInterviewScheduled(admission: Record<string, unknown>): Promise<string | undefined> {
  const interview = (admission.interview ?? {}) as Record<string, unknown>
  const name = `${admission.applicantFirstName ?? ''} ${admission.applicantLastName ?? ''}`.trim()
  const errors: string[] = []

  const parentEmail = String(admission.parentEmail || '')
  if (parentEmail && isValidEmail(parentEmail)) {
    const err = await safeSendEmail({
      tenantId: String(admission.tenantId),
      to: parentEmail,
      subject: `Interview scheduled — ${name}`,
      html: `
        <p>Dear ${admission.parentName || 'Parent'},</p>
        <p>An interview / parent interaction has been scheduled for <strong>${name}</strong>
          (Application ${admission.applicationNumber || '—'}).</p>
        <ul>
          <li>Date: ${interview.interviewDate || admission.interviewDate || 'TBC'}</li>
          <li>Time: ${interview.interviewTime || 'TBC'}</li>
          <li>Mode: ${interview.interviewMode || 'TBC'}</li>
          <li>Panel: ${interview.interviewPanel || 'TBC'}</li>
          <li>Venue / link: ${interview.venueOrLink || 'TBC'}</li>
        </ul>
      `,
      text: `Interview scheduled for ${name} on ${interview.interviewDate || 'TBC'}.`,
    })
    if (err) errors.push(err)
  } else {
    errors.push('Parent email missing')
  }

  const staffRecipients = new Set<string>()
  const interviewerEmail = String(interview.interviewerEmail || '')
  if (interviewerEmail && isValidEmail(interviewerEmail)) staffRecipients.add(interviewerEmail)

  const school = await SchoolModel.findOne({
    id: String(admission.schoolId),
    tenantId: String(admission.tenantId),
  }).lean()
  if (school?.email && isValidEmail(school.email)) staffRecipients.add(school.email)

  const tenant = await TenantModel.findOne({ id: String(admission.tenantId) }).lean()
  if (tenant?.contactEmail && isValidEmail(tenant.contactEmail)) staffRecipients.add(tenant.contactEmail)

  for (const to of staffRecipients) {
    if (to === parentEmail) continue
    const err = await safeSendEmail({
      tenantId: String(admission.tenantId),
      to,
      subject: `Interview assigned — ${name}`,
      html: `
        <p>An interview has been scheduled for applicant <strong>${name}</strong>
          (Application ${admission.applicationNumber || '—'}).</p>
        <ul>
          <li>Date: ${interview.interviewDate || admission.interviewDate || 'TBC'}</li>
          <li>Time: ${interview.interviewTime || 'TBC'}</li>
          <li>Mode: ${interview.interviewMode || 'TBC'}</li>
          <li>Panel: ${interview.interviewPanel || 'TBC'}</li>
          <li>Venue / link: ${interview.venueOrLink || 'TBC'}</li>
        </ul>
        <p>Please capture meeting notes in the applicant profile after the session.</p>
      `,
      text: `Interview for ${name} on ${interview.interviewDate || 'TBC'} — panel: ${interview.interviewPanel || 'TBC'}.`,
    })
    if (err) errors.push(err)
  }

  return errors.length ? errors.join('; ') : undefined
}

async function sendOfferLetterEmail(admission: Record<string, unknown>): Promise<string | undefined> {
  const parentEmail = String(admission.parentEmail || '')
  if (!parentEmail || !isValidEmail(parentEmail)) return 'Parent email missing'
  const name = `${admission.applicantFirstName ?? ''} ${admission.applicantLastName ?? ''}`.trim()
  return safeSendEmail({
    tenantId: String(admission.tenantId),
    to: parentEmail,
    subject: `Admission offer — ${name}`,
    html: `
      <p>Dear ${admission.parentName || 'Parent'},</p>
      <p>We are pleased to offer admission to <strong>${name}</strong>
        for class <strong>${admission.applyingForClass || '—'}</strong>
        (Application ${admission.applicationNumber || '—'}).</p>
      <p>Approved by: <strong>${admission.offerApprovedBy || 'Principal / Head of Section'}</strong></p>
      ${admission.offerLetterNotes ? `<p>${String(admission.offerLetterNotes)}</p>` : ''}
      <p>Please complete the first fee installment and share payment details with Accounts / CRE to confirm enrollment.</p>
    `,
    text: `Admission offer for ${name} (class ${admission.applyingForClass || '—'}). Approved by ${admission.offerApprovedBy || 'Principal'}.`,
  })
}

async function recalculateMeritRanks(tenantId: string, schoolId: string) {
  const rankStatuses = ['evaluation', 'offer_sent', 'fee_pending', 'waitlisted']
  const cohort = await AdmissionModel.find({
    tenantId,
    schoolId,
    status: { $in: rankStatuses },
    'evaluation.totalMeritScore': { $exists: true },
  }).sort({ 'evaluation.totalMeritScore': -1 })

  let rank = 1
  for (const doc of cohort) {
    const evaluation = {
      ...((doc.evaluation as Record<string, unknown> | undefined) ?? {}),
      meritRank: rank,
    }
    doc.evaluation = evaluation
    doc.markModified('evaluation')
    doc.updatedAt = new Date().toISOString()
    await doc.save()
    rank += 1
  }
}

export const applicationService = {
  async getFormConfig(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const schoolId = tenantFilter.schoolId || String(req.query.schoolId || '')
    const tenantId = tenantFilter.tenantId || String(req.query.tenantId || '')
    if (!schoolId || !tenantId) throw new AppError(400, 'School scope required')

    let config = await ApplicationFormConfigModel.findOne({ tenantId, schoolId }).lean()
    if (!config) {
      const doc = withTimestamps({
        id: `afc-${uuidv4().slice(0, 8)}`,
        tenantId,
        schoolId,
        fields: DEFAULT_APPLICATION_FIELDS,
        meritCriteria: { ...DEFAULT_MERIT_CRITERIA },
      })
      await ApplicationFormConfigModel.create(doc)
      return doc
    }
    return {
      ...config,
      meritCriteria: normalizeMeritCriteria(config.meritCriteria as IMeritCriteria | undefined),
    }
  },

  async updateFormConfig(req: AuthRequest, fields: IApplicationFormField[]) {
    const tenantFilter = buildTenantFilter(req)
    const schoolId = tenantFilter.schoolId || String(req.query.schoolId || req.body?.schoolId || '')
    const tenantId = tenantFilter.tenantId || String(req.query.tenantId || req.body?.tenantId || '')
    if (!schoolId || !tenantId) throw new AppError(400, 'School scope required')
    if (!Array.isArray(fields)) throw new AppError(400, 'fields array required')

    let config = await ApplicationFormConfigModel.findOne({ tenantId, schoolId })
    if (!config) {
      config = new ApplicationFormConfigModel(withTimestamps({
        id: `afc-${uuidv4().slice(0, 8)}`,
        tenantId,
        schoolId,
        fields,
        meritCriteria: { ...DEFAULT_MERIT_CRITERIA },
      }))
    } else {
      config.fields = fields
      config.updatedAt = new Date().toISOString()
    }
    await config.save()
    return {
      ...config.toObject(),
      meritCriteria: normalizeMeritCriteria(config.meritCriteria as IMeritCriteria | undefined),
    }
  },

  async getMeritConfig(req: AuthRequest) {
    const { tenantId, schoolId } = resolveSchoolScope(req)
    let config = await ApplicationFormConfigModel.findOne({ tenantId, schoolId }).lean()
    if (!config) {
      const doc = withTimestamps({
        id: `afc-${uuidv4().slice(0, 8)}`,
        tenantId,
        schoolId,
        fields: DEFAULT_APPLICATION_FIELDS,
        meritCriteria: { ...DEFAULT_MERIT_CRITERIA },
      })
      await ApplicationFormConfigModel.create(doc)
      return { ...DEFAULT_MERIT_CRITERIA }
    }
    return normalizeMeritCriteria(config.meritCriteria as IMeritCriteria | undefined)
  },

  async updateMeritConfig(req: AuthRequest, body: Record<string, unknown>) {
    const { tenantId, schoolId } = resolveSchoolScope(req)
    const next = normalizeMeritCriteria({
      academicWeight: Number(body.academicWeight),
      testWeight: Number(body.testWeight),
      interviewWeight: Number(body.interviewWeight),
      extracurricularWeight: Number(body.extracurricularWeight),
    })
    const total = next.academicWeight + next.testWeight + next.interviewWeight + next.extracurricularWeight
    if (Math.abs(total - 100) > 0.01) {
      throw new AppError(400, 'Merit weights must add up to 100')
    }

    let config = await ApplicationFormConfigModel.findOne({ tenantId, schoolId })
    if (!config) {
      config = new ApplicationFormConfigModel(withTimestamps({
        id: `afc-${uuidv4().slice(0, 8)}`,
        tenantId,
        schoolId,
        fields: DEFAULT_APPLICATION_FIELDS,
        meritCriteria: next,
      }))
    } else {
      config.meritCriteria = next
      config.markModified('meritCriteria')
      config.updatedAt = new Date().toISOString()
    }
    await config.save()
    return next
  },

  async applyStageAction(req: AuthRequest, admissionId: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter })
    if (!admission) throw new AppError(404, 'Admission not found')

    const action = String(body.action || '')
    if (!action) throw new AppError(400, 'action is required')

    const allowed = getAllowedStageActions(String(admission.status))
    if (!allowed.includes(action)) {
      throw new AppError(400, `Action "${action}" is not allowed for status "${admission.status}"`)
    }

    const patch = (body.patch ?? {}) as Record<string, unknown>
    const reserved = new Set(['id', '_id', 'tenantId', 'schoolId', 'createdAt'])
    for (const [key, value] of Object.entries(patch)) {
      if (reserved.has(key)) continue
      ;(admission as unknown as Record<string, unknown>)[key] = value
      if (key === 'test' || key === 'interview' || key === 'evaluation' || key === 'academicHistory' || key === 'documentsReceived') {
        admission.markModified(key)
      }
    }

    // Ensure prepare_merit uses configured weights when client omitted them
    if (action === 'prepare_merit') {
      const { tenantId, schoolId } = {
        tenantId: String(admission.tenantId),
        schoolId: String(admission.schoolId),
      }
      const config = await ApplicationFormConfigModel.findOne({ tenantId, schoolId }).lean()
      const weights = normalizeMeritCriteria(config?.meritCriteria as IMeritCriteria | undefined)
      const prevEval = (admission.evaluation as Record<string, unknown> | undefined) ?? {}
      const academic = Number(prevEval.academicScore ?? 0)
      const testPct = Number(
        prevEval.testScore ?? (admission.test as { percentage?: number } | undefined)?.percentage ?? 0,
      )
      const interviewPct = Number(
        prevEval.interviewScore ?? (admission.interview as { finalScore?: number } | undefined)?.finalScore ?? 0,
      )
      const extra = Number(prevEval.extracurricularScore ?? 0)
      const totalMeritScore =
        (academic * weights.academicWeight
          + testPct * weights.testWeight
          + interviewPct * weights.interviewWeight
          + extra * weights.extracurricularWeight)
        / 100
      const evaluation: Record<string, unknown> = {
        ...prevEval,
        academicWeight: weights.academicWeight,
        testWeight: weights.testWeight,
        interviewWeight: weights.interviewWeight,
        extracurricularWeight: weights.extracurricularWeight,
        academicScore: academic,
        testScore: testPct,
        interviewScore: interviewPct,
        extracurricularScore: extra,
        totalMeritScore: Math.round(totalMeritScore * 10) / 10,
      }
      admission.evaluation = evaluation
      admission.status = 'evaluation'
      admission.markModified('evaluation')
    }

    if (action === 'send_offer' && !String(admission.offerApprovedBy || '').trim()) {
      throw new AppError(400, 'Approver (Principal / Head of Section) is required')
    }

    admission.updatedAt = new Date().toISOString()
    await admission.save()

    let emailError: string | undefined
    let emailSent = false
    const admissionData = admission.toObject() as unknown as Record<string, unknown>

    if (action === 'schedule_test') {
      emailError = await notifyTestScheduled(admissionData)
      emailSent = !emailError
    } else if (action === 'schedule_interview') {
      emailError = await notifyInterviewScheduled(admissionData)
      emailSent = !emailError
    } else if (action === 'send_offer') {
      const via = String(admission.offerSentVia || patch.offerSentVia || 'email')
      if (via === 'email') {
        emailError = await sendOfferLetterEmail(admissionData)
        emailSent = !emailError
      }
    } else if (action === 'prepare_merit') {
      await recalculateMeritRanks(String(admission.tenantId), String(admission.schoolId))
      const refreshed = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter }).lean()
      await invalidateAdmissionCaches()
      return {
        admission: refreshed,
        emailSent: false,
        emailError: undefined,
      }
    }

    await invalidateAdmissionCaches()
    return {
      admission: admission.toObject(),
      emailSent,
      emailError,
    }
  },

  async listApplications(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const statuses = [
      'application_issued',
      'application_submitted',
      'verification',
      'registration',
      'test_scheduled',
      'test_completed',
      'interview_scheduled',
      'interview_completed',
      'evaluation',
      'offer_sent',
      'fee_pending',
      'waitlisted',
      'enrolled',
    ]
    const items = await AdmissionModel.find({
      ...tenantFilter,
      status: { $in: statuses },
    })
      .sort({ updatedAt: -1 })
      .lean()
    return items
  },

  async recordRegistrationFee(req: AuthRequest, admissionId: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter })
    if (!admission) throw new AppError(404, 'Admission not found')

    admission.registrationFeeAmount = Number(body.amount ?? body.registrationFeeAmount ?? 0)
    admission.registrationFeeDate = String(body.paymentDate ?? body.registrationFeeDate ?? new Date().toISOString())
    admission.registrationFeeMode = String(body.paymentType ?? body.registrationFeeMode ?? 'cash')
    admission.registrationFeeReference = body.reference ? String(body.reference) : undefined
    admission.registrationFeeConfirmed = false
    admission.status = 'registration'
    admission.updatedAt = new Date().toISOString()
    await admission.save()
    await invalidateAdmissionCaches()
    return admission.toObject()
  },

  async confirmRegistrationFee(req: AuthRequest, admissionId: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter })
    if (!admission) throw new AppError(404, 'Admission not found')

    const amount = Number(body.amount ?? body.registrationFeeAmount ?? admission.registrationFeeAmount ?? 0)
    if (!amount || amount <= 0) throw new AppError(400, 'Registration fee amount is required')

    admission.registrationFeeAmount = amount
    admission.registrationFeeDate = String(body.paymentDate ?? body.registrationFeeDate ?? new Date().toISOString())
    admission.registrationFeeMode = String(body.paymentType ?? body.registrationFeeMode ?? 'cash')
    admission.registrationFeeReference = body.reference ? String(body.reference) : admission.registrationFeeReference
    admission.registrationFeeConfirmed = true
    admission.registrationFeeConfirmedBy =
      req.user?.email || `${req.user?.sub ?? 'accounts'}`
    admission.status = 'application_issued'
    if (!admission.applicationNumber) admission.applicationNumber = buildAppNumber()
    admission.applicationIssuedAt = new Date().toISOString()
    admission.applicationIssuedVia = String(body.issueVia ?? 'email')
    if (!admission.applicationToken) admission.applicationToken = `apptok_${uuidv4().replace(/-/g, '')}`
    admission.updatedAt = new Date().toISOString()
    await admission.save()

    const link = `${env.FRONTEND_URL.replace(/\/$/, '')}/embed/application?token=${admission.applicationToken}`
    let emailSent = false
    let emailError: string | undefined

    if (body.sendEmail !== false && admission.parentEmail) {
      try {
        await sendTenantEmail({
          tenantId: String(admission.tenantId),
          to: admission.parentEmail,
          subject: `Application form — ${admission.applicantFirstName} ${admission.applicantLastName}`,
          html: `
            <p>Dear ${admission.parentName || 'Parent'},</p>
            <p>We have confirmed receipt of the registration fee
              (${admission.registrationFeeMode}, amount ${admission.registrationFeeAmount}).</p>
            <p>Please complete the application form using this link:</p>
            <p><a href="${link}">${link}</a></p>
            <p>Application number: <strong>${admission.applicationNumber}</strong></p>
          `,
          text: `Complete the application form: ${link}`,
        })
        admission.applicationLinkSentAt = new Date().toISOString()
        admission.applicationLinkShared = true
        await admission.save()
        emailSent = true
      } catch (err) {
        emailError = err instanceof Error ? err.message : 'Email failed'
        // Keep fee confirmation successful; caller surfaces emailError in the UI
      }
    }

    await invalidateAdmissionCaches()
    return {
      admission: admission.toObject(),
      applicationLink: link,
      emailSent,
      emailError,
    }
  },

  async resendApplicationLink(req: AuthRequest, admissionId: string) {
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter })
    if (!admission) throw new AppError(404, 'Admission not found')

    if (!admission.parentEmail) {
      throw new AppError(400, 'Parent email is missing on this record')
    }

    // Applications list often has fee recorded but not confirmed — confirm + issue when sending.
    if (!admission.registrationFeeConfirmed) {
      const amount = Number(admission.registrationFeeAmount ?? 0)
      if (!amount || amount <= 0) {
        throw new AppError(400, 'Record a registration fee amount before sending the application link')
      }
      admission.registrationFeeConfirmed = true
      admission.registrationFeeConfirmedBy =
        req.user?.email || `${req.user?.sub ?? 'accounts'}`
      admission.registrationFeeDate = admission.registrationFeeDate || new Date().toISOString()
    }

    if (!admission.applicationToken) {
      admission.applicationToken = `apptok_${uuidv4().replace(/-/g, '')}`
    }
    if (!admission.applicationNumber) admission.applicationNumber = buildAppNumber()
    if (admission.status === 'registration' || !admission.status) {
      admission.status = 'application_issued'
    }
    admission.applicationIssuedAt = admission.applicationIssuedAt || new Date().toISOString()
    admission.applicationIssuedVia = admission.applicationIssuedVia || 'email'
    await admission.save()

    const link = `${env.FRONTEND_URL.replace(/\/$/, '')}/embed/application?token=${admission.applicationToken}`

    await sendTenantEmail({
      tenantId: String(admission.tenantId),
      to: admission.parentEmail,
      subject: `Application form — ${admission.applicantFirstName} ${admission.applicantLastName}`,
      html: `
        <p>Dear ${admission.parentName || 'Parent'},</p>
        <p>Please complete the application form:</p>
        <p><a href="${link}">${link}</a></p>
        <p>Application number: <strong>${admission.applicationNumber}</strong></p>
      `,
      text: `Complete the application form: ${link}`,
    })
    admission.applicationLinkSentAt = new Date().toISOString()
    admission.applicationLinkShared = true
    admission.updatedAt = new Date().toISOString()
    await admission.save()
    await invalidateAdmissionCaches()
    return { admission: admission.toObject(), applicationLink: link, emailSent: true }
  },

  async getPublicApplication(token: string) {
    const admission = await AdmissionModel.findOne({ applicationToken: token }).lean()
    if (!admission) throw new AppError(404, 'Invalid or expired application link', 'INVALID_TOKEN')
    if (!admission.registrationFeeConfirmed) {
      throw new AppError(403, 'Registration fee not confirmed yet', 'FEE_NOT_CONFIRMED')
    }

    let config = await ApplicationFormConfigModel.findOne({
      tenantId: admission.tenantId,
      schoolId: admission.schoolId,
    }).lean()

    const fields = (config?.fields ?? DEFAULT_APPLICATION_FIELDS)
      .filter((f) => f.enabled)
      .sort((a, b) => a.order - b.order)

    return {
      applicationNumber: admission.applicationNumber,
      schoolId: admission.schoolId,
      status: admission.status,
      submitted: admission.status === 'application_submitted' || Boolean(admission.applicationSubmittedAt),
      fields,
      prefill: {
        applicantFirstName: admission.applicantFirstName,
        applicantLastName: admission.applicantLastName,
        dateOfBirth: admission.dateOfBirth,
        gender: admission.gender,
        applyingForClass: admission.applyingForClass,
        parentName: admission.parentName,
        parentPhone: admission.parentPhone,
        parentEmail: admission.parentEmail,
        bloodGroup: admission.bloodGroup,
        nationality: admission.nationality,
        aadhaarNumber: admission.aadhaarNumber,
        motherTongue: admission.motherTongue,
        currentAddress: admission.currentAddress,
        permanentAddress: admission.permanentAddress,
        notes: admission.notes,
        ...(admission.applicationFormData ?? {}),
      },
    }
  },

  async submitPublicApplication(token: string, body: Record<string, unknown>) {
    const admission = await AdmissionModel.findOne({ applicationToken: token })
    if (!admission) throw new AppError(404, 'Invalid or expired application link', 'INVALID_TOKEN')
    if (!admission.registrationFeeConfirmed) {
      throw new AppError(403, 'Registration fee not confirmed yet', 'FEE_NOT_CONFIRMED')
    }

    let config = await ApplicationFormConfigModel.findOne({
      tenantId: admission.tenantId,
      schoolId: admission.schoolId,
    }).lean()
    const fields = (config?.fields ?? DEFAULT_APPLICATION_FIELDS).filter((f) => f.enabled)

    for (const field of fields) {
      if (field.required) {
        const val = body[field.key]
        if (val === undefined || val === null || String(val).trim() === '') {
          throw new AppError(400, `${field.label} is required`)
        }
      }
    }

    const assignable = [
      'applicantFirstName', 'applicantLastName', 'dateOfBirth', 'gender', 'applyingForClass',
      'bloodGroup', 'nationality', 'aadhaarNumber', 'motherTongue', 'currentAddress', 'permanentAddress',
      'parentName', 'parentPhone', 'parentEmail', 'notes',
    ] as const

    for (const key of assignable) {
      if (body[key] !== undefined) {
        ;(admission as unknown as Record<string, unknown>)[key] = body[key]
      }
    }

    if (body.previousInstitution !== undefined) {
      admission.academicHistory = {
        ...(admission.academicHistory as Record<string, unknown> | undefined),
        previousInstitution: body.previousInstitution,
      }
    }

    admission.applicationFormData = body
    admission.applicationSubmittedAt = new Date().toISOString()
    admission.applicationAcknowledged = true
    admission.status = 'application_submitted'
    admission.updatedAt = new Date().toISOString()
    await admission.save()
    await invalidateAdmissionCaches()

    return {
      applicationNumber: admission.applicationNumber,
      status: admission.status,
    }
  },
}
