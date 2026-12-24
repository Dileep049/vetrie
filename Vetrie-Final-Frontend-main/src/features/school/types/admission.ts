/** PDF §9 MIS statuses + flowchart stages (enquiry → enrollment) */
export type AdmissionStatus =
  | 'enquiry_new'
  | 'enquiry_contacted'
  | 'enquiry_interested'
  | 'counselling'
  | 'campus_visit'
  | 'registration'
  | 'application_issued'
  | 'application_in_progress'
  | 'application_submitted'
  | 'verification'
  | 'test_scheduled'
  | 'test_completed'
  | 'interview_scheduled'
  | 'interview_completed'
  | 'evaluation'
  | 'offer_sent'
  | 'fee_pending'
  | 'enrolled'
  | 'waitlisted'
  | 'rejected'
  | 'closed'
  | 'withdrawn'
  // legacy aliases kept for existing DB docs until reseed
  | 'pending'
  | 'under_review'
  | 'approved'

export type AdmissionSource =
  | 'website'
  | 'walk_in'
  | 'phone'
  | 'social'
  | 'fair'
  | 'referral'
  | 'email'
  | 'whatsapp'
  | 'campaign'
  | 'online'

export type VerificationStatus = 'pending' | 'verified' | 'pending_clarification' | 'rejected' | 'incomplete'
export type FeePaymentStatus = 'pending' | 'partial' | 'paid'
export type TestMode = 'online' | 'offline' | 'hybrid'
export type InterviewMode = 'online' | 'offline'
export type RecommendationStatus = 'selected' | 'waitlisted' | 'rejected' | 'reinterview'
export type ContactMethod = 'phone' | 'whatsapp' | 'email' | 'in_person' | 'sms'
export type ContactResponse =
  | 'interested'
  | 'not_interested'
  | 'callback_requested'
  | 'no_answer'
  | 'wrong_number'
  | 'follow_up_pending'
export type CounsellingMethod = 'in_person' | 'virtual' | 'telephonic' | 'group_orientation'
export type DocumentChecklistItem =
  | 'photograph'
  | 'academic_records'
  | 'transfer_certificate'
  | 'identity_proof'
  | 'address_proof'
  | 'birth_certificate'

export interface ContactLogEntry {
  contactedAt: string
  method: ContactMethod
  contactedBy?: string
  response: ContactResponse
  notes?: string
  nextFollowUpDate?: string
}

export interface CounsellingRecord {
  method?: CounsellingMethod
  counselledAt?: string
  counsellorAssigned?: string
  topicsDiscussed?: string[]
  feeStructureShared?: boolean
  brochureShared?: boolean
  scholarshipDiscussed?: boolean
  hostelDiscussed?: boolean
  transportDiscussed?: boolean
  timelineClarified?: boolean
  parentIntent?: 'ready' | 'considering' | 'not_ready'
  notes?: string
}

export interface DocumentChecklist {
  photograph?: boolean
  academicRecords?: boolean
  transferCertificate?: boolean
  identityProof?: boolean
  addressProof?: boolean
  birthCertificate?: boolean
}

export interface VerificationRecord {
  status?: VerificationStatus
  verifiedAt?: string
  verifiedBy?: string
  marksheetsVerified?: boolean
  identityVerified?: boolean
  eligibilityVerified?: boolean
  documentsComplete?: boolean
  discrepancies?: string
  academicSubjectsEntered?: string
  notes?: string
}

export interface EligibilityRecord {
  meetsAcademicMarks?: boolean
  meetsSubjectRequirements?: boolean
  meetsAgeCriteria?: boolean
  entranceEligible?: boolean
  languageProficiencyOk?: boolean
  result?: 'eligible' | 'rejected'
  notes?: string
}

export interface AdmissionParents {
  parent1Name: string
  parent1Mobile: string
  parent1Email?: string
  parent1Qualification?: string
  parent1Occupation?: string
  parent1AnnualIncome?: number
  parent2Name?: string
  parent2Mobile?: string
  parent2Email?: string
  parent2Qualification?: string
  parent2Occupation?: string
  parent2AnnualIncome?: number
  guardianName?: string
  guardianRelationship?: string
  guardianMobile?: string
}

export interface AdmissionAcademicHistory {
  previousInstitution?: string
  previousSchoolId?: string
  previousSchoolLocality?: string
  previousBoard?: string
  previousBoardOther?: string
  notPreviouslyEnrolled?: boolean
  previousClassCompleted?: string
  boardUniversity?: string
  yearOfGraduation?: string
  qualification?: string
  percentageCgpa?: string
  mediumOfInstruction?: string
  transferCertificateNumber?: string
}

