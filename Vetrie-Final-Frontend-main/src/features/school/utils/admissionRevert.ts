import type { Admission, AdmissionStatus } from '../types/admission'
import {
  ADMISSION_PIPELINE,
  ADMISSION_STATUS_LABELS,
  normalizeAdmissionStatus,
} from '../types/admission'

/** Human-readable data groups removed when leaving a stage */
const STAGE_DATA_REMOVED: Partial<Record<AdmissionStatus, string[]>> = {
  enquiry_contacted: ['Contact log entries', 'Last contact date & response', 'Follow-up date'],
  enquiry_interested: ['Interest status updates'],
  counselling: ['Counselling session details', 'Topics discussed', 'Counsellor notes'],
  campus_visit: ['Campus visit date, time & type', 'Visit attendees & notes'],
  registration: ['Registration fee payment details'],
  application_issued: ['Application number', 'Application issue date & channel', 'Registration fee confirmation'],
  application_submitted: ['Application submission date', 'Documents received checklist'],
  verification: ['Document verification status', 'Eligibility check results', 'Verifier notes'],
  test_scheduled: ['Test schedule', 'Hall ticket', 'Exam subjects & allocations', 'Test center details'],
  test_completed: ['Test attendance', 'Subject-wise scores', 'Total score & result'],
  interview_scheduled: ['Interview schedule', 'Panel assignment', 'Venue / meeting link'],
  interview_completed: ['Interview assessment scores', 'Panel remarks & recommendation'],
  evaluation: ['Merit evaluation & weightage scores'],
  offer_sent: ['Offer letter details', 'Offer sent date & channel'],
  fee_pending: ['Fee payment records', 'Class / section allocation', 'Enrollment date (pre-enroll)'],
  enrolled: ['Enrollment number', 'Linked student & parent records', 'Roll number'],
}

export function getRevertConfirmationPhrase(targetStatus: AdmissionStatus): string {
  return `revert to ${ADMISSION_STATUS_LABELS[targetStatus]}`
}

export function getRevertableStages(status: AdmissionStatus): AdmissionStatus[] {
  const normalized = normalizeAdmissionStatus(status)
  if (normalized === 'waitlisted') return ['evaluation']
  const currentIndex = ADMISSION_PIPELINE.indexOf(normalized)
  if (currentIndex <= 0) return []
  return [...ADMISSION_PIPELINE.slice(0, currentIndex)].reverse()
}

export function getDataRemovedByRevert(
  currentStatus: AdmissionStatus,
  targetStatus: AdmissionStatus,
): string[] {
  const current = normalizeAdmissionStatus(currentStatus)
  const target = normalizeAdmissionStatus(targetStatus)

  if (current === 'waitlisted' && target === 'evaluation') {
    return ['Waitlist status']
  }

  const currentIndex = ADMISSION_PIPELINE.indexOf(current)
  const targetIndex = ADMISSION_PIPELINE.indexOf(target)
  if (currentIndex < 0 || targetIndex < 0 || targetIndex >= currentIndex) return []

  const removed: string[] = []
  for (let i = targetIndex + 1; i <= currentIndex; i++) {
    const stage = ADMISSION_PIPELINE[i]
    const labels = STAGE_DATA_REMOVED[stage]
    if (labels) removed.push(...labels)
  }
  return [...new Set(removed)]
}

function stripTestScores(test: NonNullable<Admission['test']>): NonNullable<Admission['test']> {
  return {
    testId: test.testId,
    testDate: test.testDate,
    testTime: test.testTime,
    testMode: test.testMode,
    testCenter: test.testCenter,
    hallTicketNumber: test.hallTicketNumber,
    invigilatorName: test.invigilatorName,
    examSubjects: test.examSubjects?.map((s) => ({
      name: s.name,
      maxMarks: s.maxMarks,
      isCustom: s.isCustom,
    })),
  }
}

