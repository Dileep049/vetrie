export const CANONICAL_ADMISSION_STAGES = [
  'enquiry_new',
  'enquiry_contacted',
  'enquiry_interested',
  'counselling',
  'campus_visit',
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
  'enrolled',
] as const

export type CanonicalAdmissionStage =
  | (typeof CANONICAL_ADMISSION_STAGES)[number]
  | 'waitlisted'
  | 'rejected'
  | 'withdrawn'

const STATUS_ALIASES: Record<string, CanonicalAdmissionStage> = {
  enquiry_new: 'enquiry_new',
  new_enquiry: 'enquiry_new',
  new: 'enquiry_new',
  pending: 'enquiry_new',
  enquiry_contacted: 'enquiry_contacted',
  contacted: 'enquiry_contacted',
  enquiry_interested: 'enquiry_interested',
  interested: 'enquiry_interested',
  counselling: 'counselling',
  counseling: 'counselling',
  campus_visit: 'campus_visit',
  campus_visit_scheduled: 'campus_visit',
  registration: 'registration',
  registration_fee: 'registration',
  application_issued: 'application_issued',
  application_link_sent: 'application_issued',
  application_in_progress: 'application_in_progress',
  draft: 'application_in_progress',
  application_submitted: 'application_submitted',
  submitted: 'application_submitted',
  under_review: 'application_submitted',
  verification: 'verification',
  documents_verified: 'verification',
  verified: 'verification',
  test_scheduled: 'test_scheduled',
  testscheduled: 'test_scheduled',
  test_completed: 'test_completed',
  testcompleted: 'test_completed',
  interview_scheduled: 'interview_scheduled',
  interviewscheduled: 'interview_scheduled',
  interview_completed: 'interview_completed',
  interviewcompleted: 'interview_completed',
  evaluation: 'evaluation',
  evaluated: 'evaluation',
  offer_sent: 'offer_sent',
  approved: 'offer_sent',
  fee_pending: 'fee_pending',
  offer_accepted: 'fee_pending',
  enrolled: 'enrolled',
  waitlisted: 'waitlisted',
  rejected: 'rejected',
  withdrawn: 'withdrawn',
}

export function normalizeAdmissionStatus(raw?: string | null): CanonicalAdmissionStage {
  const cleaned = String(raw || 'enquiry_new')
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[\s\-]+/g, '_')
    .toLowerCase()
  return STATUS_ALIASES[cleaned] ?? 'enquiry_new'
}

export interface WorkflowRulesLike {
  registrationFeeRequired?: boolean
  mandatoryDocumentsRequired?: boolean
  admissionTestRequired?: boolean
  gradesWithoutTest?: string[]
}

export interface TestPrerequisiteCheckResult {
  canSchedule: boolean
  isExemptGrade: boolean
  blockers: Array<{ code: string; label: string; resolved: boolean }>
}

export function isGradeTestExempt(
  applyingForClass?: string | null,
  gradesWithoutTest: string[] = [],
): boolean {
  const klass = String(applyingForClass || '').trim().toLowerCase()
  if (!klass || !gradesWithoutTest.length) return false
  return gradesWithoutTest.some((g) => String(g || '').trim().toLowerCase() === klass)
}