export interface LocationOption {
  id: string
  code: string
  name: string
  flag?: string
  countryCode?: string
  countryName?: string
  stateCode?: string
  stateName?: string
  type?: string | null
  isCustom: boolean
  scope: 'global' | 'organization'
  approvalStatus?: string
}

export interface PreviousSchoolRecord {
  id: string
  tenantId: string
  schoolId: string
  name: string
  country: string
  countryCode?: string
  state?: string
  stateCode?: string
  city: string
  cityId?: string
  locality?: string
  board?: string
  boards: string[]
  campuses?: Array<{ id: string; name: string; locality?: string; city?: string }>
  scope: 'organization' | 'global'
  verificationStatus: 'verified' | 'pending_verification' | 'rejected'
  isVerified: boolean
  source: 'directory' | 'admin' | 'user_submitted'
}

export interface EnquiryAcademicYearOption {
  id: string
  label: string
  start?: string
  end?: string
  status: string
  isCurrent: boolean
  isHistorical: boolean
}

export interface EnquiryClassOption {
  id: string
  name: string
  gradeLabel: string
  academicYear: string
  academicYearId?: string
  order: number
  isHistorical: boolean
}

export interface EnquiryBoardOption {
  id: string
  label: string
  code?: string
}

export interface EnquiryFormOptions {
  academicYears: EnquiryAcademicYearOption[]
  defaultAcademicYear: string
  selectedAcademicYear: string
  classes: EnquiryClassOption[]
  boards: EnquiryBoardOption[]
}

export interface TestExamSubject {
  name: string
  maxMarks?: number
  score?: number
  isCustom?: boolean
}

export const DEFAULT_TEST_SUBJECTS = [
  'Mathematics',
  'English',
  'Science',
  'Logical Reasoning',
  'General Knowledge',
  'Hindi',
  'Social Studies',
] as const

export interface AdmissionTestRecord {
  testId?: string
  testDate?: string
  testTime?: string
  testMode?: TestMode
  testCenter?: string
  hallTicketNumber?: string
  invigilatorName?: string
  /** Subjects selected by CRE when scheduling the test */
  examSubjects?: TestExamSubject[]
  attendanceStatus?: 'present' | 'absent'
  mathematicsScore?: number
  scienceScore?: number
  englishScore?: number
  logicalReasoningScore?: number
  generalKnowledgeScore?: number
  totalScore?: number
  percentage?: number
  rank?: number
  resultStatus?: 'pass' | 'fail' | 'absent'
}

export interface AdmissionInterviewRecord {
  interviewId?: string
  interviewDate?: string
  interviewTime?: string
  interviewPanel?: string
  interviewerEmail?: string
  interviewMode?: InterviewMode
  venueOrLink?: string
  communicationSkills?: number
  subjectKnowledge?: number
  confidenceLevel?: number
  analyticalSkills?: number
  attitudeDiscipline?: number
  careerClarity?: number
  cocurricular?: number
  parentInteraction?: number
  overallImpression?: number
  panelRemarks?: string
  meetingNotes?: string
  strengths?: string
  areasForImprovement?: string
  scholarshipRecommendation?: boolean
  finalScore?: number
  recommendationStatus?: RecommendationStatus
}

export interface AdmissionEvaluation {
  academicWeight?: number
  testWeight?: number
  interviewWeight?: number
  extracurricularWeight?: number
  academicScore?: number
  testScore?: number
  interviewScore?: number
  extracurricularScore?: number
  totalMeritScore?: number
  meritRank?: number
}

export interface Admission {
  id: string
  tenantId: string
  schoolId: string

  /** Enquiry ID (ENQ-…) or Application Number (APP-…) */
  enquiryId: string
  applicationNumber?: string
  familyId?: string

  applicantFirstName: string
  applicantLastName: string
  dateOfBirth: string
  gender: 'male' | 'female' | 'other'
  applyingForClass: string
  preferredAcademicYear?: string
  currentCity?: string
  state?: string
  country?: string
  countryCode?: string
  stateCode?: string
  cityId?: string
  bloodGroup?: string
  nationality?: string
  religion?: string
  aadhaarNumber?: string
  motherTongue?: string
  identificationMarks?: string

  /** @deprecated use parents.parent1* — kept for UI list columns */
  parentName: string
  parentEmail: string
  parentPhone: string
  parents?: AdmissionParents

  permanentAddress?: string
  currentAddress?: string
  address?: string
  city?: string
  pincode?: string

  academicHistory?: AdmissionAcademicHistory
  hostelRequired?: boolean
  transportRequired?: boolean

  status: AdmissionStatus
  source: AdmissionSource
  campaignName?: string
  referralName?: string

  counsellorAssigned?: string
  followUpDate?: string
  creAssigned?: string
  crmReviewer?: string

