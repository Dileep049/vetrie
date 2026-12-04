import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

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
  /** @deprecated Post-onboarding stages moved to Staff lifecycle */
  | 'induction'
  | 'appraisal'
  | 'lifecycle'
  | 'exit_initiated'
  | 'fnf_settlement'
  | 'exit_closed'
  | 'rejected'
  | 'on_hold'
  | 'withdrawn'

export interface IHrCandidateDocCheck {
  key: string
  label: string
  status: 'pending' | 'received' | 'verified' | 'rejected'
  url?: string
  notes?: string
}

export interface IHrActionHistoryEntry {
  id: string
  action: string
  fromStatus: string
  toStatus: string
  actorId?: string
  actorName?: string
  comment?: string
  at: string
  metadata?: Record<string, unknown>
}

export interface IHrOnboardingTask {
  id: string
  title: string
  assigneeRole?: string
  assigneeName?: string
  dueDate?: string
  completed: boolean
  completedAt?: string
  completedBy?: string
}

export interface IHrCandidate {
  id: string
  name: string
  phone?: string
  email?: string
  source?: 'website' | 'walk_in' | 'referral' | 'agency' | 'internal'
  screeningNotes?: string
  shortlisted?: boolean
  interviewType?: 'demo_class' | 'hod' | 'demo_and_hod' | 'hr' | 'management'
  interviewDate?: string
  interviewNotes?: string
  interviewScore?: number
  selected?: boolean
  coverNote?: string
  yearsOfExperience?: number
  highestQualification?: string
  expectedCtc?: number
  resumeUrl?: string
  documentChecklist?: IHrCandidateDocCheck[]
  appliedAt?: string
}

export interface IHrRequisition {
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

  candidates: IHrCandidate[]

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
  onboardingTasks?: IHrOnboardingTask[]
  actionHistory?: IHrActionHistoryEntry[]
  applyToken?: string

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

const candidateSchema = {
  id: { type: String, required: true },
  name: { type: String, required: true },
  phone: String,
  email: String,
  source: String,
  screeningNotes: String,
  shortlisted: Boolean,
  interviewType: String,
  interviewDate: String,
  interviewNotes: String,
  interviewScore: Number,
  selected: Boolean,
  coverNote: String,
  yearsOfExperience: Number,
  highestQualification: String,
  expectedCtc: Number,
  resumeUrl: String,
  documentChecklist: { type: [Object], default: undefined },
  appliedAt: String,
}

const schema = defineSchoolScopedSchema(
  {
    requisitionNumber: { type: String, required: true, index: true },
    status: { type: String, required: true, default: 'hod_raised', index: true },
    department: { type: String, required: true, index: true },
    designation: { type: String, required: true },
    positions: { type: Number, required: true, default: 1 },
    employmentType: { type: String, default: 'teaching' },
    justification: { type: String, required: true },
    requiredByDate: String,
    qualificationRequired: String,
    experienceRequired: String,
    raisedByName: { type: String, required: true },
    raisedByRole: String,
    raisedAt: { type: String, required: true },

    principalName: String,
    principalDecision: String,
    principalDecidedAt: String,
    principalRemarks: String,

    recruiterName: String,
    recruiterAssignedAt: String,
    salaryBudget: Number,
    hiringPriority: String,
    hrNotes: String,

    jobPostingId: String,
    postingChannel: String,
    postedAt: String,
    closingDate: String,
    jobDescription: String,

    candidates: { type: [candidateSchema], default: [] },

    selectedCandidateId: String,
    selectedCandidateName: String,
    selectionDecidedBy: String,
    selectionRemarks: String,
    selectedAt: String,

    offerCtc: Number,
    offerJoiningDate: String,
    offerReleasedAt: String,
    offerReleasedBy: String,
    offerNotes: String,
    offerLetterSubject: String,
    offerLetterBody: String,
    offerEmailTo: String,
    offerEmailSent: Boolean,
    offerEmailError: String,
    offerResponseToken: { type: String, index: true },
    offerDeclineReason: String,

    offerResponse: String,
    offerRespondedAt: String,
    offerResponseNotes: String,

    staffId: String,
    employeeId: String,
    onboardingDate: String,
    onboardingChecklist: String,
    documentsVerified: Boolean,
    onboardingTasks: { type: [Object], default: undefined },
    actionHistory: { type: [Object], default: undefined },
    applyToken: { type: String, index: true },

    inductionDate: String,
    inductionTopics: String,
    trainerName: String,

    appraisalCycle: String,
    appraisalRating: String,
    appraisalRemarks: String,
    lastAppraisalAt: String,

    lifecycleEvent: String,
    lifecycleNotes: String,
    lastLifecycleAt: String,

    exitType: String,
    exitReason: String,
    lastWorkingDay: String,
    noticePeriodDays: Number,
    exitInitiatedAt: String,

    fnfAmount: Number,
    fnfDeductions: Number,
    fnfPaidOn: String,
    fnfNotes: String,
    fnfSettled: Boolean,

    exitClosedAt: String,
    exitClosedBy: String,
    notes: String,
  },
  'hr_requisitions',
  [{ status: 1 }, { department: 1 }, { requisitionNumber: 1 }],
)

export const HrRequisitionModel = model<IHrRequisition>('HrRequisition', schema)
