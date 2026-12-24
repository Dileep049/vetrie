export type StaffStatus = 'active' | 'on_leave' | 'resigned' | 'terminated'

export type StaffLifecyclePhase =
  | 'induction'
  | 'appraisal'
  | 'lifecycle'
  | 'exit_initiated'
  | 'exit_acknowledged'
  | 'exit_notice'
  | 'exit_handover'
  | 'exit_clearance'
  | 'exit_interview'
  | 'fnf_settlement'
  | 'exit_documents'
  | 'exit_access'
  | 'exit_closed'

export type StaffLifecycleAction =
  | 'complete_induction'
  | 'record_appraisal'
  | 'record_lifecycle'
  | 'start_exit'
  | 'acknowledge_exit'
  | 'complete_notice'
  | 'complete_handover'
  | 'complete_clearance'
  | 'record_exit_interview'
  | 'record_fnf'
  | 'issue_exit_docs'
  | 'deactivate_access'
  | 'close_exit'

export type StaffExitType =
  | 'resignation'
  | 'termination'
  | 'retirement'
  | 'absconding'
  | 'contract_expiry'
  | 'medical_separation'

export type StaffDocumentKey =
  | 'identityProof'
  | 'resume'
  | 'contract'
  | 'certificates'
  | 'bankDetails'
  | 'other'

export interface StaffDocumentEntry {
  status?: 'pending' | 'received' | 'verified'
  url?: string
  verifiedAt?: string
  notes?: string
}

export interface StaffInductionTask {
  id: string
  title: string
  done?: boolean
}

export type StaffDocuments = Partial<Record<StaffDocumentKey, StaffDocumentEntry>>

export interface StaffMember {
  id: string
  tenantId: string
  schoolId: string
  employeeId: string
  firstName: string
  lastName: string
  email: string
  phone: string
  department: string
  designation: string
  joiningDate: string
  qualification?: string
  status: StaffStatus
  address: string
  city: string
  state: string
  hrRequisitionId?: string
  currentCtc?: number
  staffCategory?: 'academic' | 'non_academic'
  systemRole?: string
  designationCategory?: string
  academicRoles?: string[]
  teachingSubjects?: string[]
  eligibleGrades?: string[]
  eligibleSections?: string[]
  classTeacherEligible?: boolean
  coordinatorEligible?: boolean
  lmsInstructorEligible?: boolean
  substituteEligible?: boolean
  academicYears?: string[]
  campus?: string
  reportingManagerId?: string
  reportingManagerName?: string
  documents?: StaffDocuments
  inductionChecklist?: StaffInductionTask[]
  lifecyclePhase?: StaffLifecyclePhase
  inductionDate?: string
  inductionTopics?: string
  trainerName?: string
  appraisalCycle?: string
  appraisalRating?: string
  appraisalBand?: string
  appraisalIncrementPercent?: number
  appraisalHrAction?: string
  appraisalKraScore?: number
  appraisalFeedbackScore?: number
  appraisalRemarks?: string
  lastAppraisalAt?: string
  lifecycleEvent?: 'promotion' | 'transfer' | 'increment' | 'role_change' | 'confirmation'
  lifecycleNotes?: string
  lastLifecycleAt?: string
  exitType?: StaffExitType
  exitReason?: string
  lastWorkingDay?: string
  noticePeriodDays?: number
  noticeNotes?: string
  skipNoticeHandover?: boolean
  exitInitiatedAt?: string
  exitAcknowledgedAt?: string
  exitAcknowledgedBy?: string
  exitManagerName?: string
  exitManagerConfirmedLwd?: string
  handoverItems?: string[]
  handoverNotes?: string
  handoverSignedBy?: string
  handoverSignedAt?: string
  clearanceHr?: boolean
  clearanceIt?: boolean
  clearanceAdmin?: boolean
  clearanceFinance?: boolean
  clearanceLibrary?: boolean
  clearanceNotes?: string
  exitInterviewAt?: string
  exitInterviewBy?: string
  exitInterviewNotes?: string
  fnfAmount?: number
  fnfDeductions?: number
  fnfSalary?: number
  fnfLeaveEncashment?: number
  fnfGratuity?: number
  fnfNoticeShortfall?: number
  fnfLoanDeductions?: number
  fnfPaidOn?: string
  fnfNotes?: string
  fnfSettled?: boolean
  relievingIssued?: boolean
  experienceIssued?: boolean
  taxDocsIssued?: boolean
  docsIssuedAt?: string
  accessDeactivatedAt?: string
  accessDeactivatedBy?: string
  accessSecurityConfirmed?: boolean
  exitClosedAt?: string
  exitClosedBy?: string
  createdAt: string
  updatedAt: string
}

