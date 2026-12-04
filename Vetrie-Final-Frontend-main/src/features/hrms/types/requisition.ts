export type HrRequisitionStatus =
  | 'hod_raised'
  | 'principal_review'
  | 'hr_initiated'
  | 'job_posted'
  | 'screening'
  | 'interview'
  | 'final_selection'
  | 'offer_released'
  | 'offer_accepted'
  | 'onboarding'
  | 'hired'
  /** @deprecated Moved to Staff lifecycle */
  | 'induction'
  | 'appraisal'
  | 'lifecycle'
  | 'exit_initiated'
  | 'fnf_settlement'
  | 'exit_closed'
  | 'rejected'
  | 'on_hold'
  | 'withdrawn'

export type HrCandidateSource = 'website' | 'walk_in' | 'referral' | 'agency' | 'internal'
export type HrInterviewType = 'demo_class' | 'hod' | 'demo_and_hod' | 'hr' | 'management'

export interface HrCandidateDocCheck {
  key: string
  label: string
  status: 'pending' | 'received' | 'verified' | 'rejected'
  url?: string
  notes?: string
}

export interface HrCandidate {
  id: string
  name: string
  phone?: string
  email?: string
  source?: HrCandidateSource
  screeningNotes?: string
  shortlisted?: boolean
  interviewType?: HrInterviewType
  interviewDate?: string
  interviewNotes?: string
  interviewScore?: number
  selected?: boolean
  coverNote?: string
  yearsOfExperience?: number
  highestQualification?: string
  expectedCtc?: number
  resumeUrl?: string
  documentChecklist?: HrCandidateDocCheck[]
  appliedAt?: string
}

export interface HrActionHistoryEntry {
  id: string
  action: string
  fromStatus: string
  toStatus: string
  actorId?: string
  actorName?: string
  comment?: string
  at: string
}

export interface HrOnboardingTask {
  id: string
  title: string
  assigneeRole?: string
  assigneeName?: string
  dueDate?: string
  completed: boolean
  completedAt?: string
  completedBy?: string
}

export interface HrRequisition {
  id: string
  tenantId: string
  schoolId: string
  requisitionNumber: string
  status: HrRequisitionStatus
  department: string
  designation: string
  positions: number
  employmentType: 'teaching' | 'non_teaching' | 'admin'
  justification: string
  requiredByDate?: string
  qualificationRequired?: string
  experienceRequired?: string
  raisedByName: string
  raisedByRole?: string
  raisedAt: string
  principalName?: string
  principalDecision?: 'approved' | 'rejected' | 'on_hold'
  principalDecidedAt?: string
  principalRemarks?: string
  recruiterName?: string
  recruiterAssignedAt?: string
  salaryBudget?: number
  hiringPriority?: 'low' | 'medium' | 'high' | 'urgent'
  hrNotes?: string
  jobPostingId?: string
  postingChannel?: 'website' | 'walk_in' | 'both'
  postedAt?: string
  closingDate?: string
  jobDescription?: string
  candidates: HrCandidate[]
  selectedCandidateId?: string
  selectedCandidateName?: string
  selectionDecidedBy?: string
  selectionRemarks?: string
  selectedAt?: string
  offerCtc?: number
  offerJoiningDate?: string
  offerReleasedAt?: string
  offerReleasedBy?: string
  offerNotes?: string
  offerLetterSubject?: string
  offerLetterBody?: string
  offerEmailTo?: string
  offerEmailSent?: boolean
  offerEmailError?: string
  offerResponseToken?: string
  offerDeclineReason?: string
  offerResponse?: 'accepted' | 'declined'
  offerRespondedAt?: string
  offerResponseNotes?: string
  staffId?: string
  employeeId?: string
  onboardingDate?: string
  onboardingChecklist?: string
  documentsVerified?: boolean
  onboardingTasks?: HrOnboardingTask[]
  actionHistory?: HrActionHistoryEntry[]
  applyToken?: string
  careersApplyUrl?: string
  careersBoardUrl?: string
  emailSent?: boolean
  emailError?: string
  inductionDate?: string
  inductionTopics?: string
  trainerName?: string
  appraisalCycle?: string
  appraisalRating?: string
  appraisalRemarks?: string
  lastAppraisalAt?: string
  lifecycleEvent?: 'promotion' | 'transfer' | 'increment' | 'role_change' | 'confirmation'
  lifecycleNotes?: string
  lastLifecycleAt?: string
  exitType?: 'resignation' | 'termination' | 'retirement' | 'absconding'
  exitReason?: string
  lastWorkingDay?: string
  noticePeriodDays?: number
  exitInitiatedAt?: string
  fnfAmount?: number
  fnfDeductions?: number
  fnfPaidOn?: string
  fnfNotes?: string
  fnfSettled?: boolean
  exitClosedAt?: string
  exitClosedBy?: string
  notes?: string
  createdAt: string
  updatedAt: string
}

