import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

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

export interface IStaff {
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
  status: 'active' | 'on_leave' | 'resigned' | 'terminated'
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
  exitType?: 'resignation' | 'termination' | 'retirement' | 'absconding' | 'contract_expiry' | 'medical_separation'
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
  documents?: Record<string, { status?: string; url?: string; verifiedAt?: string; notes?: string }>
  inductionChecklist?: Array<{ id: string; title: string; done?: boolean }>
  reportingManagerId?: string
  reportingManagerName?: string
  createdAt: string
  updatedAt: string
}

const staffSchema = defineSchoolScopedSchema(
  {
    employeeId: { type: String, required: true, index: true },
    firstName: { type: String, required: true },
    lastName: { type: String, default: '' },
    email: { type: String, required: true },
    phone: { type: String, required: true },
    department: { type: String, required: true },
    designation: { type: String, required: true },
    joiningDate: { type: String, required: true },
    qualification: String,
    status: { type: String, default: 'active', index: true },
    address: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    hrRequisitionId: String,
    currentCtc: Number,
    staffCategory: String,
    systemRole: String,
    designationCategory: String,
    academicRoles: { type: [String], default: [] },
    teachingSubjects: { type: [String], default: [] },
    eligibleGrades: { type: [String], default: [] },
    eligibleSections: { type: [String], default: [] },
    classTeacherEligible: Boolean,
    coordinatorEligible: Boolean,
    lmsInstructorEligible: Boolean,
    substituteEligible: Boolean,
    academicYears: { type: [String], default: [] },
    campus: String,
    lifecyclePhase: { type: String, default: 'lifecycle', index: true },
    inductionDate: String,
    inductionTopics: String,
    trainerName: String,
    appraisalCycle: String,
    appraisalRating: String,
    appraisalBand: String,
    appraisalIncrementPercent: Number,
    appraisalHrAction: String,
    appraisalKraScore: Number,
    appraisalFeedbackScore: Number,
    appraisalRemarks: String,
    lastAppraisalAt: String,
    lifecycleEvent: String,
    lifecycleNotes: String,
    lastLifecycleAt: String,
    exitType: String,
    exitReason: String,
    lastWorkingDay: String,
    noticePeriodDays: Number,
    noticeNotes: String,
    skipNoticeHandover: Boolean,
    exitInitiatedAt: String,
    exitAcknowledgedAt: String,
    exitAcknowledgedBy: String,
    exitManagerName: String,
    exitManagerConfirmedLwd: String,
    handoverItems: { type: [String], default: undefined },
    handoverNotes: String,
    handoverSignedBy: String,
    handoverSignedAt: String,
    clearanceHr: Boolean,
    clearanceIt: Boolean,
    clearanceAdmin: Boolean,
    clearanceFinance: Boolean,
    clearanceLibrary: Boolean,
    clearanceNotes: String,
    exitInterviewAt: String,
    exitInterviewBy: String,
    exitInterviewNotes: String,
    fnfAmount: Number,
    fnfDeductions: Number,
    fnfSalary: Number,
    fnfLeaveEncashment: Number,
    fnfGratuity: Number,
    fnfNoticeShortfall: Number,
    fnfLoanDeductions: Number,
    fnfPaidOn: String,
    fnfNotes: String,
    fnfSettled: Boolean,
    relievingIssued: Boolean,
    experienceIssued: Boolean,
    taxDocsIssued: Boolean,
    docsIssuedAt: String,
    accessDeactivatedAt: String,
    accessDeactivatedBy: String,
    accessSecurityConfirmed: Boolean,
    exitClosedAt: String,
    exitClosedBy: String,
    documents: { type: Object, default: undefined },
    inductionChecklist: { type: [Object], default: undefined },
    reportingManagerId: String,
    reportingManagerName: String,
  },
  'staff',
  [{ department: 1 }],
)

export const StaffModel = model<IStaff>('Staff', staffSchema)
