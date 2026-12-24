export type ParentRelation = 'father' | 'mother' | 'guardian' | 'other'
export type ParentStatus = 'active' | 'inactive'

export interface Parent {
  id: string
  tenantId: string
  schoolId: string
  firstName: string
  lastName: string
  email: string
  phone: string
  alternatePhone?: string
  emergencyContact?: string
  relation: ParentRelation
  occupation?: string
  familyId?: string
  childrenIds: string[]
  childrenNames?: string[]
  address: string
  city: string
  state: string
  pincode: string
  status: ParentStatus
  createdAt: string
  updatedAt: string
}

export interface ParentLinkedStudent {
  linkId: string
  studentId: string
  studentCode?: string
  firstName: string
  lastName: string
  admissionNumber: string
  rollNumber?: string
  class: string
  section: string
  academicYear?: string
  status: string
  photographUrl?: string
  relationship: ParentRelation
  isPrimary: boolean
  linkedAt: string
}

export interface ParentCampusVisitSummary {
  id: string
  tourId?: string
  kind: 'individual' | 'tour'
  title: string
  visitDate: string
  visitTime: string
  status: string
  purpose?: string
  studentName?: string
  assignedCreName?: string
  assignedStaffName?: string
  meetingLocation?: string
  notes?: string
}

export interface ParentCommunicationSummary {
  id: string
  date: string
  channel: string
  summary: string
  recordedBy?: string
  studentId?: string
  studentName?: string
}

export interface ParentFamilyOverview {
  id: string
  familyCode: string
  familyName: string
  status: 'active' | 'pipeline' | 'inactive'
  parents: Array<{ id: string; firstName: string; lastName: string; relation: string; phone: string; email: string; status: string }>
  totalChildren: number
  currentlyEnrolledChildren: number
  pipelineChildrenCount: number
  formerStudentsCount: number
  pipelineAdmissions: Array<{ id: string; enquiryId: string; applicationNumber?: string; applicantFirstName: string; applicantLastName: string; applyingForClass: string; status: string }>
  formerStudents: Array<{ id: string; firstName: string; lastName: string; class: string; section: string; status: string }>
}

export interface ParentProfileResponse {
  parent: Parent
  children: ParentLinkedStudent[]
  family?: ParentFamilyOverview | null
  campusVisits?: ParentCampusVisitSummary[]
  communicationHistory?: ParentCommunicationSummary[]
}

export interface PossibleFamilyMatch {
  familyId?: string
  familyCode?: string
  matchingParentId: string
  matchingParentName: string
  maskedPhone: string
  maskedEmail: string
  matchType: 'verified_contact' | 'same_name'
  matchReason: string
  children: Array<{
    studentId: string
    name: string
    class: string
    section: string
    status: string
    relationship: string
  }>
}

export interface DetectFamilyMatchesResponse {
  exactFamily: {
    familyId: string
    familyCode: string
    familyName: string
    parentId: string
    parentName: string
    children: Array<{ id: string; firstName: string; lastName: string; class: string; section: string; status: string; admissionNumber: string }>
  } | null
  possibleMatches: PossibleFamilyMatch[]
}

export interface FamilyDirectoryItem {
  id: string
  familyCode: string
  familyName: string
  status: 'active' | 'pipeline' | 'inactive'
  parentIds: string[]
  parentNames: string[]
  primaryPhone: string
  primaryEmail: string
  childrenCount: number
  enrolledCount: number
  pipelineCount: number
  pendingReviewsCount: number
  classes: string[]
  campus?: string
  students: Array<{ id: string; name: string; class: string; section: string; academicYear?: string; admissionNumber: string; studentCode?: string; status: string }>
  pipelineAdmissions: Array<{ id: string; enquiryId: string; applicationNumber?: string; name: string; applyingForClass: string; status: string }>
  createdAt: string
}

export interface FamilyDashboardResponse {
  summary: {
    totalUniqueFamilies: number
    activeEnrolledFamilies: number
    pipelineFamilies: number
    multiChildFamilies: number
    singleChildFamilies: number
    newFamiliesThisAcademicYear: number
    pendingMatchReviews: number
  }
  data: FamilyDirectoryItem[]
  meta: { total: number; page: number; limit: number; totalPages: number }
}

export interface FamilyDetailResponse {
  family: {
    id: string
    familyCode: string
    familyName: string
    status: string
    campus?: string
    notes?: string
    history?: Array<{ id: string; action: string; actor: string; detail: string; timestamp: string }>
  }
  parents: Parent[]
  enrolledStudents: Array<{ id: string; studentCode?: string; admissionNumber: string; rollNumber?: string; firstName: string; lastName: string; class: string; section: string; academicYear?: string; status: string; avatarUrl?: string; photographUrl?: string }>
  formerStudents: Array<{ id: string; firstName: string; lastName: string; class: string; section: string; status: string }>
  pipelineAdmissions: Array<{ id: string; enquiryId: string; applicationNumber?: string; applicantFirstName: string; applicantLastName: string; applyingForClass: string; status: string; creAssigned?: string }>
  campusVisits: ParentVisitRecord[]
  stats: { totalChildren: number; enrolledCount: number; pipelineCount: number; formerCount: number }
}

export type VisitPurpose =
  | 'campus_tour'
  | 'admission_enquiry'
  | 'counselling'
  | 'document_submission'
  | 'fee_discussion'
  | 'academic_discussion'
  | 'principal_meeting'
  | 'other'

export type VisitStatus =
  | 'scheduled'
  | 'confirmed'
  | 'checked_in'
  | 'visited'
  | 'completed'
  | 'no_show'
  | 'cancelled'
  | 'rescheduled'

export interface ParentVisitRecord {
  id: string
  parentId?: string
  familyId?: string
  admissionId?: string
  enquiryId?: string
  applicationNumber?: string
  parentName: string
  studentName?: string
  mobile?: string
  email?: string
  interestedClass?: string
  visitDate: string
  visitTime: string
  endTime?: string
  purpose: VisitPurpose
  isWalkIn: boolean
  assignedCreId?: string
  assignedCreName?: string
  assignedStaffId?: string
  assignedStaffName?: string
  meetingLocation?: string
  campus?: string
  visitorCount: number
  status: VisitStatus
  checkInTime?: string
  checkOutTime?: string
  feedback?: string
  interestLevel?: 'high' | 'medium' | 'low'
  questionsConcerns?: string
  additionalNotes?: string
  nextFollowUpDate?: string
  followUpRemarks?: string
  followUpExecutiveName?: string
  createdAt: string
}