export const HR_STATUS_LABELS: Record<HrRequisitionStatus, string> = {
  hod_raised: '1. HOD Requisition',
  principal_review: '2. Principal Approval',
  hr_initiated: '3. HR Initiates Hiring',
  job_posted: '4. Job Posting & Sourcing',
  screening: '5. Screening & Shortlisting',
  interview: '6. Interviews',
  final_selection: '7. Final Selection',
  offer_released: '8. Offer Letter',
  offer_accepted: '9. Candidate Acceptance',
  onboarding: '10. Onboarding & Joining',
  hired: 'Hired (see Staff)',
  induction: 'Legacy: Induction',
  appraisal: 'Legacy: Appraisal',
  lifecycle: 'Legacy: Lifecycle',
  exit_initiated: 'Legacy: Exit',
  fnf_settlement: 'Legacy: F&F',
  exit_closed: 'Legacy: Exit Closed',
  rejected: 'Rejected',
  on_hold: 'On Hold',
  withdrawn: 'Withdrawn',
}

export const HR_PIPELINE: HrRequisitionStatus[] = [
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
  'hired',
]

export type HrStageAction =
  | 'submit_to_principal'
  | 'principal_approve'
  | 'principal_reject'
  | 'principal_hold'
  | 'initiate_hiring'
  | 'post_job'
  | 'shortlist_candidates'
  | 'record_interviews'
  | 'select_candidate'
  | 'release_offer'
  | 'record_offer_response'
  | 'complete_onboarding'
  | 'withdraw'

export const HR_ACTION_LABELS: Record<HrStageAction, string> = {
  submit_to_principal: 'Send to Principal',
  principal_approve: 'Principal Approve',
  principal_reject: 'Reject',
  principal_hold: 'Hold',
  initiate_hiring: 'Assign Recruiter',
  post_job: 'Post / Source Job',
  shortlist_candidates: 'Shortlist Candidates',
  record_interviews: 'Record Interviews',
  select_candidate: 'Select Candidate',
  release_offer: 'Release Offer',
  record_offer_response: 'Record Candidate Response',
  complete_onboarding: 'Complete Onboarding',
  withdraw: 'Withdraw',
}

export function getHrStageActions(status: HrRequisitionStatus): HrStageAction[] {
  switch (status) {
    case 'hod_raised':
      return ['submit_to_principal', 'withdraw']
    case 'principal_review':
      return ['principal_approve', 'principal_reject', 'principal_hold']
    case 'on_hold':
      return ['principal_approve', 'withdraw']
    case 'hr_initiated':
      return ['initiate_hiring']
    case 'job_posted':
      return ['post_job']
    case 'screening':
      return ['shortlist_candidates']
    case 'interview':
      return ['record_interviews']
    case 'final_selection':
      return ['select_candidate']
    case 'offer_released':
      return ['release_offer']
    case 'offer_accepted':
      return ['record_offer_response']
    case 'onboarding':
      return ['complete_onboarding']
    case 'hired':
      return []
    default:
      return []
  }
}

/** HOD raises; Principal, HR, Admin, Super Admin may also raise. */
export const HR_RAISE_ROLES = ['hod', 'principal', 'hr', 'admin', 'super_admin'] as const

/** Only Principal approves / declines / holds at the principal stage. */
export const HR_PRINCIPAL_DECISION_ROLES = ['principal'] as const

/** Post-approval hiring through onboarding — HR, Admin, Super Admin. */
export const HR_PROCESS_ROLES = ['hr', 'admin', 'super_admin'] as const

const PRINCIPAL_DECISION_ACTIONS = new Set<HrStageAction>([
  'principal_approve',
  'principal_reject',
  'principal_hold',
])

const HOD_HANDOFF_ACTIONS = new Set<HrStageAction>(['submit_to_principal', 'withdraw'])

export function canRaiseHrRequisition(role?: string | null): boolean {
  return Boolean(role && (HR_RAISE_ROLES as readonly string[]).includes(role))
}

export function canPerformHrStageAction(role: string | undefined | null, action: HrStageAction): boolean {
  if (!role) return false
  if (PRINCIPAL_DECISION_ACTIONS.has(action)) {
    return (HR_PRINCIPAL_DECISION_ROLES as readonly string[]).includes(role)
  }
  if (HOD_HANDOFF_ACTIONS.has(action)) {
    return (
      (HR_RAISE_ROLES as readonly string[]).includes(role)
      || (HR_PROCESS_ROLES as readonly string[]).includes(role)
    )
  }
  return (HR_PROCESS_ROLES as readonly string[]).includes(role)
}

export function getHrStageActionsForRole(
  status: HrRequisitionStatus,
  role?: string | null,
  row?: Pick<HrRequisition, 'offerResponse'>,
): HrStageAction[] {
  return getHrStageActions(status)
    .filter((action) => {
      if (action === 'record_offer_response' && (row?.offerResponse === 'accepted' || row?.offerResponse === 'declined')) {
        return false
      }
      return true
    })
    .filter((action) => canPerformHrStageAction(role, action))
}

export const HR_DEPARTMENTS = [
  'Academics',
  'Administration',
  'Human Resources',
  'Sports',
  'Finance',
  'IT',
  'Library',
]

export const OFFER_DECLINE_REASONS = [
  'Accepted another offer',
  'Compensation not acceptable',
  'Joining date not feasible',
  'Role / responsibilities not a fit',
  'Location / relocation',
  'Personal / family reasons',
  'Other',
] as const