  /** Communication history (PDF Stage 2) */
  contactLog?: ContactLogEntry[]
  lastContactedAt?: string
  lastContactMethod?: ContactMethod
  lastContactResponse?: ContactResponse

  counselling?: CounsellingRecord

  campusVisitDate?: string
  campusVisitTime?: string
  campusVisitType?: 'group' | 'individual'
  campusVisitAttendees?: string
  campusVisitNotes?: string
  campusVisitCompleted?: boolean
  campusTourId?: string

  registrationFeeAmount?: number
  registrationFeeDate?: string
  registrationFeeMode?: string
  registrationFeeReference?: string
  registrationFeeRemarks?: string
  registrationFeeRecordedBy?: string
  registrationFeeConfirmed?: boolean
  registrationFeeConfirmedBy?: string

  applicationIssuedAt?: string
  applicationIssuedVia?: 'email' | 'whatsapp' | 'print' | 'link'
  applicationDeadline?: string
  applicationLinkShared?: boolean
  applicationToken?: string
  applicationTokenExpiresAt?: string
  applicationLinkSentAt?: string
  applicationLinkSentBy?: string
  applicationPreviewReconfirmed?: boolean
  applicationPreviewReconfirmedAt?: string
  applicationPreviewReconfirmedBy?: string
  applicationFormData?: Record<string, unknown>
  applicationDraftData?: Record<string, unknown>
  applicationSubmittedAt?: string
  applicationSubmittedBy?: string
  documentsReceived?: DocumentChecklist
  documents?: AdmissionDocumentRecord[]
  documentsVerificationMeta?: {
    allMandatoryVerified?: boolean
    confirmedBy?: string
    confirmedAt?: string
    remarks?: string
  }
  applicationAcknowledged?: boolean

  verificationStatus?: VerificationStatus
  verifiedAt?: string
  verifiedBy?: string
  verification?: VerificationRecord
  eligibility?: EligibilityRecord
  isExemptFromTest?: boolean

  test?: AdmissionTestRecord & {
    testName?: string
    testType?: string
    startTime?: string
    endTime?: string
    meetingLink?: string
    evaluatorId?: string
    evaluatorName?: string
    maximumMarks?: number
    instructions?: string
    remarks?: string
    calendarEventId?: string
    status?: string
    publishedAt?: string
    scheduleHistory?: Array<Record<string, unknown>>
  }
  admissionTimeline?: AdmissionTimelineEntry[]
  interview?: AdmissionInterviewRecord
  /** Flat field still used by older UI */
  interviewDate?: string

  evaluation?: AdmissionEvaluation
  offerSentAt?: string
  offerApprovedBy?: string
  offerSentVia?: 'email' | 'whatsapp' | 'print'
  offerLetterNotes?: string

  feePaymentStatus?: FeePaymentStatus
  feeAmount?: number
  feePaidDate?: string
  feePaymentMode?: string
  feePaymentReference?: string
  feeConfirmedBy?: string

  enrollmentNumber?: string
  enrollmentDate?: string
  allocatedClass?: string
  allocatedSection?: string
  allocatedBatch?: string
  rollNumber?: string

  notes?: string
  remarks?: string
  enrolledStudentId?: string
  enrolledParentId?: string

  createdAt: string
  updatedAt: string
}

export interface AdmissionDocumentVersion {
  version: number
  fileName?: string
  fileUrl?: string
  mimeType?: string
  sizeBytes?: number
  uploadedAt?: string
  uploadedByRole?: string
  verificationStatus?: string
  rejectionReason?: string
}

export interface AdmissionDocumentRecord {
  key: string
  label: string
  required: boolean
  fileName?: string
  fileUrl?: string
  hasFile?: boolean
  mimeType?: string
  sizeBytes?: number
  uploadedAt?: string
  uploadedByRole?: string
  receiptStatus?: 'not_uploaded' | 'received'
  verificationStatus:
    | 'not_uploaded'
    | 'received'
    | 'pending_verification'
    | 'verified'
    | 'rejected'
    | 'reupload_requested'
    | 'resubmitted'
  rejectionReason?: string
  correctionInstructions?: string
  verifiedBy?: string
  verifiedAt?: string
  remarks?: string
  versions?: AdmissionDocumentVersion[]
}

export interface AdmissionDocumentCounts {
  totalCount: number
  requiredCount: number
  receivedCount: number
  verifiedCount: number
  pendingVerificationCount: number
  rejectedCount: number
  missingCount: number
  allMandatoryVerified: boolean
}

export interface AdmissionTimelineEntry {
  id: string
  stage?: string
  action: string
  title: string
  description?: string
  performedBy?: string
  performedAt: string
  metadata?: Record<string, unknown>
}

