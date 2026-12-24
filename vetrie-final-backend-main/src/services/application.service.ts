import { createHash } from 'crypto'
import { existsSync } from 'fs'
import path from 'path'
import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import {
  AdmissionModel,
  type IAdmissionDocument,
  type IAdmissionTimelineEntry,
} from '../models/Admission.js'
import {
  ApplicationFormConfigModel,
  DEFAULT_APPLICATION_FIELDS,
  DEFAULT_MERIT_CRITERIA,
  DEFAULT_REQUIRED_DOCUMENTS,
  DEFAULT_WORKFLOW_CONFIG,
  type IAdmissionWorkflowConfig,
  type IApplicationFormConfig,
  type IApplicationFormField,
  type IMeritCriteria,
  type IRequiredDocumentConfig,
} from '../models/ApplicationFormConfig.js'
import { AuditLogModel } from '../models/AuditLog.js'
import { BRAND_NAME } from '../constants/brand.js'
import { CalendarModel } from '../models/CalendarEvent.js'
import { NotificationModel, type NotificationEventType } from '../models/Notification.js'
import { ParentModel } from '../models/Parent.js'
import { SchoolModel } from '../models/School.js'
import { StaffModel } from '../models/Staff.js'
import { TenantModel } from '../models/Tenant.js'
import { TransactionModel } from '../models/Transaction.js'
import { User } from '../models/User.js'
import { withTimestamps } from '../models/base.js'
import { env } from '../config/env.js'
import { logger } from '../config/logger.js'
import { cacheDelPattern } from '../config/redis.js'
import { assertAccountsTeam, assertNoUnauthorizedFinancialFields, APPLICATION_FINANCIAL_FIELDS } from '../utils/accountsAuth.js'
import {
  evaluateTestSchedulingPrerequisites,
  getAllowedStageActions,
  isGradeTestExempt,
  normalizeAdmissionStatus,
} from '../utils/admissionStatus.js'
import { runWithOptionalTransaction } from '../utils/dbTransaction.js'
import { AppError, paginate, parseListQuery, sortItems } from '../utils/response.js'
import { filterAdmissionsByQuery } from './admission.service.js'
import { isValidEmail, sendTenantEmail } from './mail.service.js'
import { UPLOADS_ROOT, uploadService } from './upload.service.js'

const PREVIEW_EDITABLE_FIELDS = [
  'applicantFirstName',
  'applicantLastName',
  'dateOfBirth',
  'gender',
  'applyingForClass',
  'preferredAcademicYear',
  'bloodGroup',
  'nationality',
  'religion',
  'aadhaarNumber',
  'motherTongue',
  'identificationMarks',
  'currentAddress',
  'permanentAddress',
  'address',
  'currentCity',
  'state',
  'country',
  'pincode',
  'parentName',
  'parentPhone',
  'parentEmail',
  'hostelRequired',
  'transportRequired',
] as const

const CONFIDENTIAL_APPLICATION_FIELDS = new Set([
  'notes',
  'remarks',
  'creAssigned',
  'crmReviewer',
  'counsellorAssigned',
  'contactLog',
  'lastContactedAt',
  'lastContactMethod',
  'lastContactResponse',
  'counselling',
  'evaluation',
  'registrationFeeRemarks',
  'registrationFeeReference',
  'registrationFeeConfirmedBy',
  'registrationFeeRecordedBy',
])

const PUBLIC_WRITABLE_FIELDS = [
  'applicantFirstName',
  'applicantLastName',
  'dateOfBirth',
  'gender',
  'applyingForClass',
  'preferredAcademicYear',
  'bloodGroup',
  'nationality',
  'religion',
  'aadhaarNumber',
  'motherTongue',
  'identificationMarks',
  'currentAddress',
  'permanentAddress',
  'address',
  'currentCity',
  'state',
  'country',
  'pincode',
  'parentName',
  'parentPhone',
  'parentEmail',
  'hostelRequired',
  'transportRequired',
] as const

const STATUS_ACTIONS_REQUIRING_ACCOUNTS = new Set([
  'record_registration_fee',
  'confirm_registration_fee',
  'confirm_fee',
  'confirm_fee_paid',
])

async function invalidateAdmissionCaches() {
  await Promise.all([
    cacheDelPattern('cache:*/admissions*'),
    cacheDelPattern('cache:*/school/*'),
    cacheDelPattern('cache:*/finance*'),
    cacheDelPattern('cache:*/calendar*'),
  ])
}

function buildAppNumber(): string {
  const year = new Date().getFullYear()
  return `APP-${year}-${uuidv4().slice(0, 4).toUpperCase()}`
}

function actorLabel(req: AuthRequest): string {
  return req.user?.email || req.user?.sub || 'System'
}

function appendTimeline(
  admission: { admissionTimeline?: IAdmissionTimelineEntry[]; markModified?: (path: string) => void },
  entry: Omit<IAdmissionTimelineEntry, 'id' | 'performedAt'>,
) {
  const list = Array.isArray(admission.admissionTimeline) ? [...admission.admissionTimeline] : []
  list.push({
    id: `tl-${uuidv4().slice(0, 8)}`,
    performedAt: new Date().toISOString(),
    ...entry,
  })
  admission.admissionTimeline = list
  admission.markModified?.('admissionTimeline')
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

function normalizeWorkflowConfig(raw?: Partial<IAdmissionWorkflowConfig> | null): IAdmissionWorkflowConfig {
  return {
    registrationFeeRequired: raw?.registrationFeeRequired ?? DEFAULT_WORKFLOW_CONFIG.registrationFeeRequired,
    mandatoryDocumentsRequired: raw?.mandatoryDocumentsRequired ?? DEFAULT_WORKFLOW_CONFIG.mandatoryDocumentsRequired,
    admissionTestRequired: raw?.admissionTestRequired ?? DEFAULT_WORKFLOW_CONFIG.admissionTestRequired,
    gradesWithoutTest: Array.isArray(raw?.gradesWithoutTest)
      ? raw!.gradesWithoutTest.map((g) => String(g).trim()).filter(Boolean)
      : [...DEFAULT_WORKFLOW_CONFIG.gradesWithoutTest],
    interviewRequired: raw?.interviewRequired ?? DEFAULT_WORKFLOW_CONFIG.interviewRequired,
    applicationLinkExpiryDays:
      Number.isFinite(Number(raw?.applicationLinkExpiryDays)) && Number(raw?.applicationLinkExpiryDays) > 0
        ? Number(raw?.applicationLinkExpiryDays)
        : DEFAULT_WORKFLOW_CONFIG.applicationLinkExpiryDays,
  }
}

function normalizeRequiredDocuments(raw?: IRequiredDocumentConfig[] | null): IRequiredDocumentConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_REQUIRED_DOCUMENTS.map((d) => ({ ...d }))
  }
  return raw
    .map((doc, idx) => ({
      key: String(doc.key || `doc_${idx + 1}`).trim(),
      label: String(doc.label || 'Document').trim(),
      description: doc.description ? String(doc.description) : undefined,
      required: doc.required !== false,
      mandatoryForTest: doc.mandatoryForTest !== false,
      mandatoryForEnrollment: doc.mandatoryForEnrollment !== false,
      acceptedFormats: Array.isArray(doc.acceptedFormats) && doc.acceptedFormats.length
        ? doc.acceptedFormats.map(String)
        : ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
      maxSizeMb: Number.isFinite(Number(doc.maxSizeMb)) && Number(doc.maxSizeMb) > 0
        ? Math.min(5, Number(doc.maxSizeMb))
        : 5,
      applicableGrades: Array.isArray(doc.applicableGrades)
        ? doc.applicableGrades.map(String).filter(Boolean)
        : undefined,
      enabled: doc.enabled !== false,
      order: Number.isFinite(Number(doc.order)) ? Number(doc.order) : idx + 1,
    }))
    .sort((a, b) => a.order - b.order)
}

async function getEffectiveFormConfig(tenantId: string, schoolId: string) {
  let config = await ApplicationFormConfigModel.findOne({ tenantId, schoolId }).lean<IApplicationFormConfig | null>()
  if (!config) {
    const doc = withTimestamps({
      id: `afc-${uuidv4().slice(0, 8)}`,
      tenantId,
      schoolId,
      fields: DEFAULT_APPLICATION_FIELDS,
      meritCriteria: { ...DEFAULT_MERIT_CRITERIA },
      requiredDocuments: DEFAULT_REQUIRED_DOCUMENTS.map((d) => ({ ...d })),
      workflowConfig: { ...DEFAULT_WORKFLOW_CONFIG },
    })
    const created = await ApplicationFormConfigModel.create(doc)
    config = created.toObject() as unknown as IApplicationFormConfig
  }
  return {
    ...config,
    fields: Array.isArray(config.fields) && config.fields.length ? config.fields : DEFAULT_APPLICATION_FIELDS,
    meritCriteria: normalizeMeritCriteria(config.meritCriteria as IMeritCriteria | undefined),
    requiredDocuments: normalizeRequiredDocuments(config.requiredDocuments as IRequiredDocumentConfig[] | undefined),
    workflowConfig: normalizeWorkflowConfig(config.workflowConfig as Partial<IAdmissionWorkflowConfig> | undefined),
  }
}

function getApplicableDocumentsForGrade(
  configDocs: IRequiredDocumentConfig[],
  applyingForClass?: string,
): IRequiredDocumentConfig[] {
  const grade = String(applyingForClass || '').trim().toLowerCase()
  return configDocs.filter((doc) => {
    if (doc.enabled === false) return false
    if (!doc.applicableGrades || doc.applicableGrades.length === 0 || !grade) return true
    return doc.applicableGrades.some((g) => g.trim().toLowerCase() === grade)
  })
}