export function evaluateTestSchedulingPrerequisites(
  admission: Record<string, unknown>,
  rules: WorkflowRulesLike = {},
): TestPrerequisiteCheckResult {
  const status = normalizeAdmissionStatus(String(admission.status || ''))
  const registrationFeeRequired = rules.registrationFeeRequired !== false
  const mandatoryDocumentsRequired = rules.mandatoryDocumentsRequired !== false
  const admissionTestRequired = rules.admissionTestRequired !== false
  const isExemptGrade =
    !admissionTestRequired ||
    isGradeTestExempt(String(admission.applyingForClass || ''), rules.gradesWithoutTest || [])

  const feeConfirmed = Boolean(admission.registrationFeeConfirmed)
  const applicationSubmitted = Boolean(admission.applicationSubmittedAt) || [
    'application_submitted',
    'verification',
    'test_scheduled',
    'test_completed',
    'interview_scheduled',
    'interview_completed',
    'evaluation',
    'offer_sent',
    'fee_pending',
    'enrolled',
  ].includes(status)

  const docsVerified =
    admission.verificationStatus === 'verified' ||
    Boolean((admission.documentsVerificationMeta as Record<string, unknown> | undefined)?.allMandatoryVerified)

  const testObj = (admission.test ?? {}) as Record<string, unknown>
  const alreadyHasActiveTest =
    status === 'test_scheduled' &&
    Boolean(testObj.testDate) &&
    String(testObj.status || 'scheduled') === 'scheduled'

  const blockers: Array<{ code: string; label: string; resolved: boolean }> = []

  if (['rejected', 'withdrawn', 'enrolled'].includes(status)) {
    blockers.push({
      code: 'TERMINAL_STATUS',
      label: `Admission is already in ${status.replace(/_/g, ' ')} status`,
      resolved: false,
    })
  }

  if (alreadyHasActiveTest) {
    blockers.push({
      code: 'DUPLICATE_ACTIVE_TEST',
      label: 'An active admission test is already scheduled. Use Reschedule or Cancel first.',
      resolved: false,
    })
  }

  if (registrationFeeRequired) {
    blockers.push({
      code: 'REGISTRATION_FEE',
      label: 'Registration Fee must be confirmed by Accounts Team',
      resolved: feeConfirmed,
    })
  }

  blockers.push({
    code: 'APPLICATION_SUBMITTED',
    label: 'Application must be submitted by parent',
    resolved: applicationSubmitted,
  })

  if (mandatoryDocumentsRequired) {
    blockers.push({
      code: 'DOCUMENTS_VERIFIED',
      label: 'All mandatory documents must be verified by CRE',
      resolved: docsVerified,
    })
  }

  if (isExemptGrade) {
    blockers.push({
      code: 'GRADE_TEST_EXEMPT',
      label: 'No Admission Test Required for This Grade',
      resolved: false,
    })
  }

  const canSchedule = blockers.every((b) => b.resolved)
  return {
    canSchedule,
    isExemptGrade,
    blockers: blockers.filter((b) => !b.resolved),
  }
}

export function getAllowedStageActions(
  statusInput: string,
  options?: {
    registrationFeeRequired?: boolean
    isExemptGrade?: boolean
  },
): string[] {
  const status = normalizeAdmissionStatus(statusInput)
  switch (status) {
    case 'enquiry_new':
      return ['log_contact', 'mark_interested', 'assign_counsellor', 'mark_rejected', 'mark_withdrawn']
    case 'enquiry_contacted':
      return ['log_contact', 'mark_interested', 'start_counselling', 'schedule_campus_visit', 'mark_rejected', 'mark_withdrawn']
    case 'enquiry_interested':
      return ['log_contact', 'start_counselling', 'schedule_campus_visit', 'mark_fee_pending', 'preview_application', 'mark_rejected', 'mark_withdrawn']
    case 'counselling':
      return ['log_contact', 'schedule_campus_visit', 'mark_fee_pending', 'preview_application', 'mark_rejected', 'mark_withdrawn']
    case 'campus_visit':
      return ['log_campus_visit', 'mark_fee_pending', 'preview_application', 'mark_rejected', 'mark_withdrawn']
    case 'registration':
      return ['record_registration_fee', 'confirm_fee', 'preview_application', 'send_application_link', 'mark_rejected', 'mark_withdrawn']
    case 'application_issued':
    case 'application_in_progress':
      return ['preview_application', 'send_application_link', 'mark_rejected', 'mark_withdrawn']
    case 'application_submitted':
      return ['verify_documents', 'confirm_verification', 'mark_rejected', 'mark_withdrawn']
    case 'verification':
      return options?.isExemptGrade
        ? ['skip_test_to_interview', 'schedule_interview', 'record_evaluation', 'mark_rejected', 'mark_withdrawn']
        : ['schedule_test', 'mark_rejected', 'mark_withdrawn']
    case 'test_scheduled':
      return ['reschedule_test', 'cancel_test', 'record_test_scores', 'mark_rejected', 'mark_withdrawn']
    case 'test_completed':
      return ['publish_test_results', 'schedule_interview', 'record_evaluation', 'mark_rejected', 'mark_withdrawn']
    case 'interview_scheduled':
      return ['record_interview_outcome', 'mark_rejected', 'mark_withdrawn']
    case 'interview_completed':
      return ['record_evaluation', 'mark_rejected', 'mark_withdrawn']
    case 'evaluation':
      return ['send_offer', 'mark_waitlisted', 'mark_rejected']
    case 'waitlisted':
      return ['send_offer', 'mark_rejected', 'mark_withdrawn']
    case 'offer_sent':
      return ['accept_offer_fee_pending', 'confirm_fee_paid', 'mark_withdrawn']
    case 'fee_pending':
      return ['confirm_fee_paid', 'mark_withdrawn']
    default:
      return []
  }
}