export interface SchoolEntityStats {
  totalStudents: number
  activeStudents: number
  totalStaff: number
  activeStaff: number
  totalParents: number
  pendingAdmissions: number
  uniqueFamilies?: number
}

/** Normalize legacy statuses stored before the PDF pipeline redesign */
export function normalizeAdmissionStatus(status: AdmissionStatus): AdmissionStatus {
  switch (status) {
    case 'pending':
      return 'enquiry_new'
    case 'under_review':
      return 'verification'
    case 'approved':
      return 'offer_sent'
    default:
      return status
  }
}

export const ADMISSION_STATUS_LABELS: Record<AdmissionStatus, string> = {
  enquiry_new: 'New Enquiry',
  enquiry_contacted: 'Contacted',
  enquiry_interested: 'Interested',
  counselling: 'Counselling',
  campus_visit: 'Campus Visit',
  registration: 'Registration Fee',
  application_issued: 'Application Link Sent',
  application_in_progress: 'Application In Progress',
  application_submitted: 'Application Submitted',
  verification: 'Documents Verified',
  test_scheduled: 'Test Scheduled',
  test_completed: 'Test Completed',
  interview_scheduled: 'Interview Scheduled',
  interview_completed: 'Interview Completed',
  evaluation: 'Evaluation & Merit',
  offer_sent: 'Offer Sent',
  fee_pending: 'Fee Payment',
  enrolled: 'Enrolled',
  waitlisted: 'Waitlisted',
  rejected: 'Rejected',
  closed: 'Closed',
  withdrawn: 'Withdrawn',
  pending: 'New Enquiry',
  under_review: 'Data Verification',
  approved: 'Offer Sent',
}

/** Ordered primary funnel stages (excluding terminal outcomes) */
export const ADMISSION_PIPELINE: AdmissionStatus[] = [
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
]

export type StageAction =
  | 'contact'
  | 'mark_interested'
  | 'approve_enquiry'
  | 'reject'
  | 'start_counselling'
  | 'schedule_campus_visit'
  | 'record_registration_fee'
  | 'confirm_registration_fee'
  | 'send_application_link'
  | 'issue_application'
  | 'verify_data'
  | 'schedule_test'
  | 'reschedule_test'
  | 'cancel_test'
  | 'record_test_scores'
  | 'skip_test_to_interview'
  | 'schedule_interview'
  | 'record_interview'
  | 'prepare_merit'
  | 'send_offer'
  | 'waitlist'
  | 'mark_fee_pending'
  | 'confirm_fee'
  | 'enroll'
  | 'close'

export const STAGE_ACTION_LABELS: Record<StageAction, string> = {
  contact: 'Log Contact',
  mark_interested: 'Mark Interested',
  approve_enquiry: 'Take Ownership',
  reject: 'Reject',
  start_counselling: 'Record Counselling',
  schedule_campus_visit: 'Campus Visit',
  record_registration_fee: 'Registration Fee',
  confirm_registration_fee: 'Registration Fee',
  send_application_link: 'Review & Send App Link',
  issue_application: 'Issue Application',
  verify_data: 'Verify Documents',
  schedule_test: 'Schedule Admission Test',
  reschedule_test: 'Reschedule Test',
  cancel_test: 'Cancel Test',
  record_test_scores: 'Enter Test Results',
  skip_test_to_interview: 'Schedule Interview',
  schedule_interview: 'Schedule Interview',
  record_interview: 'Record Interview',
  prepare_merit: 'Prepare Merit',
  send_offer: 'Send Offer',
  waitlist: 'Waitlist',
  mark_fee_pending: 'Await Fee Payment',
  confirm_fee: 'Confirm Fee & Enroll',
  enroll: 'Enroll',
  close: 'Close',
}

export function getStageActions(status: AdmissionStatus): StageAction[] {
  const s = normalizeAdmissionStatus(status)
  switch (s) {
    case 'enquiry_new':
      return ['contact', 'approve_enquiry', 'reject']
    case 'enquiry_contacted':
      return ['mark_interested', 'approve_enquiry', 'reject']
    case 'enquiry_interested':
      return ['start_counselling', 'schedule_campus_visit', 'reject']
    case 'counselling':
      return ['schedule_campus_visit', 'record_registration_fee']
    case 'campus_visit':
      return ['schedule_campus_visit', 'record_registration_fee']
    case 'registration':
      return ['confirm_registration_fee', 'send_application_link']
    case 'application_issued':
    case 'application_in_progress':
      return ['send_application_link']
    case 'application_submitted':
      return ['verify_data', 'reject']
    case 'verification':
      return ['schedule_test', 'reject']
    case 'test_scheduled':
      return ['reschedule_test', 'cancel_test', 'record_test_scores']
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
    default:
      return []
  }
}