function buildMergedDocuments(
  configDocs: IRequiredDocumentConfig[],
  existingDocs: IAdmissionDocument[] | undefined,
  legacyDocsReceived: Record<string, unknown> | undefined,
  applyingForClass?: string,
): IAdmissionDocument[] {
  const applicable = getApplicableDocumentsForGrade(configDocs, applyingForClass)
  const existingMap = new Map<string, IAdmissionDocument>()
  for (const doc of existingDocs || []) {
    if (doc?.key) existingMap.set(doc.key, doc)
  }

  const legacy = legacyDocsReceived || {}
  const result: IAdmissionDocument[] = []

  for (const cfg of applicable) {
    const existing = existingMap.get(cfg.key)
    const legacyVal = legacy[cfg.key]
    const legacyUrl = typeof legacyVal === 'string' && legacyVal.trim() ? legacyVal.trim() : undefined

    if (existing) {
      result.push({
        key: cfg.key,
        label: cfg.label,
        required: cfg.required,
        fileName: existing.fileName,
        fileUrl: existing.fileUrl || legacyUrl,
        mimeType: existing.mimeType,
        sizeBytes: existing.sizeBytes,
        uploadedAt: existing.uploadedAt,
        uploadedByRole: existing.uploadedByRole,
        receiptStatus: existing.fileUrl || legacyUrl ? 'received' : (existing.receiptStatus || 'not_uploaded'),
        verificationStatus:
          existing.verificationStatus ||
          (existing.fileUrl || legacyUrl ? 'received' : 'not_uploaded'),
        rejectionReason: existing.rejectionReason,
        correctionInstructions: existing.correctionInstructions,
        verifiedBy: existing.verifiedBy,
        verifiedAt: existing.verifiedAt,
        remarks: existing.remarks,
        versions: Array.isArray(existing.versions) ? existing.versions : [],
      })
    } else {
      result.push({
        key: cfg.key,
        label: cfg.label,
        required: cfg.required,
        fileUrl: legacyUrl,
        receiptStatus: legacyUrl ? 'received' : 'not_uploaded',
        verificationStatus: legacyUrl ? 'received' : 'not_uploaded',
        versions: [],
      })
    }
  }

  return result
}

function summarizeDocumentCounts(documents: IAdmissionDocument[]) {
  const requiredDocs = documents.filter((d) => d.required)
  const receivedDocs = documents.filter((d) => Boolean(d.fileUrl) || d.receiptStatus === 'received')
  const verifiedDocs = documents.filter((d) => d.verificationStatus === 'verified')
  const rejectedDocs = documents.filter(
    (d) => d.verificationStatus === 'rejected' || d.verificationStatus === 'reupload_requested',
  )
  const pendingVerificationDocs = documents.filter(
    (d) =>
      Boolean(d.fileUrl) &&
      ['received', 'pending_verification', 'resubmitted'].includes(d.verificationStatus),
  )
  const missingMandatoryDocs = requiredDocs.filter(
    (d) => !d.fileUrl && d.receiptStatus !== 'received',
  )
  const allMandatoryVerified =
    requiredDocs.length > 0 && requiredDocs.every((d) => d.verificationStatus === 'verified')

  return {
    totalCount: documents.length,
    requiredCount: requiredDocs.length,
    receivedCount: receivedDocs.length,
    verifiedCount: verifiedDocs.length,
    pendingVerificationCount: pendingVerificationDocs.length,
    rejectedCount: rejectedDocs.length,
    missingCount: missingMandatoryDocs.length,
    allMandatoryVerified,
  }
}

function sanitizePublicFormObject(obj: Record<string, unknown> | undefined | null): Record<string, unknown> {
  if (!obj || typeof obj !== 'object') return {}
  const clean: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(obj)) {
    if (CONFIDENTIAL_APPLICATION_FIELDS.has(key)) continue
    clean[key] = value
  }
  return clean
}

function computePreviewSnapshot(admission: Record<string, unknown>, parentProfile?: Record<string, unknown> | null) {
  const form = sanitizePublicFormObject(admission.applicationFormData as Record<string, unknown> | undefined)
  const draft = sanitizePublicFormObject(admission.applicationDraftData as Record<string, unknown> | undefined)
  const academic = (admission.academicHistory ?? {}) as Record<string, unknown>
  const parents = (admission.parents ?? {}) as Record<string, unknown>

  const merged: Record<string, unknown> = {
    applicantFirstName: draft.applicantFirstName ?? form.applicantFirstName ?? admission.applicantFirstName ?? '',
    applicantLastName: draft.applicantLastName ?? form.applicantLastName ?? admission.applicantLastName ?? '',
    dateOfBirth: draft.dateOfBirth ?? form.dateOfBirth ?? admission.dateOfBirth ?? '',
    gender: draft.gender ?? form.gender ?? admission.gender ?? '',
    applyingForClass: draft.applyingForClass ?? form.applyingForClass ?? admission.applyingForClass ?? '',
    preferredAcademicYear:
      draft.preferredAcademicYear ?? form.preferredAcademicYear ?? admission.preferredAcademicYear ?? '',
    bloodGroup: draft.bloodGroup ?? form.bloodGroup ?? admission.bloodGroup ?? '',
    nationality: draft.nationality ?? form.nationality ?? admission.nationality ?? '',
    religion: draft.religion ?? form.religion ?? admission.religion ?? '',
    aadhaarNumber: draft.aadhaarNumber ?? form.aadhaarNumber ?? admission.aadhaarNumber ?? '',
    motherTongue: draft.motherTongue ?? form.motherTongue ?? admission.motherTongue ?? '',
    identificationMarks:
      draft.identificationMarks ?? form.identificationMarks ?? admission.identificationMarks ?? '',
    currentAddress: draft.currentAddress ?? form.currentAddress ?? admission.currentAddress ?? '',
    permanentAddress: draft.permanentAddress ?? form.permanentAddress ?? admission.permanentAddress ?? '',
    address: draft.address ?? form.address ?? admission.address ?? parentProfile?.address ?? '',
    currentCity: draft.currentCity ?? form.currentCity ?? admission.currentCity ?? parentProfile?.city ?? '',
    state: draft.state ?? form.state ?? admission.state ?? parentProfile?.state ?? '',
    country: draft.country ?? form.country ?? admission.country ?? '',
    pincode: draft.pincode ?? form.pincode ?? admission.pincode ?? parentProfile?.pincode ?? '',
    parentName:
      draft.parentName ??
      form.parentName ??
      admission.parentName ??
      (parentProfile ? `${parentProfile.firstName || ''} ${parentProfile.lastName || ''}`.trim() : ''),
    parentPhone: draft.parentPhone ?? form.parentPhone ?? admission.parentPhone ?? parentProfile?.phone ?? '',
    parentEmail: draft.parentEmail ?? form.parentEmail ?? admission.parentEmail ?? parentProfile?.email ?? '',
    previousInstitution:
      draft.previousInstitution ?? form.previousInstitution ?? academic.previousInstitution ?? '',
    previousBoard: draft.previousBoard ?? form.previousBoard ?? academic.previousBoard ?? '',
    previousClass: draft.previousClass ?? form.previousClass ?? academic.previousClass ?? '',
    previousPercentage: draft.previousPercentage ?? form.previousPercentage ?? academic.previousPercentage ?? '',
    hostelRequired: draft.hostelRequired ?? form.hostelRequired ?? admission.hostelRequired ?? false,
    transportRequired: draft.transportRequired ?? form.transportRequired ?? admission.transportRequired ?? false,
    parents,
    additionalNotes: draft.additionalNotes ?? form.additionalNotes ?? '',
  }

  const hash = createHash('sha256').update(JSON.stringify(merged)).digest('hex')
  return { merged, hash }
}

async function safeSendEmail(options: Parameters<typeof sendTenantEmail>[0]): Promise<string | undefined> {
  try {
    await sendTenantEmail(options)
    return undefined
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Email failed'
    logger.error('Admission notification email failed', { err, to: options.to, subject: options.subject })
    return message
  }
}

async function notifyInAppUsers(params: {
  tenantId: string
  schoolId: string
  userIds?: string[]
  roles?: string[]
  type: NotificationEventType
  title: string
  message: string
  sourceId?: string
}) {
  try {
    const recipientIds = new Set<string>((params.userIds || []).filter(Boolean))
    if (params.roles?.length) {
      const users = await User.find({
        tenantId: params.tenantId,
        schoolId: params.schoolId,
        role: { $in: params.roles },
        isActive: true,
      })
        .select('id')
        .lean()
      for (const u of users) recipientIds.add(u.id)
    }
    if (recipientIds.size === 0) return

    const docs = [...recipientIds].map((userId) =>
      withTimestamps({
        id: `ntf-${uuidv4().slice(0, 8)}`,
        tenantId: params.tenantId,
        schoolId: params.schoolId,
        userId,
        type: params.type,
        title: params.title,
        message: params.message,
        sourceType: 'admission',
        sourceId: params.sourceId,
        channel: 'in_app' as const,
      }),
    )
    await NotificationModel.insertMany(docs)
  } catch (err) {
    logger.error('In-app admission notification failed', { err })
  }
}