export const STAFF_LIFECYCLE_LABELS: Record<StaffLifecyclePhase, string> = {
  induction: 'Induction & Training',
  appraisal: 'Performance Appraisal',
  lifecycle: 'Employee Lifecycle',
  exit_initiated: 'Exit: Initiation',
  exit_acknowledged: 'Exit: Acknowledgment',
  exit_notice: 'Exit: Notice Period',
  exit_handover: 'Exit: Handover',
  exit_clearance: 'Exit: Clearance',
  exit_interview: 'Exit: Interview',
  fnf_settlement: 'Exit: Final Settlement',
  exit_documents: 'Exit: Documentation',
  exit_access: 'Exit: Access Deactivation',
  exit_closed: 'Exit Closed',
}

export const STAFF_EXIT_PIPELINE: StaffLifecyclePhase[] = [
  'exit_initiated',
  'exit_acknowledged',
  'exit_notice',
  'exit_handover',
  'exit_clearance',
  'exit_interview',
  'fnf_settlement',
  'exit_documents',
  'exit_access',
  'exit_closed',
]

export const STAFF_LIFECYCLE_ACTION_LABELS: Record<StaffLifecycleAction, string> = {
  complete_induction: 'Complete Induction',
  record_appraisal: 'Record Appraisal',
  record_lifecycle: 'Update Lifecycle',
  start_exit: 'Start Exit',
  acknowledge_exit: 'Acknowledge & Approve',
  complete_notice: 'Complete Notice Period',
  complete_handover: 'Complete Handover',
  complete_clearance: 'Complete Clearance',
  record_exit_interview: 'Record Exit Interview',
  record_fnf: 'Record F&F',
  issue_exit_docs: 'Issue Exit Documents',
  deactivate_access: 'Deactivate Access',
  close_exit: 'Close Exit',
}

export const STAFF_LIFECYCLE_ROLES = ['hr', 'hod', 'admin', 'super_admin'] as const

export function getStaffLifecyclePhase(staff: StaffMember): StaffLifecyclePhase {
  return staff.lifecyclePhase || 'lifecycle'
}

export function isStaffExitPhase(phase: StaffLifecyclePhase): boolean {
  return STAFF_EXIT_PIPELINE.includes(phase)
}

export function getStaffLifecycleActions(
  phase: StaffLifecyclePhase,
  staff?: Pick<StaffMember, 'status' | 'fnfSettled'>,
): StaffLifecycleAction[] {
  switch (phase) {
    case 'induction':
      return ['complete_induction']
    case 'appraisal':
      return ['record_appraisal']
    case 'lifecycle': {
      const actions: StaffLifecycleAction[] = ['record_lifecycle', 'start_exit']
      if (!staff || staff.status === 'active') actions.unshift('record_appraisal')
      return actions
    }
    case 'exit_initiated':
      return ['acknowledge_exit']
    case 'exit_acknowledged':
      return ['complete_notice']
    case 'exit_notice':
      return ['complete_handover']
    case 'exit_handover':
      return ['complete_clearance']
    case 'exit_clearance':
      return ['record_exit_interview']
    case 'exit_interview':
      return ['record_fnf']
    case 'fnf_settlement':
      return staff?.fnfSettled ? ['issue_exit_docs'] : ['record_fnf']
    case 'exit_documents':
      return ['deactivate_access']
    case 'exit_access':
      return ['close_exit']
    case 'exit_closed':
      return []
    default:
      return []
  }
}

export function canManageStaffLifecycle(role?: string | null): boolean {
  return Boolean(role && (STAFF_LIFECYCLE_ROLES as readonly string[]).includes(role))
}

export function getStaffLifecycleActionsForRole(
  staff: StaffMember,
  role?: string | null,
): StaffLifecycleAction[] {
  if (!canManageStaffLifecycle(role)) return []
  return getStaffLifecycleActions(getStaffLifecyclePhase(staff), staff)
}