function clearFromStageIndex(patch: Record<string, unknown>, stageIndex: number, admission: Admission) {
  const stage = ADMISSION_PIPELINE[stageIndex]
  switch (stage) {
    case 'enquiry_contacted':
      patch.contactLog = null
      patch.lastContactedAt = null
      patch.lastContactMethod = null
      patch.lastContactResponse = null
      patch.followUpDate = null
      break
    case 'enquiry_interested':
      break
    case 'counselling':
      patch.counselling = null
      break
    case 'campus_visit':
      patch.campusVisitDate = null
      patch.campusVisitTime = null
      patch.campusVisitType = null
      patch.campusVisitAttendees = null
      patch.campusVisitNotes = null
      patch.campusVisitCompleted = null
      break
    case 'registration':
      patch.registrationFeeAmount = null
      patch.registrationFeeDate = null
      patch.registrationFeeMode = null
      patch.registrationFeeReference = null
      patch.registrationFeeConfirmed = null
      break
    case 'application_issued':
      patch.registrationFeeConfirmed = null
      patch.registrationFeeConfirmedBy = null
      patch.applicationNumber = null
      patch.applicationIssuedAt = null
      patch.applicationIssuedVia = null
      patch.applicationDeadline = null
      patch.applicationLinkShared = null
      break
    case 'application_submitted':
      patch.applicationSubmittedAt = null
      patch.documentsReceived = null
      patch.applicationAcknowledged = null
      break
    case 'verification':
      patch.verificationStatus = null
      patch.verifiedAt = null
      patch.verifiedBy = null
      patch.verification = null
      patch.eligibility = null
      break
    case 'test_scheduled':
      patch.test = null
      break
    case 'test_completed':
      if (admission.test) {
        patch.test = stripTestScores(admission.test)
      }
      break
    case 'interview_scheduled':
      patch.interviewDate = null
      patch.interview = null
      break
    case 'interview_completed':
      patch.interview = admission.interview
        ? {
            interviewId: admission.interview.interviewId,
            interviewDate: admission.interview.interviewDate,
            interviewTime: admission.interview.interviewTime,
            interviewPanel: admission.interview.interviewPanel,
            interviewMode: admission.interview.interviewMode,
            venueOrLink: admission.interview.venueOrLink,
          }
        : null
      break
    case 'evaluation':
      patch.evaluation = null
      break
    case 'offer_sent':
      patch.offerSentAt = null
      patch.offerApprovedBy = null
      patch.offerSentVia = null
      patch.offerLetterNotes = null
      break
    case 'fee_pending':
      patch.feePaymentStatus = null
      patch.feeAmount = null
      patch.feePaidDate = null
      patch.feePaymentMode = null
      patch.feePaymentReference = null
      patch.feeConfirmedBy = null
      patch.allocatedClass = null
      patch.allocatedSection = null
      patch.allocatedBatch = null
      patch.enrollmentDate = null
      break
    case 'enrolled':
      patch.enrollmentNumber = null
      patch.enrolledStudentId = null
      patch.enrolledParentId = null
      patch.rollNumber = null
      break
    default:
      break
  }
}

export function buildAdmissionRevertPatch(
  admission: Admission,
  targetStatus: AdmissionStatus,
): Partial<Admission> {
  const current = normalizeAdmissionStatus(admission.status)
  const target = normalizeAdmissionStatus(targetStatus)

  if (current === 'waitlisted' && target === 'evaluation') {
    return { status: 'evaluation' }
  }

  const targetIndex = ADMISSION_PIPELINE.indexOf(target)
  const currentIndex = ADMISSION_PIPELINE.indexOf(current)

  if (targetIndex < 0 || currentIndex < 0 || targetIndex >= currentIndex) {
    throw new Error('Cannot revert to this stage')
  }

  const patch: Record<string, unknown> = { status: target }

  for (let i = currentIndex; i > targetIndex; i--) {
    clearFromStageIndex(patch, i, admission)
  }

  return patch as Partial<Admission>
}

export function canRevertAdmission(status: AdmissionStatus): boolean {
  return getRevertableStages(status).length > 0
}