async function notifyTestScheduled(admission: Record<string, unknown>): Promise<string | undefined> {
  const parentEmail = String(admission.parentEmail || '')
  const test = (admission.test ?? {}) as Record<string, unknown>
  const name = `${admission.applicantFirstName ?? ''} ${admission.applicantLastName ?? ''}`.trim()
  const timeSlot =
    test.startTime && test.endTime
      ? `${test.startTime} – ${test.endTime}`
      : String(test.testTime || 'TBC')

  if (test.evaluatorId) {
    const evaluator = await StaffModel.findOne({ id: String(test.evaluatorId) }).select('email').lean()
    const evaluatorUser = evaluator?.email
      ? await User.findOne({ email: evaluator.email.toLowerCase(), isActive: true }).select('id').lean()
      : null
    if (evaluatorUser) {
      await notifyInAppUsers({
        tenantId: String(admission.tenantId),
        schoolId: String(admission.schoolId),
        userIds: [evaluatorUser.id],
        type: 'admission_test_scheduled',
        title: `Admission Test Assigned — ${name}`,
        message: `${test.testName || 'Admission Test'} on ${test.testDate || 'TBC'} (${timeSlot})`,
        sourceId: String(admission.id),
      })
    }
  }

  if (!parentEmail || !isValidEmail(parentEmail)) return 'Parent email missing'

  return safeSendEmail({
    tenantId: String(admission.tenantId),
    to: parentEmail,
    subject: `Admission test scheduled — ${name}`,
    html: `
      <p>Dear ${admission.parentName || 'Parent'},</p>
      <p>An admission test has been scheduled for <strong>${name}</strong>
        (Application ${admission.applicationNumber || '—'}).</p>
      <ul>
        <li>Test: ${test.testName || 'Admission Assessment'} (${test.testType || 'written'})</li>
        <li>Date: ${test.testDate || 'TBC'}</li>
        <li>Time: ${timeSlot}</li>
        <li>Mode: ${test.testMode || 'TBC'}</li>
        <li>${test.testMode === 'online' ? 'Meeting Link' : 'Venue / Room'}: ${
      test.testMode === 'online' ? test.meetingLink || 'TBC' : test.testCenter || 'TBC'
    }</li>
        <li>Evaluator: ${test.evaluatorName || test.invigilatorName || 'TBC'}</li>
        <li>Hall ticket: ${test.hallTicketNumber || '—'}</li>
      </ul>
      ${test.instructions ? `<p><strong>Instructions:</strong> ${String(test.instructions)}</p>` : ''}
      <p>Please ensure the applicant arrives 15 minutes early with required ID/documents.</p>
    `,
    text: `Admission test scheduled for ${name} on ${test.testDate || 'TBC'} (${timeSlot}, ${test.testMode || 'TBC'}).`,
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
      `,
      text: `Interview for ${name} on ${interview.interviewDate || 'TBC'}.`,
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
      <p>Please complete the first fee installment and share payment details with Accounts Team to confirm enrollment.</p>
    `,
    text: `Admission offer for ${name} (class ${admission.applyingForClass || '—'}).`,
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
    const { tenantId, schoolId } = resolveSchoolScope(req)
    return getEffectiveFormConfig(tenantId, schoolId)
  },

  async updateFormConfig(
    req: AuthRequest,
    fields: IApplicationFormField[],
    extra?: {
      requiredDocuments?: IRequiredDocumentConfig[]
      workflowConfig?: Partial<IAdmissionWorkflowConfig>
    },
  ) {
    const { tenantId, schoolId } = resolveSchoolScope(req)
    if (!Array.isArray(fields)) throw new AppError(400, 'fields array required')

    let config = await ApplicationFormConfigModel.findOne({ tenantId, schoolId })
    if (!config) {
      config = new ApplicationFormConfigModel(
        withTimestamps({
          id: `afc-${uuidv4().slice(0, 8)}`,
          tenantId,
          schoolId,
          fields,
          meritCriteria: { ...DEFAULT_MERIT_CRITERIA },
          requiredDocuments: extra?.requiredDocuments
            ? normalizeRequiredDocuments(extra.requiredDocuments)
            : DEFAULT_REQUIRED_DOCUMENTS.map((d) => ({ ...d })),
          workflowConfig: extra?.workflowConfig
            ? normalizeWorkflowConfig(extra.workflowConfig)
            : { ...DEFAULT_WORKFLOW_CONFIG },
        }),
      )
    } else {
      config.fields = fields
      if (extra?.requiredDocuments) {
        config.requiredDocuments = normalizeRequiredDocuments(extra.requiredDocuments)
        config.markModified('requiredDocuments')
      }
      if (extra?.workflowConfig) {
        config.workflowConfig = normalizeWorkflowConfig({
          ...(config.workflowConfig as Partial<IAdmissionWorkflowConfig> | undefined),
          ...extra.workflowConfig,
        })
        config.markModified('workflowConfig')
      }
      config.updatedAt = new Date().toISOString()
    }
    await config.save()
    return {
      ...config.toObject(),
      meritCriteria: normalizeMeritCriteria(config.meritCriteria as IMeritCriteria | undefined),
      requiredDocuments: normalizeRequiredDocuments(config.requiredDocuments as IRequiredDocumentConfig[] | undefined),
      workflowConfig: normalizeWorkflowConfig(config.workflowConfig as Partial<IAdmissionWorkflowConfig> | undefined),
    }
  },

  async getMeritConfig(req: AuthRequest) {
    const { tenantId, schoolId } = resolveSchoolScope(req)
    const config = await getEffectiveFormConfig(tenantId, schoolId)
    return config.meritCriteria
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
      config = new ApplicationFormConfigModel(
        withTimestamps({
          id: `afc-${uuidv4().slice(0, 8)}`,
          tenantId,
          schoolId,
          fields: DEFAULT_APPLICATION_FIELDS,
          meritCriteria: next,
        }),
      )
    } else {
      config.meritCriteria = next
      config.markModified('meritCriteria')
      config.updatedAt = new Date().toISOString()
    }
    await config.save()
    return next
  },

  async listApplications(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const { page, limit, search, searchBy, sortBy, sortOrder, status, extra } = parseListQuery(
      req.query as Record<string, unknown>,
    )
    const allowedStatuses = [
      'registration',
      'application_issued',
      'application_in_progress',
      'application_submitted',
      'verification',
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
    const filter: Record<string, unknown> = {
      ...tenantFilter,
      status: status && allowedStatuses.includes(status) ? status : { $in: allowedStatuses },
    }
    if (extra.applyingForClass) filter.applyingForClass = extra.applyingForClass
    if (extra.preferredAcademicYear) filter.preferredAcademicYear = extra.preferredAcademicYear

    let items = (await AdmissionModel.find(filter).lean()) as unknown as Record<string, unknown>[]
    items = filterAdmissionsByQuery(items, search, searchBy ?? req.query.searchBy)
    const sorted = sortItems(items, sortBy === 'createdAt' ? 'updatedAt' : sortBy, sortOrder)
    return paginate(sorted, page, limit)
  },

  async recordRegistrationFee(req: AuthRequest, admissionId: string, body: Record<string, unknown>) {
    await assertAccountsTeam(
      req,
      'Only authorized Accounts Team members can record registration fee details. You have view-only access.',
    )
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter })
    if (!admission) throw new AppError(404, 'Admission not found')

    const amount = Number(body.amount ?? body.registrationFeeAmount ?? 0)
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new AppError(400, 'Registration fee amount must be greater than zero')
    }

    const now = new Date().toISOString()
    const paymentDate = String(body.paymentDate ?? body.registrationFeeDate ?? now.slice(0, 10))
    const mode = String(body.paymentType ?? body.paymentMode ?? body.registrationFeeMode ?? 'cash')
    const reference = body.reference ? String(body.reference).trim() : undefined
    const remarks = body.remarks ? String(body.remarks).trim() : undefined
    const paidStatusRequested = String(body.paymentStatus || '').toLowerCase() === 'paid'

    admission.registrationFeeAmount = amount
    admission.registrationFeeDate = paymentDate
    admission.registrationFeeMode = mode
    admission.registrationFeeReference = reference
    admission.registrationFeeRemarks = remarks
    admission.registrationFeeRecordedBy = actorLabel(req)
    admission.registrationFeeConfirmed = paidStatusRequested
    if (paidStatusRequested) {
      admission.registrationFeeConfirmedBy = actorLabel(req)
      if (!admission.applicationNumber) admission.applicationNumber = buildAppNumber()
      if (!admission.applicationToken) admission.applicationToken = `apptok_${uuidv4().replace(/-/g, '')}`
    }
    const currentStatus = normalizeAdmissionStatus(String(admission.status))
    if (
      ['enquiry_new', 'enquiry_contacted', 'enquiry_interested', 'counselling', 'campus_visit'].includes(
        currentStatus,
      )
    ) {
      admission.status = 'registration'
    }
    admission.updatedAt = now
    appendTimeline(admission, {
      stage: String(admission.status),
      action: paidStatusRequested ? 'registration_fee_confirmed' : 'registration_fee_recorded',
      title: paidStatusRequested ? 'Registration fee paid & confirmed' : 'Registration fee recorded (pending confirmation)',
      description: `Amount: ${amount} via ${mode}${reference ? ` [Ref: ${reference}]` : ''}`,
      performedBy: actorLabel(req),
    })

    await admission.save()

    if (paidStatusRequested) {
      await TransactionModel.create({
        id: `txn-${uuidv4().slice(0, 8)}`,
        tenantId: admission.tenantId,
        schoolId: admission.schoolId,
        type: 'income',
        category: 'Registration Fee',
        description: `Admission registration fee - ${admission.applicantFirstName} ${admission.applicantLastName} (${admission.applicationNumber || admission.id})`,
        amount,
        date: String(admission.registrationFeeDate || now).slice(0, 10),
        reference: admission.registrationFeeReference,
        paymentMethod: admission.registrationFeeMode,
        status: 'completed',
        createdBy: actorLabel(req),
        createdAt: now,
        updatedAt: now,
      })
    }

    await AuditLogModel.create({
      id: `aud-${uuidv4().slice(0, 8)}`,
      tenantId: admission.tenantId,
      schoolId: admission.schoolId,
      userId: req.user?.sub || 'accounts',
      userName: actorLabel(req),
      action: paidStatusRequested ? 'admission.reg_fee_confirmed' : 'admission.reg_fee_recorded',
      module: 'admissions',
      details: `${paidStatusRequested ? 'Confirmed' : 'Recorded'} registration fee ${amount} for ${admission.applicantFirstName} ${admission.applicantLastName}`,
      ipAddress: req.ip || '127.0.0.1',
      timestamp: now,
      createdAt: now,
      updatedAt: now,
    })

    await invalidateAdmissionCaches()
    return admission.toObject()
  },

  async confirmRegistrationFee(req: AuthRequest, admissionId: string, body: Record<string, unknown>) {
    await assertAccountsTeam(
      req,
      'Only authorized Accounts Team members can confirm registration fee payments. You have view-only access.',
    )
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter })
    if (!admission) throw new AppError(404, 'Admission not found')

    const amount = Number(body.amount ?? body.registrationFeeAmount ?? admission.registrationFeeAmount ?? 0)
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new AppError(400, 'Registration fee amount is required')
    }

    const now = new Date().toISOString()
    const config = await getEffectiveFormConfig(String(admission.tenantId), String(admission.schoolId))
    const expiryDays = config.workflowConfig.applicationLinkExpiryDays
    const expiresAt = new Date(Date.now() + expiryDays * 86_400_000).toISOString()

    admission.registrationFeeAmount = amount
    admission.registrationFeeDate = String(body.paymentDate ?? body.registrationFeeDate ?? now.slice(0, 10))
    admission.registrationFeeMode = String(body.paymentType ?? body.paymentMode ?? admission.registrationFeeMode ?? 'cash')
    admission.registrationFeeReference =
      body.reference !== undefined ? String(body.reference) : (admission.registrationFeeReference || `REG-${Date.now().toString().slice(-6)}`)
    if (body.remarks !== undefined) admission.registrationFeeRemarks = String(body.remarks)
    admission.registrationFeeConfirmed = true
    admission.registrationFeeConfirmedBy = actorLabel(req)
    admission.registrationFeeRecordedBy = admission.registrationFeeRecordedBy || actorLabel(req)
    if (!admission.applicationNumber) admission.applicationNumber = buildAppNumber()
    if (!admission.applicationToken) admission.applicationToken = `apptok_${uuidv4().replace(/-/g, '')}`
    admission.applicationTokenExpiresAt = expiresAt

    const currentStatus = normalizeAdmissionStatus(String(admission.status))
    if (
      ['enquiry_new', 'enquiry_contacted', 'enquiry_interested', 'counselling', 'campus_visit', 'pending'].includes(
        currentStatus,
      )
    ) {
      admission.status = 'registration'
    }
    admission.updatedAt = now
    appendTimeline(admission, {
      stage: String(admission.status),
      action: 'registration_fee_confirmed',
      title: 'Registration fee confirmed by Accounts Team',
      description: `Amount: ${amount} (${admission.registrationFeeMode}) [Ref: ${admission.registrationFeeReference || '—'}]`,
      performedBy: actorLabel(req),
    })

    await admission.save()

    await TransactionModel.create({
      id: `txn-${uuidv4().slice(0, 8)}`,
      tenantId: admission.tenantId,
      schoolId: admission.schoolId,
      type: 'income',
      category: 'Registration Fee',
      description: `Admission registration fee - ${admission.applicantFirstName} ${admission.applicantLastName} (${admission.applicationNumber})`,
      amount,
      date: admission.registrationFeeDate.slice(0, 10),
      reference: admission.registrationFeeReference,
      paymentMethod: admission.registrationFeeMode,
      status: 'completed',
      createdBy: actorLabel(req),
      createdAt: now,
      updatedAt: now,
    })

    await AuditLogModel.create({
      id: `aud-${uuidv4().slice(0, 8)}`,
      tenantId: admission.tenantId,
      schoolId: admission.schoolId,
      userId: req.user?.sub || 'accounts',
      userName: actorLabel(req),
      action: 'admission.reg_fee_confirmed',
      module: 'finance',
      details: `Confirmed registration fee ${amount} for ${admission.applicantFirstName} ${admission.applicantLastName}`,
      ipAddress: req.ip || '127.0.0.1',
      timestamp: now,
      createdAt: now,
      updatedAt: now,
    })

    const link = `${env.FRONTEND_URL.replace(/\/$/, '')}/embed/application?token=${admission.applicationToken}`
    await invalidateAdmissionCaches()
    return {
      admission: admission.toObject(),
      applicationLink: link,
      emailSent: false,
      emailError: undefined,
    }
  },

  async getApplicationPreview(req: AuthRequest, admissionId: string) {
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter }).lean()
    if (!admission) throw new AppError(404, 'Admission not found')

    const config = await getEffectiveFormConfig(String(admission.tenantId), String(admission.schoolId))
    const school = await SchoolModel.findOne({ id: admission.schoolId }).select('name logoUrl address phone email').lean()
    const linkedParent = admission.enrolledParentId
      ? await ParentModel.findOne({ id: String(admission.enrolledParentId) }).lean()
      : admission.parentEmail
        ? await ParentModel.findOne({
            tenantId: admission.tenantId,
            schoolId: admission.schoolId,
            email: String(admission.parentEmail).toLowerCase(),
          }).lean()
        : null

    const admObj = admission as unknown as Record<string, unknown>
    const { merged, hash } = computePreviewSnapshot(
      admObj,
      linkedParent as Record<string, unknown> | null,
    )
    const enabledFields = config.fields.filter((f) => f.enabled).sort((a, b) => a.order - b.order)
    const applicableDocs = getApplicableDocumentsForGrade(config.requiredDocuments, String(admission.applyingForClass || ''))

    const reconfirmedFields = new Set(
      Array.isArray((admObj.applicationFormData as Record<string, unknown> | undefined)?.reconfirmedFields)
        ? ((admObj.applicationFormData as Record<string, unknown>).reconfirmedFields as string[])
        : [],
    )
    const enquiryKeys = new Set([
      'applicantFirstName',
      'applicantLastName',
      'dateOfBirth',
      'gender',
      'applyingForClass',
      'preferredAcademicYear',
      'parentName',
      'parentPhone',
      'parentEmail',
      'currentCity',
      'state',
      'country',
      'previousInstitution',
    ])

    const fieldStates: Record<string, 'reconfirmed_by_cre' | 'prefilled_from_enquiry' | 'missing' | 'to_be_completed_by_parent'> = {}
    for (const field of enabledFields) {
      const val = merged[field.key]
      const hasVal = val !== undefined && val !== null && String(val).trim() !== ''
      if (reconfirmedFields.has(field.key) || (admission.applicationPreviewReconfirmed && hasVal)) {
        fieldStates[field.key] = 'reconfirmed_by_cre'
      } else if (hasVal && enquiryKeys.has(field.key)) {
        fieldStates[field.key] = 'prefilled_from_enquiry'
      } else if (hasVal) {
        fieldStates[field.key] = 'reconfirmed_by_cre'
      } else if (field.required) {
        fieldStates[field.key] = 'missing'
      } else {
        fieldStates[field.key] = 'to_be_completed_by_parent'
      }
    }

    const previewReconfirmedValid =
      Boolean(admission.applicationPreviewReconfirmed) &&
      admission.applicationPreviewSnapshotHash === hash

    const registrationFeeRequired = config.workflowConfig.registrationFeeRequired
    const feeConfirmed = Boolean(admission.registrationFeeConfirmed)

    return {
      admissionId: admission.id,
      enquiryId: admission.enquiryId,
      applicationNumber: admission.applicationNumber,
      status: normalizeAdmissionStatus(String(admission.status)),
      school: school ?? { name: BRAND_NAME },
      fields: enabledFields,
      requiredDocuments: applicableDocs,
      prefill: merged,
      fieldStates,
      snapshotHash: hash,
      previewReconfirmed: previewReconfirmedValid,
      previewReconfirmedAt: previewReconfirmedValid ? admission.applicationPreviewReconfirmedAt : undefined,
      previewReconfirmedBy: previewReconfirmedValid ? admission.applicationPreviewReconfirmedBy : undefined,
      feeConfirmed,
      registrationFeeRequired,
      canSendLink: previewReconfirmedValid && (!registrationFeeRequired || feeConfirmed),
      applicationLinkSentAt: admission.applicationLinkSentAt,
      applicationTokenExpiresAt: admission.applicationTokenExpiresAt,
    }
  },

  async saveApplicationPreview(req: AuthRequest, admissionId: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter })
    if (!admission) throw new AppError(404, 'Admission not found')

    await assertNoUnauthorizedFinancialFields(
      req,
      body,
      APPLICATION_FINANCIAL_FIELDS,
      admission.toObject() as unknown as Record<string, unknown>,
    )

    const patchData = sanitizePublicFormObject((body.data ?? body.prefill ?? {}) as Record<string, unknown>)
    const updatedKeys: string[] = []
    for (const key of PREVIEW_EDITABLE_FIELDS) {
      if (patchData[key] !== undefined) {
        ;(admission as unknown as Record<string, unknown>)[key] = patchData[key]
        updatedKeys.push(key)
      }
    }

    if (patchData.previousInstitution !== undefined || patchData.previousBoard !== undefined) {
      admission.academicHistory = {
        ...(admission.academicHistory as Record<string, unknown> | undefined),
        ...(patchData.previousInstitution !== undefined ? { previousInstitution: patchData.previousInstitution } : {}),
        ...(patchData.previousBoard !== undefined ? { previousBoard: patchData.previousBoard } : {}),
      }
      admission.markModified('academicHistory')
    }

    const prevFormData = sanitizePublicFormObject(admission.applicationFormData as Record<string, unknown> | undefined)
    const reconfirmedFields = new Set<string>(
      Array.isArray(prevFormData.reconfirmedFields) ? (prevFormData.reconfirmedFields as string[]) : [],
    )
    for (const k of updatedKeys) reconfirmedFields.add(k)
    if (body.reconfirm === true) {
      for (const f of Object.keys(patchData)) reconfirmedFields.add(f)
    }

    admission.applicationFormData = {
      ...prevFormData,
      ...patchData,
      reconfirmedFields: [...reconfirmedFields],
    }
    admission.markModified('applicationFormData')

    const { hash } = computePreviewSnapshot(admission.toObject() as unknown as Record<string, unknown>)
    const now = new Date().toISOString()

    if (body.reconfirm === true) {
      admission.applicationPreviewReconfirmed = true
      admission.applicationPreviewReconfirmedAt = now
      admission.applicationPreviewReconfirmedBy = actorLabel(req)
      admission.applicationPreviewSnapshotHash = hash
      appendTimeline(admission, {
        stage: String(admission.status),
        action: 'application_preview_reconfirmed',
        title: 'Application pre-fill reviewed and reconfirmed by CRE',
        performedBy: actorLabel(req),
      })
    } else {
      // Editing details invalidates prior reconfirmation until CRE confirms again
      admission.applicationPreviewReconfirmed = false
      admission.applicationPreviewSnapshotHash = hash
      appendTimeline(admission, {
        stage: String(admission.status),
        action: 'application_preview_draft_saved',
        title: 'Pre-application details saved as draft',
        performedBy: actorLabel(req),
      })
    }

    admission.updatedAt = now
    await admission.save()
    await invalidateAdmissionCaches()
    return this.getApplicationPreview(req, admissionId)
  },

  async sendApplicationLink(req: AuthRequest, admissionId: string, body: Record<string, unknown> = {}) {
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter })
    if (!admission) throw new AppError(404, 'Admission not found')

    if (!admission.parentEmail || !isValidEmail(admission.parentEmail)) {
      throw new AppError(400, 'A valid parent email address is required before sending the application link.')
    }

    const config = await getEffectiveFormConfig(String(admission.tenantId), String(admission.schoolId))
    if (config.workflowConfig.registrationFeeRequired && !admission.registrationFeeConfirmed) {
      throw new AppError(
        400,
        'Registration fee must be confirmed by the Accounts Team before sending the application link.',
        'FEE_NOT_CONFIRMED',
      )
    }

    // Inline confirmation during send if user confirms with matching hash
    const now = new Date().toISOString()
    const { hash } = computePreviewSnapshot(admission.toObject() as unknown as Record<string, unknown>)
    if (body.reconfirmed === true && (!body.snapshotHash || body.snapshotHash === hash)) {
      admission.applicationPreviewReconfirmed = true
      admission.applicationPreviewReconfirmedAt = now
      admission.applicationPreviewReconfirmedBy = actorLabel(req)
      admission.applicationPreviewSnapshotHash = hash
    }

    if (!admission.applicationPreviewReconfirmed || admission.applicationPreviewSnapshotHash !== hash) {
      throw new AppError(
        400,
        'Please preview and reconfirm the pre-filled application form before sending the link.',
        'PREVIEW_RECONFIRM_REQUIRED',
      )
    }

    if (!admission.applicationToken) {
      admission.applicationToken = `apptok_${uuidv4().replace(/-/g, '')}`
    }
    if (!admission.applicationNumber) admission.applicationNumber = buildAppNumber()

    const expiryDays = config.workflowConfig.applicationLinkExpiryDays
    const expiresAt = new Date(Date.now() + expiryDays * 86_400_000).toISOString()
    admission.applicationTokenExpiresAt = expiresAt
    const link = `${env.FRONTEND_URL.replace(/\/$/, '')}/embed/application?token=${admission.applicationToken}`

    // Email MUST succeed before marking status "Application Link Sent"
    await sendTenantEmail({
      tenantId: String(admission.tenantId),
      to: admission.parentEmail,
      subject: `Complete Admission Application — ${admission.applicantFirstName} ${admission.applicantLastName} (${admission.applicationNumber})`,
      html: `
        <p>Dear ${admission.parentName || 'Parent'},</p>
        <p>Please review and complete the online admission application for
          <strong>${admission.applicantFirstName} ${admission.applicantLastName}</strong>
          (Class: ${admission.applyingForClass}, Application No: <strong>${admission.applicationNumber}</strong>).</p>
        <p><a href="${link}">${link}</a></p>
        <p>This secure link will expire on ${expiresAt.slice(0, 10)}. Please upload all required documents and submit the form before the deadline.</p>
      `,
      text: `Complete the admission application for ${admission.applicantFirstName} ${admission.applicantLastName}: ${link}`,
    })

    const currentStatus = normalizeAdmissionStatus(String(admission.status))
    if (
      ['enquiry_new', 'enquiry_contacted', 'enquiry_interested', 'counselling', 'campus_visit', 'registration'].includes(
        currentStatus,
      )
    ) {
      admission.status = 'application_issued'
    }
    admission.applicationIssuedAt = admission.applicationIssuedAt || now
    admission.applicationIssuedVia = 'email'
    admission.applicationLinkSentAt = now
    admission.applicationLinkSentBy = actorLabel(req)
    admission.applicationLinkShared = true
    admission.updatedAt = now

    appendTimeline(admission, {
      stage: String(admission.status),
      action: 'application_link_sent',
      title: 'Application link emailed to parent',
      description: `Sent to ${admission.parentEmail} (expires ${expiresAt.slice(0, 10)})`,
      performedBy: actorLabel(req),
    })

    await admission.save()
    await invalidateAdmissionCaches()
    return {
      admission: admission.toObject(),
      applicationLink: link,
      emailSent: true,
      expiresAt,
    }
  },

  async resendApplicationLink(req: AuthRequest, admissionId: string) {
    return this.sendApplicationLink(req, admissionId, req.body ?? {})
  },

  async getPublicApplication(token: string) {
    const admission = await AdmissionModel.findOne({ applicationToken: token }).lean()
    if (!admission) throw new AppError(404, 'Invalid or expired application link', 'INVALID_TOKEN')

    if (admission.applicationTokenExpiresAt && new Date(admission.applicationTokenExpiresAt).getTime() < Date.now()) {
      throw new AppError(410, 'This application link has expired. Please contact the admissions office.', 'TOKEN_EXPIRED')
    }

    const config = await getEffectiveFormConfig(String(admission.tenantId), String(admission.schoolId))
    if (config.workflowConfig.registrationFeeRequired && !admission.registrationFeeConfirmed) {
      throw new AppError(403, 'Registration fee not confirmed yet by Accounts Team', 'FEE_NOT_CONFIRMED')
    }

    const school = await SchoolModel.findOne({ id: admission.schoolId }).select('name logoUrl address phone email').lean()
    const fields = config.fields.filter((f) => f.enabled).sort((a, b) => a.order - b.order)
    const mergedDocs = buildMergedDocuments(
      config.requiredDocuments,
      admission.documents as IAdmissionDocument[] | undefined,
      admission.documentsReceived as Record<string, unknown> | undefined,
      admission.applyingForClass,
    )

    const { merged } = computePreviewSnapshot(admission as unknown as Record<string, unknown>)

    return {
      applicationNumber: admission.applicationNumber,
      enquiryId: admission.enquiryId,
      schoolId: admission.schoolId,
      school: school ?? { name: BRAND_NAME },
      status: normalizeAdmissionStatus(String(admission.status)),
      submitted:
        ['application_submitted', 'verification', 'test_scheduled', 'test_completed', 'interview_scheduled', 'interview_completed', 'evaluation', 'offer_sent', 'fee_pending', 'enrolled'].includes(
          normalizeAdmissionStatus(String(admission.status)),
        ) || Boolean(admission.applicationSubmittedAt),
      submittedAt: admission.applicationSubmittedAt,
      expiresAt: admission.applicationTokenExpiresAt,
      fields,
      requiredDocuments: mergedDocs.map((d) => ({
        ...d,
        // Never leak raw filesystem paths publicly; expose boolean hasFile + secure download route
        hasFile: Boolean(d.fileUrl),
      })),
      prefill: merged,
      declarations: admission.parentDeclarations ?? { accurateInfo: false, termsAccepted: false },
    }
  },

  async savePublicApplicationDraft(token: string, body: Record<string, unknown>) {
    const admission = await AdmissionModel.findOne({ applicationToken: token })
    if (!admission) throw new AppError(404, 'Invalid or expired application link', 'INVALID_TOKEN')
    if (admission.applicationTokenExpiresAt && new Date(admission.applicationTokenExpiresAt).getTime() < Date.now()) {
      throw new AppError(410, 'This application link has expired.', 'TOKEN_EXPIRED')
    }
    if (admission.applicationSubmittedAt) {
      throw new AppError(409, 'This application has already been submitted.', 'ALREADY_SUBMITTED')
    }

    const sanitizedBody = sanitizePublicFormObject(body)
    const prevDraft = sanitizePublicFormObject(admission.applicationDraftData as Record<string, unknown> | undefined)
    admission.applicationDraftData = { ...prevDraft, ...sanitizedBody, savedAt: new Date().toISOString() }
    admission.markModified('applicationDraftData')

    for (const key of PUBLIC_WRITABLE_FIELDS) {
      if (sanitizedBody[key] !== undefined) {
        ;(admission as unknown as Record<string, unknown>)[key] = sanitizedBody[key]
      }
    }

    const cur = normalizeAdmissionStatus(String(admission.status))
    if (cur === 'application_issued' || cur === 'registration') {
      admission.status = 'application_in_progress'
    }
    admission.updatedAt = new Date().toISOString()
    await admission.save()
    await invalidateAdmissionCaches()
    return {
      applicationNumber: admission.applicationNumber,
      status: admission.status,
      savedAt: (admission.applicationDraftData as Record<string, unknown>).savedAt,
    }
  },

  async uploadPublicApplicationDocument(token: string, body: Record<string, unknown>) {
    const admission = await AdmissionModel.findOne({ applicationToken: token })
    if (!admission) throw new AppError(404, 'Invalid or expired application link', 'INVALID_TOKEN')
    if (admission.applicationTokenExpiresAt && new Date(admission.applicationTokenExpiresAt).getTime() < Date.now()) {
      throw new AppError(410, 'This application link has expired.', 'TOKEN_EXPIRED')
    }

    const docKey = String(body.documentKey || body.key || '').trim()
    if (!docKey) throw new AppError(400, 'documentKey is required')

    const config = await getEffectiveFormConfig(String(admission.tenantId), String(admission.schoolId))
    const mergedDocs = buildMergedDocuments(
      config.requiredDocuments,
      admission.documents as IAdmissionDocument[] | undefined,
      admission.documentsReceived as Record<string, unknown> | undefined,
      admission.applyingForClass,
    )

    const targetIndex = mergedDocs.findIndex((d) => d.key === docKey)
    if (targetIndex < 0) {
      throw new AppError(400, 'Invalid document type for this application')
    }

    const existingDoc = mergedDocs[targetIndex]
    if (existingDoc.verificationStatus === 'verified') {
      throw new AppError(400, 'Verified documents cannot be overwritten')
    }

    if (
      admission.applicationSubmittedAt &&
      !['rejected', 'reupload_requested', 'not_uploaded'].includes(existingDoc.verificationStatus)
    ) {
      throw new AppError(409, 'Only rejected or re-upload requested documents can be replaced after submission')
    }

    const savedFile = await uploadService.saveAdmissionDocument(
      String(admission.schoolId),
      String(admission.id),
      docKey,
      body,
    )

    const now = new Date().toISOString()
    const versions = Array.isArray(existingDoc.versions) ? [...existingDoc.versions] : []
    if (existingDoc.fileUrl) {
      versions.push({
        version: versions.length + 1,
        fileName: existingDoc.fileName,
        fileUrl: existingDoc.fileUrl,
        mimeType: existingDoc.mimeType,
        sizeBytes: existingDoc.sizeBytes,
        uploadedAt: existingDoc.uploadedAt,
        uploadedByRole: existingDoc.uploadedByRole,
        verificationStatus: existingDoc.verificationStatus,
        rejectionReason: existingDoc.rejectionReason,
      })
    }

    const wasRejected =
      existingDoc.verificationStatus === 'rejected' ||
      existingDoc.verificationStatus === 'reupload_requested'

    mergedDocs[targetIndex] = {
      ...existingDoc,
      fileName: body.fileName ? String(body.fileName) : `${docKey}${path.extname(savedFile.relativePath)}`,
      fileUrl: savedFile.url,
      mimeType: savedFile.mimeType,
      sizeBytes: savedFile.sizeBytes,
      uploadedAt: now,
      uploadedByRole: 'parent',
      receiptStatus: 'received',
      verificationStatus: wasRejected ? 'resubmitted' : 'received',
      rejectionReason: undefined,
      correctionInstructions: undefined,
      versions,
    }

    admission.documents = mergedDocs
    admission.documentsReceived = {
      ...(admission.documentsReceived as Record<string, unknown> | undefined),
      [docKey]: savedFile.url,
    }
    admission.markModified('documents')
    admission.markModified('documentsReceived')

    const cur = normalizeAdmissionStatus(String(admission.status))
    if (cur === 'application_issued' || cur === 'registration') {
      admission.status = 'application_in_progress'
    }

    appendTimeline(admission, {
      stage: String(admission.status),
      action: wasRejected ? 'document_resubmitted' : 'document_uploaded',
      title: wasRejected ? `Document re-uploaded: ${existingDoc.label}` : `Document uploaded: ${existingDoc.label}`,
      performedBy: admission.parentName || 'Parent',
    })

    admission.updatedAt = now
    await admission.save()
    await invalidateAdmissionCaches()
    return {
      document: mergedDocs[targetIndex],
      counts: summarizeDocumentCounts(mergedDocs),
    }
  },

  async submitPublicApplication(token: string, body: Record<string, unknown>, ipAddress?: string) {
    const admission = await AdmissionModel.findOne({ applicationToken: token })
    if (!admission) throw new AppError(404, 'Invalid or expired application link', 'INVALID_TOKEN')
    if (admission.applicationTokenExpiresAt && new Date(admission.applicationTokenExpiresAt).getTime() < Date.now()) {
      throw new AppError(410, 'This application link has expired.', 'TOKEN_EXPIRED')
    }
    if (admission.applicationSubmittedAt || normalizeAdmissionStatus(String(admission.status)) === 'application_submitted') {
      throw new AppError(409, 'This application has already been submitted.', 'ALREADY_SUBMITTED')
    }

    const config = await getEffectiveFormConfig(String(admission.tenantId), String(admission.schoolId))
    if (config.workflowConfig.registrationFeeRequired && !admission.registrationFeeConfirmed) {
      throw new AppError(403, 'Registration fee not confirmed yet', 'FEE_NOT_CONFIRMED')
    }

    const declarations = (body.declarations ?? {}) as Record<string, unknown>
    const accurateInfo = Boolean(declarations.accurateInfo ?? body.accurateInfo)
    const termsAccepted = Boolean(declarations.termsAccepted ?? body.termsAccepted)
    if (!accurateInfo || !termsAccepted) {
      throw new AppError(400, 'Please accept both accuracy and consent declarations before submitting.')
    }

    const sanitizedBody = sanitizePublicFormObject(body)
    const fields = config.fields.filter((f) => f.enabled)
    for (const field of fields) {
      if (field.required) {
        const val = sanitizedBody[field.key] ?? (admission as unknown as Record<string, unknown>)[field.key]
        if (val === undefined || val === null || String(val).trim() === '') {
          throw new AppError(400, `${field.label} is required`)
        }
      }
    }

    const mergedDocs = buildMergedDocuments(
      config.requiredDocuments,
      admission.documents as IAdmissionDocument[] | undefined,
      admission.documentsReceived as Record<string, unknown> | undefined,
      String(sanitizedBody.applyingForClass || admission.applyingForClass || ''),
    )

    if (config.workflowConfig.mandatoryDocumentsRequired) {
      const missingDocs = mergedDocs.filter((d) => d.required && !d.fileUrl && d.receiptStatus !== 'received')
      if (missingDocs.length > 0) {
        throw new AppError(
          400,
          `Please upload required document(s): ${missingDocs.map((d) => d.label).join(', ')}`,
          'MANDATORY_DOCUMENTS_MISSING',
        )
      }
    }

    for (const key of PUBLIC_WRITABLE_FIELDS) {
      if (sanitizedBody[key] !== undefined) {
        ;(admission as unknown as Record<string, unknown>)[key] = sanitizedBody[key]
      }
    }

    if (sanitizedBody.previousInstitution !== undefined || sanitizedBody.previousBoard !== undefined) {
      admission.academicHistory = {
        ...(admission.academicHistory as Record<string, unknown> | undefined),
        ...(sanitizedBody.previousInstitution !== undefined ? { previousInstitution: sanitizedBody.previousInstitution } : {}),
        ...(sanitizedBody.previousBoard !== undefined ? { previousBoard: sanitizedBody.previousBoard } : {}),
      }
      admission.markModified('academicHistory')
    }

    const now = new Date().toISOString()
    admission.documents = mergedDocs.map((d) => ({
      ...d,
      verificationStatus:
        d.fileUrl && d.verificationStatus === 'received' ? 'pending_verification' : d.verificationStatus,
    }))
    admission.markModified('documents')
    admission.applicationFormData = {
      ...sanitizePublicFormObject(admission.applicationFormData as Record<string, unknown> | undefined),
      ...sanitizedBody,
    }
    admission.markModified('applicationFormData')
    admission.parentDeclarations = {
      accurateInfo: true,
      termsAccepted: true,
      submittedAt: now,
      ipAddress,
    }
    admission.applicationSubmittedAt = now
    admission.applicationSubmittedBy = 'parent'
    admission.applicationAcknowledged = true
    admission.status = 'application_submitted'
    admission.verificationStatus = 'pending'
    admission.updatedAt = now

    appendTimeline(admission, {
      stage: 'application_submitted',
      action: 'application_submitted',
      title: 'Application submitted by parent',
      description: `Submitted by ${admission.parentName || 'Parent'} (${admission.applicationNumber})`,
      performedBy: admission.parentName || 'Parent',
    })

    await admission.save()

    await notifyInAppUsers({
      tenantId: String(admission.tenantId),
      schoolId: String(admission.schoolId),
      roles: ['crm', 'cre', 'admin'],
      type: 'admission_submitted',
      title: `Application Submitted — ${admission.applicantFirstName} ${admission.applicantLastName}`,
      message: `Application ${admission.applicationNumber} has been submitted by the parent and is ready for document verification.`,
      sourceId: admission.id,
    })

    await invalidateAdmissionCaches()
    return {
      applicationNumber: admission.applicationNumber,
      status: admission.status,
      submittedAt: now,
      counts: summarizeDocumentCounts(admission.documents),
    }
  },

  async getDocumentsPanel(req: AuthRequest, admissionId: string) {
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter }).lean()
    if (!admission) throw new AppError(404, 'Admission not found')

    const config = await getEffectiveFormConfig(String(admission.tenantId), String(admission.schoolId))
    const documents = buildMergedDocuments(
      config.requiredDocuments,
      admission.documents as IAdmissionDocument[] | undefined,
      admission.documentsReceived as Record<string, unknown> | undefined,
      admission.applyingForClass,
    )
    return {
      admissionId: admission.id,
      applicationNumber: admission.applicationNumber,
      status: normalizeAdmissionStatus(String(admission.status)),
      verificationStatus: admission.verificationStatus || 'pending',
      documentsVerificationMeta: admission.documentsVerificationMeta,
      documents,
      counts: summarizeDocumentCounts(documents),
    }
  },

  async resolvePrivateDocumentDownload(
    authReqOrToken: { req?: AuthRequest; token?: string },
    admissionId: string,
    docKey: string,
  ) {
    let admission: Record<string, unknown> | null = null
    if (authReqOrToken.token) {
      admission = (await AdmissionModel.findOne({ applicationToken: authReqOrToken.token }).lean()) as unknown as Record<string, unknown> | null
    } else if (authReqOrToken.req) {
      const tenantFilter = buildTenantFilter(authReqOrToken.req)
      admission = (await AdmissionModel.findOne({ id: admissionId, ...tenantFilter }).lean()) as unknown as Record<string, unknown> | null
    }
    if (!admission) throw new AppError(404, 'Admission record not found')

    const docs = (admission.documents as IAdmissionDocument[] | undefined) || []
    const matched = docs.find((d) => d.key === docKey)
    const legacyUrl = (admission.documentsReceived as Record<string, unknown> | undefined)?.[docKey]
    const fileUrl = matched?.fileUrl || (typeof legacyUrl === 'string' ? legacyUrl : '')
    if (!fileUrl) throw new AppError(404, 'Document file not found')

    const prefixes = [`${env.API_PREFIX}/uploads/`, '/uploads/']
    const prefix = prefixes.find((p) => fileUrl.startsWith(p))
    if (!prefix) throw new AppError(400, 'Invalid stored document path')
    const relPath = fileUrl.slice(prefix.length).replace(/^\/+/, '')
    if (!relPath || relPath.includes('..')) throw new AppError(400, 'Invalid file path')

    const absPath = path.resolve(UPLOADS_ROOT, relPath)
    const rootResolved = path.resolve(UPLOADS_ROOT)
    if (!absPath.startsWith(rootResolved + path.sep) || !existsSync(absPath)) {
      throw new AppError(404, 'Stored document file is unavailable on disk')
    }

    return {
      absPath,
      fileName: matched?.fileName || path.basename(absPath),
      mimeType: matched?.mimeType || 'application/octet-stream',
    }
  },

  async reviewDocument(req: AuthRequest, admissionId: string, docKey: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter })
    if (!admission) throw new AppError(404, 'Admission not found')

    const decision = String(body.decision || '').trim()
    if (!['verify', 'reject', 'request_reupload'].includes(decision)) {
      throw new AppError(400, 'decision must be verify, reject, or request_reupload')
    }

    const config = await getEffectiveFormConfig(String(admission.tenantId), String(admission.schoolId))
    const mergedDocs = buildMergedDocuments(
      config.requiredDocuments,
      admission.documents as IAdmissionDocument[] | undefined,
      admission.documentsReceived as Record<string, unknown> | undefined,
      admission.applyingForClass,
    )

    const idx = mergedDocs.findIndex((d) => d.key === docKey)
    if (idx < 0) throw new AppError(404, `Document "${docKey}" not found in checklist`)

    const target = mergedDocs[idx]
    if (decision === 'verify' && !target.fileUrl) {
      throw new AppError(400, `Cannot verify "${target.label}" because no file has been uploaded yet.`)
    }

    const reason = body.reason ? String(body.reason).trim() : ''
    const correctionInstructions = body.correctionInstructions ? String(body.correctionInstructions).trim() : ''
    if ((decision === 'reject' || decision === 'request_reupload') && !reason) {
      throw new AppError(400, 'A rejection / re-upload reason is required.')
    }

    const now = new Date().toISOString()
    const reviewer = actorLabel(req)

    if (decision === 'verify') {
      mergedDocs[idx] = {
        ...target,
        verificationStatus: 'verified',
        verifiedBy: reviewer,
        verifiedAt: now,
        rejectionReason: undefined,
        correctionInstructions: undefined,
        remarks: body.remarks ? String(body.remarks) : target.remarks,
      }
    } else {
      mergedDocs[idx] = {
        ...target,
        verificationStatus: decision === 'reject' ? 'rejected' : 'reupload_requested',
        rejectionReason: reason,
        correctionInstructions,
        verifiedBy: reviewer,
        verifiedAt: now,
        remarks: body.remarks ? String(body.remarks) : target.remarks,
      }
      admission.verificationStatus = 'pending'
      if (admission.documentsVerificationMeta) {
        admission.documentsVerificationMeta.allMandatoryVerified = false
        admission.markModified('documentsVerificationMeta')
      }
    }

    admission.documents = mergedDocs
    admission.markModified('documents')
    admission.updatedAt = now

    appendTimeline(admission, {
      stage: String(admission.status),
      action: `document_${decision}`,
      title: `${target.label} marked ${decision === 'verify' ? 'Verified' : decision === 'reject' ? 'Rejected' : 'Re-upload Requested'}`,
      description: reason || (body.remarks ? String(body.remarks) : undefined),
      performedBy: reviewer,
    })

    await admission.save()

    if ((decision === 'reject' || decision === 'request_reupload') && admission.parentEmail) {
      const link = admission.applicationToken
        ? `${env.FRONTEND_URL.replace(/\/$/, '')}/embed/application?token=${admission.applicationToken}`
        : ''
      await safeSendEmail({
        tenantId: String(admission.tenantId),
        to: admission.parentEmail,
        subject: `Document Re-upload Required — ${target.label} (${admission.applicationNumber || admission.applicantFirstName})`,
        html: `
          <p>Dear ${admission.parentName || 'Parent'},</p>
          <p>During document verification for <strong>${admission.applicantFirstName} ${admission.applicantLastName}</strong>,
            the document <strong>${target.label}</strong> requires attention.</p>
          <p><strong>Reason:</strong> ${reason}</p>
          ${correctionInstructions ? `<p><strong>Instructions:</strong> ${correctionInstructions}</p>` : ''}
          ${link ? `<p>Please upload a corrected copy here: <a href="${link}">${link}</a></p>` : ''}
        `,
      })
    }

    await invalidateAdmissionCaches()
    return {
      documents: mergedDocs,
      counts: summarizeDocumentCounts(mergedDocs),
      verificationStatus: admission.verificationStatus,
    }
  },

  async confirmDocumentsVerification(req: AuthRequest, admissionId: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter })
    if (!admission) throw new AppError(404, 'Admission not found')

    if (body.manualReviewConfirmed !== true) {
      throw new AppError(400, 'Please confirm that you have manually reviewed and verified all mandatory documents.')
    }

    const config = await getEffectiveFormConfig(String(admission.tenantId), String(admission.schoolId))
    const mergedDocs = buildMergedDocuments(
      config.requiredDocuments,
      admission.documents as IAdmissionDocument[] | undefined,
      admission.documentsReceived as Record<string, unknown> | undefined,
      admission.applyingForClass,
    )

    const counts = summarizeDocumentCounts(mergedDocs)
    const unverifiedMandatory = mergedDocs.filter((d) => d.required && d.verificationStatus !== 'verified')
    if (unverifiedMandatory.length > 0) {
      throw new AppError(
        400,
        `Cannot complete verification. Pending mandatory document(s): ${unverifiedMandatory.map((d) => d.label).join(', ')}`,
        'MANDATORY_DOCUMENTS_UNVERIFIED',
      )
    }

    const now = new Date().toISOString()
    const verifier = actorLabel(req)
    const remarks = body.remarks ? String(body.remarks).trim() : undefined

    admission.documents = mergedDocs
    admission.markModified('documents')
    admission.verificationStatus = 'verified'
    admission.verifiedAt = now
    admission.verifiedBy = verifier
    admission.documentsVerificationMeta = {
      allMandatoryVerified: true,
      confirmedBy: verifier,
      confirmedAt: now,
      remarks,
    }
    admission.markModified('documentsVerificationMeta')

    const currentStatus = normalizeAdmissionStatus(String(admission.status))
    if (['application_submitted', 'application_in_progress', 'application_issued', 'registration'].includes(currentStatus)) {
      admission.status = 'verification'
    }
    admission.isExemptFromTest = isGradeTestExempt(
      admission.applyingForClass,
      config.workflowConfig.gradesWithoutTest,
    )
    admission.updatedAt = now

    appendTimeline(admission, {
      stage: 'verification',
      action: 'documents_verified',
      title: 'All mandatory documents verified',
      description: remarks || 'Documents verified by CRE / Admissions',
      performedBy: verifier,
    })

    await admission.save()
    await invalidateAdmissionCaches()
    return {
      admission: admission.toObject(),
      documents: mergedDocs,
      counts,
    }
  },

  async getTestPrerequisites(req: AuthRequest, admissionId: string) {
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter }).lean()
    if (!admission) throw new AppError(404, 'Admission not found')

    const config = await getEffectiveFormConfig(String(admission.tenantId), String(admission.schoolId))
    const check = evaluateTestSchedulingPrerequisites(
      admission as unknown as Record<string, unknown>,
      config.workflowConfig,
    )
    const evaluators = await StaffModel.find({
      tenantId: admission.tenantId,
      schoolId: admission.schoolId,
      status: 'active',
    })
      .select('id employeeId firstName lastName email department designation')
      .sort({ firstName: 1 })
      .lean()

    return {
      ...check,
      status: normalizeAdmissionStatus(String(admission.status)),
      evaluators: evaluators.map((s) => ({
        id: s.id,
        employeeId: s.employeeId,
        name: `${s.firstName} ${s.lastName}`.trim(),
        email: s.email,
        department: s.department,
        designation: s.designation,
      })),
    }
  },

  async scheduleAdmissionTest(
    req: AuthRequest,
    admissionId: string,
    body: Record<string, unknown>,
    mode: 'schedule' | 'reschedule' = 'schedule',
  ) {
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter })
    if (!admission) throw new AppError(404, 'Admission not found')

    const config = await getEffectiveFormConfig(String(admission.tenantId), String(admission.schoolId))
    const admObj = admission.toObject() as unknown as Record<string, unknown>

    if (body.isDraft === true) {
      const prevTest = (admission.test ?? {}) as Record<string, unknown>
      admission.test = {
        ...prevTest,
        ...body,
        status: 'draft',
      }
      admission.markModified('test')
      admission.updatedAt = new Date().toISOString()
      await admission.save()
      await invalidateAdmissionCaches()
      return { admission: admission.toObject(), emailSent: false, isDraft: true }
    }

    const prereq = evaluateTestSchedulingPrerequisites(admObj, config.workflowConfig)
    if (mode === 'schedule' && !prereq.canSchedule) {
      throw new AppError(
        400,
        prereq.blockers.map((b) => b.label).join('; '),
        'PREREQUISITES_NOT_MET',
      )
    }

    if (mode === 'reschedule' && normalizeAdmissionStatus(String(admission.status)) !== 'test_scheduled') {
      throw new AppError(400, 'Only an already scheduled admission test can be rescheduled.')
    }

    const testName = String(body.testName || 'Admission Assessment').trim()
    const testType = String(body.testType || 'written').trim()
    const testDate = String(body.testDate || '').trim()
    const startTime = String(body.startTime || body.testTime || '').trim()
    const endTime = String(body.endTime || '').trim()
    const testMode = String(body.testMode || 'offline').trim().toLowerCase()
    const testCenter = String(body.testCenter || body.venue || '').trim()
    const meetingLink = String(body.meetingLink || body.onlineTestLink || '').trim()
    const evaluatorId = body.evaluatorId ? String(body.evaluatorId).trim() : undefined
    let evaluatorName = String(body.evaluatorName || body.invigilatorName || '').trim()
    const maximumMarks = Number(body.maximumMarks ?? 100)
    const instructions = body.instructions ? String(body.instructions).trim() : undefined
    const remarks = body.remarks ? String(body.remarks).trim() : undefined
    const examSubjects = Array.isArray(body.examSubjects) ? body.examSubjects : []

    if (!testDate || !/^\d{4}-\d{2}-\d{2}/.test(testDate)) {
      throw new AppError(400, 'A valid Test Date is required.')
    }
    if (!startTime) throw new AppError(400, 'Test Start Time is required.')
    if (!endTime) throw new AppError(400, 'Test End Time is required.')
    if (endTime <= startTime) throw new AppError(400, 'Test End Time must be later than Start Time.')
    if (testMode === 'offline' && !testCenter) {
      throw new AppError(400, 'Examination Venue / Room is required for offline tests.')
    }
    if (testMode === 'online' && !meetingLink) {
      throw new AppError(400, 'Online Test Link is required for online tests.')
    }
    if (examSubjects.length === 0) {
      throw new AppError(400, 'At least one Test Subject must be selected.')
    }

    if (evaluatorId && !evaluatorName) {
      const staff = await StaffModel.findOne({ id: evaluatorId, ...tenantFilter }).select('firstName lastName').lean()
      if (staff) evaluatorName = `${staff.firstName} ${staff.lastName}`.trim()
    }
    if (!evaluatorName) throw new AppError(400, 'Assigned Evaluator is required.')
    if (!Number.isFinite(maximumMarks) || maximumMarks <= 0) {
      throw new AppError(400, 'Maximum Marks must be greater than zero.')
    }

    const now = new Date().toISOString()
    const actor = actorLabel(req)
    const prevTest = (admission.test ?? {}) as Record<string, unknown>
    const existingHistory = Array.isArray(prevTest.scheduleHistory) ? [...prevTest.scheduleHistory] : []
    if (mode === 'reschedule' && prevTest.testDate) {
      existingHistory.push({
        testDate: prevTest.testDate,
        startTime: prevTest.startTime,
        endTime: prevTest.endTime,
        testMode: prevTest.testMode,
        testCenter: prevTest.testCenter,
        evaluatorName: prevTest.evaluatorName || prevTest.invigilatorName,
        rescheduledAt: now,
        rescheduledBy: actor,
        reason: body.rescheduleReason || remarks || 'Rescheduled',
      })
    }

    const hallTicketNumber =
      String(prevTest.hallTicketNumber || '') ||
      `HT-${new Date().getFullYear()}-${uuidv4().slice(0, 4).toUpperCase()}`
    const calendarEventId = String(prevTest.calendarEventId || `cal-${uuidv4().slice(0, 8)}`)
    const testId = String(prevTest.testId || `tst-${uuidv4().slice(0, 8)}`)
    const dateOnly = testDate.slice(0, 10)
    const startIso = `${dateOnly}T${startTime}:00`
    const endIso = `${dateOnly}T${endTime}:00`
    const applicantFullName = `${admission.applicantFirstName} ${admission.applicantLastName}`.trim()

    await runWithOptionalTransaction(async (session) => {
      const opt = session ? { session } : undefined

      await CalendarModel.findOneAndUpdate(
        { id: calendarEventId },
        {
          $set: {
            id: calendarEventId,
            tenantId: admission.tenantId,
            schoolId: admission.schoolId,
            title: `Admission Test: ${applicantFullName} (${testName})`,
            description: `Application ${admission.applicationNumber || admission.id} | Mode: ${testMode} | Evaluator: ${evaluatorName}`,
            type: 'exam',
            startDate: startIso,
            endDate: endIso,
            allDay: false,
            location: testMode === 'online' ? meetingLink : testCenter,
            class: admission.applyingForClass,
            color: '#008C95',
            updatedAt: now,
          },
          $setOnInsert: {
            createdAt: now,
          },
        },
        { upsert: true, new: true, ...(session ? { session } : {}) },
      )

      admission.test = {
        ...prevTest,
        testId,
        testName,
        testType,
        testDate: dateOnly,
        startTime,
        endTime,
        testTime: `${startTime} - ${endTime}`,
        testMode,
        testCenter: testMode === 'offline' ? testCenter : '',
        meetingLink: testMode === 'online' ? meetingLink : '',
        hallTicketNumber,
        evaluatorId,
        evaluatorName,
        invigilatorName: evaluatorName,
        maximumMarks,
        instructions,
        remarks,
        examSubjects,
        calendarEventId,
        status: 'scheduled',
        scheduledBy: actor,
        scheduledAt: now,
        scheduleHistory: existingHistory,
      }
      admission.status = 'test_scheduled'
      admission.markModified('test')
      admission.updatedAt = now

      appendTimeline(admission, {
        stage: 'test_scheduled',
        action: mode === 'reschedule' ? 'test_rescheduled' : 'test_scheduled',
        title: mode === 'reschedule' ? `Admission test rescheduled: ${testName}` : `Admission test scheduled: ${testName}`,
        description: `${dateOnly} (${startTime} - ${endTime}, ${testMode}) — Evaluator: ${evaluatorName}`,
        performedBy: actor,
      })

      await admission.save(opt)

      await AuditLogModel.create(
        [
          {
            id: `aud-${uuidv4().slice(0, 8)}`,
            tenantId: admission.tenantId,
            schoolId: admission.schoolId,
            userId: req.user?.sub || 'cre',
            userName: actor,
            action: mode === 'reschedule' ? 'admission.test_rescheduled' : 'admission.test_scheduled',
            module: 'admissions',
            details: `${mode === 'reschedule' ? 'Rescheduled' : 'Scheduled'} ${testName} for ${applicantFullName} on ${dateOnly} ${startTime}-${endTime}`,
            ipAddress: req.ip || '127.0.0.1',
            timestamp: now,
            createdAt: now,
            updatedAt: now,
          },
        ],
        opt,
      )
    })

    const emailError = await notifyTestScheduled(admission.toObject() as unknown as Record<string, unknown>)
    await invalidateAdmissionCaches()
    return {
      admission: admission.toObject(),
      emailSent: !emailError,
      emailError,
    }
  },

  async cancelAdmissionTest(req: AuthRequest, admissionId: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter })
    if (!admission) throw new AppError(404, 'Admission not found')

    if (normalizeAdmissionStatus(String(admission.status)) !== 'test_scheduled') {
      throw new AppError(400, 'No active scheduled test to cancel.')
    }

    const reason = String(body.reason || '').trim()
    if (!reason) throw new AppError(400, 'Cancellation reason is required.')

    const now = new Date().toISOString()
    const actor = actorLabel(req)
    const prevTest = (admission.test ?? {}) as Record<string, unknown>
    const history = Array.isArray(prevTest.scheduleHistory) ? [...prevTest.scheduleHistory] : []
    history.push({
      testDate: prevTest.testDate,
      startTime: prevTest.startTime,
      endTime: prevTest.endTime,
      testMode: prevTest.testMode,
      cancelledAt: now,
      cancelledBy: actor,
      reason,
    })

    if (prevTest.calendarEventId) {
      await CalendarModel.deleteOne({ id: String(prevTest.calendarEventId) })
    }

    admission.test = {
      ...prevTest,
      status: 'cancelled',
      cancelledReason: reason,
      scheduleHistory: history,
    }
    admission.markModified('test')
    admission.status = 'verification'
    admission.updatedAt = now
    appendTimeline(admission, {
      stage: 'verification',
      action: 'test_cancelled',
      title: 'Admission test cancelled',
      description: reason,
      performedBy: actor,
    })

    await admission.save()

    if (admission.parentEmail) {
      await safeSendEmail({
        tenantId: String(admission.tenantId),
        to: admission.parentEmail,
        subject: `Admission Test Cancelled — ${admission.applicantFirstName} ${admission.applicantLastName}`,
        html: `<p>Dear ${admission.parentName || 'Parent'},</p><p>The scheduled admission test on ${prevTest.testDate || ''} has been cancelled.</p><p>Reason: ${reason}</p><p>Our admissions team will coordinate the next schedule shortly.</p>`,
      })
    }

    await invalidateAdmissionCaches()
    return { admission: admission.toObject() }
  },

  async publishTestResults(req: AuthRequest, admissionId: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter })
    if (!admission) throw new AppError(404, 'Admission not found')

    const now = new Date().toISOString()
    const prevTest = (admission.test ?? {}) as Record<string, unknown>
    admission.test = {
      ...prevTest,
      ...(body.test as Record<string, unknown> | undefined),
      attendanceStatus: body.attendanceStatus ?? prevTest.attendanceStatus ?? 'present',
      totalScore: body.totalScore !== undefined ? Number(body.totalScore) : prevTest.totalScore,
      percentage: body.percentage !== undefined ? Number(body.percentage) : prevTest.percentage,
      resultStatus: body.resultStatus ?? prevTest.resultStatus ?? 'passed',
      status: 'completed',
      publishedAt: now,
    }
    admission.markModified('test')
    admission.status = 'test_completed'
    admission.updatedAt = now
    appendTimeline(admission, {
      stage: 'test_completed',
      action: 'test_results_published',
      title: 'Admission test completed & results recorded',
      description: `Result: ${admission.test.resultStatus}${admission.test.percentage !== undefined ? ` (${admission.test.percentage}%)` : ''}`,
      performedBy: actorLabel(req),
    })

    await admission.save()
    await invalidateAdmissionCaches()
    return { admission: admission.toObject() }
  },

  async applyStageAction(req: AuthRequest, admissionId: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id: admissionId, ...tenantFilter })
    if (!admission) throw new AppError(404, 'Admission not found')

    const action = String(body.action || '')
    if (!action) throw new AppError(400, 'action is required')

    if (action === 'submit_application') {
      throw new AppError(
        403,
        'Staff cannot submit an application on behalf of a parent. The parent must submit via the application link.',
        'PARENT_SUBMISSION_ONLY',
      )
    }

    if (STATUS_ACTIONS_REQUIRING_ACCOUNTS.has(action)) {
      await assertAccountsTeam(
        req,
        'Only authorized Accounts Team members can confirm or update fee payments.',
      )
    }

    const patch = (body.patch ?? {}) as Record<string, unknown>
    await assertNoUnauthorizedFinancialFields(
      req,
      patch,
      APPLICATION_FINANCIAL_FIELDS,
      admission.toObject() as unknown as Record<string, unknown>,
    )

    // Route schedule_test & reschedule_test through the atomic validated scheduler
    if (action === 'schedule_test') {
      const testPayload = (patch.test ?? body.patch ?? body) as Record<string, unknown>
      return this.scheduleAdmissionTest(req, admissionId, testPayload, 'schedule')
    }
    if (action === 'reschedule_test') {
      const testPayload = (patch.test ?? body.patch ?? body) as Record<string, unknown>
      return this.scheduleAdmissionTest(req, admissionId, testPayload, 'reschedule')
    }

    const config = await getEffectiveFormConfig(String(admission.tenantId), String(admission.schoolId))
    const isExemptGrade =
      !config.workflowConfig.admissionTestRequired ||
      isGradeTestExempt(admission.applyingForClass, config.workflowConfig.gradesWithoutTest)

    const currentStatus = normalizeAdmissionStatus(String(admission.status))
    const allowed = getAllowedStageActions(currentStatus, {
      registrationFeeRequired: config.workflowConfig.registrationFeeRequired,
      isExemptGrade,
    })

    // Preserve compatibility for existing Frontend actions (`verify_data`, `reject`, `waitlist`, `prepare_merit`, `confirm_fee`, `record_interview`)
    const actionAlias: Record<string, string> = {
      verify_data: 'confirm_verification',
      reject: 'mark_rejected',
      waitlist: 'mark_waitlisted',
      prepare_merit: 'record_evaluation',
      record_interview: 'record_interview_outcome',
      confirm_fee: 'confirm_fee_paid',
    }
    const normalizedAction = actionAlias[action] || action
    if (!allowed.includes(action) && !allowed.includes(normalizedAction)) {
      throw new AppError(400, `Action "${action}" is not allowed for status "${currentStatus}"`)
    }

    if (normalizedAction === 'confirm_verification') {
      const counts = summarizeDocumentCounts(
        buildMergedDocuments(
          config.requiredDocuments,
          admission.documents as IAdmissionDocument[] | undefined,
          admission.documentsReceived as Record<string, unknown> | undefined,
          admission.applyingForClass,
        ),
      )
      if (config.workflowConfig.mandatoryDocumentsRequired && !counts.allMandatoryVerified) {
        throw new AppError(
          400,
          'Please verify all mandatory documents in the Document Verification panel before marking Documents Verified.',
          'MANDATORY_DOCUMENTS_UNVERIFIED',
        )
      }
    }

    const reserved = new Set(['id', '_id', 'tenantId', 'schoolId', 'createdAt'])
    for (const [key, value] of Object.entries(patch)) {
      if (reserved.has(key)) continue
      ;(admission as unknown as Record<string, unknown>)[key] =
        key === 'status' ? normalizeAdmissionStatus(String(value)) : value
      if (key === 'test' || key === 'interview' || key === 'evaluation' || key === 'academicHistory' || key === 'documentsReceived') {
        admission.markModified(key)
      }
    }

    if (action === 'prepare_merit' || normalizedAction === 'record_evaluation') {
      const weights = normalizeMeritCriteria(config.meritCriteria)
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
        (academic * weights.academicWeight +
          testPct * weights.testWeight +
          interviewPct * weights.interviewWeight +
          extra * weights.extracurricularWeight) /
        100
      admission.evaluation = {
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
      admission.status = 'evaluation'
      admission.markModified('evaluation')
    }

    if (normalizedAction === 'skip_test_to_interview') {
      admission.isExemptFromTest = true
      admission.status = 'interview_scheduled'
    }

    if (normalizedAction === 'send_offer' && !String(admission.offerApprovedBy || '').trim()) {
      throw new AppError(400, 'Approver (Principal / Head of Section) is required')
    }

    admission.updatedAt = new Date().toISOString()
    appendTimeline(admission, {
      stage: String(admission.status),
      action: normalizedAction,
      title: `Stage updated: ${String(admission.status).replace(/_/g, ' ')}`,
      performedBy: actorLabel(req),
    })

    await admission.save()

    let emailError: string | undefined
    let emailSent = false
    const admissionData = admission.toObject() as unknown as Record<string, unknown>

    if (normalizedAction === 'schedule_interview') {
      emailError = await notifyInterviewScheduled(admissionData)
      emailSent = !emailError
    } else if (normalizedAction === 'send_offer') {
      const via = String(admission.offerSentVia || patch.offerSentVia || 'email')
      if (via === 'email') {
        emailError = await sendOfferLetterEmail(admissionData)
        emailSent = !emailError
      }
    } else if (action === 'prepare_merit' || normalizedAction === 'record_evaluation') {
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
}
