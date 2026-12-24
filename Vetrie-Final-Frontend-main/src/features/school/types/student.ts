export type StudentStatus =
  | 'active'
  | 'inactive'
  | 'graduated'
  | 'transferred'
  | 'withdrawn'
  | 'dropped_out'
export type Gender = 'male' | 'female' | 'other'

export type StudentStatusAction =
  | 'transfer'
  | 'campus_transfer'
  | 'withdrawal'
  | 'dropout'
  | 'graduation'
  | 'reactivate'

export interface StudentStatusHistoryEntry {
  id: string
  action: StudentStatusAction
  fromStatus: string
  toStatus: string
  effectiveDate: string
  reason?: string
  notes?: string
  recordedBy?: string
  metadata?: Record<string, unknown>
}

export interface StudentStatusProfile {
  currentStatus: StudentStatus
  campus?: string
  class: string
  section: string
  withdrawalDate?: string
  transferDate?: string
  dropoutDate?: string
  graduationDate?: string
  history: StudentStatusHistoryEntry[]
  canManageStatus: boolean
}

export type StudentTimelineEventType =
  | 'admission'
  | 'enrollment'
  | 'academic_progress'
  | 'attendance'
  | 'discipline'
  | 'achievement'
  | 'transfer'
  | 'withdrawal'
  | 'campus_transfer'
  | 'dropout'
  | 'graduation'
  | 'communication'
  | 'other'

export interface StudentEmergencyContact {
  name: string
  relation?: string
  phone: string
  email?: string
}

export interface StudentCommunicationEntry {
  id: string
  date: string
  channel: 'phone' | 'email' | 'sms' | 'in_person' | 'other'
  summary: string
  recordedBy?: string
}

export type StudentDocumentStatus = 'pending' | 'received' | 'verified'

export type StudentDocumentKey =
  | 'photograph'
  | 'transferCertificate'
  | 'identityProof'
  | 'addressProof'
  | 'birthCertificate'
  | 'academicRecords'

export interface StudentDocumentEntry {
  status?: StudentDocumentStatus
  url?: string
  protectedDownloadUrl?: string
  receivedAt?: string
}

export type StudentDocuments = Partial<Record<StudentDocumentKey, StudentDocumentEntry>>

export interface AdmissionContactLogEntry {
  date?: string
  channel?: string
  summary?: string
  note?: string
  message?: string
  createdAt?: string
}

export interface StudentHealthSummary {
  bloodGroup?: string
  allergies?: string
  medications?: string
  specialNeeds?: string
  medicalNotes?: string
  medicalConditions?: string
  disabilityInfo?: string
  doctorName?: string
  hospitalName?: string
  doctorContact?: string
  confidentialMedicalNotes?: string
  emergencyAlert?: string
  publishedToParent?: boolean
  publishedToStudent?: boolean
}

export interface StudentVaccination {
  id: string
  vaccineName: string
  dose?: string
  administeredOn: string
  nextDueOn?: string
  administeredBy?: string
  notes?: string
}

export interface StudentHealthCheckup {
  id: string
  checkupDate: string
  type: string
  heightCm?: number
  weightKg?: number
  findings?: string
  recommendations?: string
  conductedBy?: string
  attachmentUrl?: string
}

export type StudentMedicalRecordCategory = 'illness' | 'injury' | 'chronic' | 'surgery' | 'other'

export interface StudentMedicalRecord {
  id: string
  title: string
  recordDate: string
  category: StudentMedicalRecordCategory
  description?: string
  treatment?: string
  attachmentUrl?: string
  recordedBy?: string
}

export interface StudentHealthProfile {
  summary: StudentHealthSummary
  vaccinations: StudentVaccination[]
  checkups: StudentHealthCheckup[]
  medicalRecords: StudentMedicalRecord[]
  fieldPermissions?: HealthFieldPermissionRule
  canViewEmergencyHealth: boolean
  canViewFullHealth: boolean
  canManageHealth: boolean
}

export type StudentScholarshipType = 'merit' | 'need_based' | 'sports' | 'other'
export type StudentScholarshipStatus = 'active' | 'pending' | 'expired' | 'revoked'
export type StudentRefundStatus = 'requested' | 'approved' | 'processed' | 'rejected'

export interface StudentScholarship {
  id: string
  name: string
  type: StudentScholarshipType
  amount: number
  percentage?: number
  academicYear: string
  status: StudentScholarshipStatus
  startDate?: string
  endDate?: string
  notes?: string
  recordedBy?: string
}

export interface StudentRefund {
  id: string
  feePaymentId?: string
  amount: number
  reason: string
  status: StudentRefundStatus
  reference?: string
  requestedAt: string
  processedAt?: string
  notes?: string
  recordedBy?: string
}

export interface StudentFeePlanSummary {
  id: string
  name: string
  class: string
  amount: number
  academicYear: string
  dueDate: string
  status: string
}

export interface StudentFinancePayment {
  id: string
  studentId: string
  studentName: string
  class: string
  section: string
  feeName: string
  totalAmount: number
  paidAmount: number
  dueAmount: number
  status: string
  dueDate: string
  paidAt?: string
  paymentMethod?: string
  receiptNumber?: string
  createdAt: string
  updatedAt: string
}

export interface StudentFinanceOutstanding {
  totalDue: number
  totalPaid: number
  totalBilled: number
  overdueCount: number
  pendingCount: number
}

export interface StudentFinanceProfile {
  studentId: string
  class: string
  section: string
  academicYear?: string
  feePlanId?: string
  linkedFeePlan: StudentFeePlanSummary | null
  applicableFeePlans: StudentFeePlanSummary[]
  payments: StudentFinancePayment[]
  outstanding: StudentFinanceOutstanding
  scholarships: StudentScholarship[]
  refunds: StudentRefund[]
  admissionScholarshipHints?: {
    scholarshipDiscussed: boolean
    scholarshipRecommendation: boolean
    admissionId?: string
  } | null
  canManageFinance: boolean
  feesModulePath: string
}

export interface Student {
  id: string
  tenantId: string
  schoolId: string
  studentCode?: string
  admissionNumber: string
  rollNumber: string
  firstName: string
  lastName: string
  email?: string
  phone?: string
  dateOfBirth: string
  gender: Gender
  nationality?: string
  religion?: string
  motherTongue?: string
  aadhaarNumber?: string
  class: string
  section: string
  batch?: string
  program?: string
  academicYear?: string
  semester?: string
  subjects?: string[]
  coreSubjects?: string[]
  electiveSubjects?: string[]
  classTeacherId?: string
  classTeacherName?: string
  parentId?: string
  parentName?: string
  guardianName?: string
  guardianPhone?: string
  guardianRelation?: string
  emergencyContacts?: StudentEmergencyContact[]
  communicationHistory?: StudentCommunicationEntry[]
  documents?: StudentDocuments
  address: string
  city: string
  state: string
  country?: string
  countryCode?: string
  stateCode?: string
  cityId?: string
  pincode: string
  academicHistory?: import('./admission').AdmissionAcademicHistory
  bloodGroup?: string
  medicalNotes?: string
  allergies?: string
  medications?: string
  specialNeeds?: string
  photographUrl?: string
  avatarUrl?: string | null
  biometricRef?: string
  hostelRequired?: boolean
  hostelBlock?: string
  hostelRoom?: string
  transportRequired?: boolean
  transportRoute?: string
  transportStop?: string
  admissionId?: string
  enquiryId?: string
  applicationNumber?: string
  registrationMode?: 'enquiry' | 'admission' | 'direct'
  createdBy?: string
  status: StudentStatus
  enrollmentDate: string
  withdrawalDate?: string
  transferDate?: string
  dropoutDate?: string
  graduationDate?: string
  campus?: string
  createdAt: string
  updatedAt: string
}

export type StudentProfileSectionKey =
  | 'personal'
  | 'parent_guardian'
  | 'academic_enrollment'
  | 'documents'
  | 'confidential_documents'
  | 'academic_tracking'
  | 'communication'
  | 'discipline'
  | 'health'
  | 'counselling'
  | 'finance'
  | 'attendance'
  | 'exam_results'
  | 'emergency_contacts'

export type StudentAccessScope =
  | 'all_authorized'
  | 'assigned_classes'
  | 'assigned_sections'
  | 'assigned_subjects'
  | 'selected_classes'
  | 'selected_sections'
  | 'selected_students'
  | 'own_children'
  | 'own_profile'
  | 'no_access'

export interface StudentAccessActions {
  view: boolean
  create: boolean
  edit: boolean
  delete: boolean
  approve: boolean
  download: boolean
  export: boolean
  print: boolean
  managePermissions: boolean
}

export interface SectionAccessRule {
  scope: StudentAccessScope
  selectedClasses?: string[]
  selectedSections?: string[]
  selectedSubjectIds?: string[]
  selectedStudentIds?: string[]
  academicYears?: string[]
  explicitDeny?: boolean
  actions: StudentAccessActions
}

export interface RoleStudentAccessPolicy {
  roleSlug: string
  roleName: string
  sections: Partial<Record<StudentProfileSectionKey, SectionAccessRule>>
}

export interface UserStudentAccessException {
  id: string
  userId: string
  userName?: string
  userEmail?: string
  roleSlug?: string
  section: StudentProfileSectionKey
  scope: StudentAccessScope
  selectedClasses?: string[]
  selectedSections?: string[]
  selectedSubjectIds?: string[]
  selectedStudentIds?: string[]
  academicYears?: string[]
  explicitDeny: boolean
  actions: Partial<StudentAccessActions>
  reason?: string
  updatedBy?: string
  updatedAt?: string
}

export interface DisciplineCategoryRule {
  category: string
  sensitive: boolean
  defaultConfidentiality: 'standard' | 'restricted' | 'highly_confidential'
  roleActions: Record<
    string,
    {
      view: boolean
      create: boolean
      edit: boolean
      delete: boolean
      approve: boolean
      explicitDeny?: boolean
      confidentialityLevels?: Array<'standard' | 'restricted' | 'highly_confidential'>
    }
  >
}

export interface HealthFieldPermissionRule {
  roleSlug: string
  explicitDeny?: boolean
  emergencyMedical: boolean
  medicalHistory: boolean
  allergies: boolean
  bloodGroup: boolean
  medications: boolean
  vaccinations: boolean
  checkups: boolean
  medicalCertificates: boolean
  disabilityInfo: boolean
  doctorHospitalDetails: boolean
  confidentialMedicalNotes: boolean
  canEdit: boolean
  canDownload: boolean
  canExport: boolean
  publishedOnly?: boolean
}

export interface StudentDataAccessPolicy {
  id: string
  tenantId: string
  schoolId: string
  version: number
  sensitiveSections: Record<StudentProfileSectionKey, boolean>
  rolePolicies: RoleStudentAccessPolicy[]
  userExceptions: UserStudentAccessException[]
  disciplineCategoryRules: DisciplineCategoryRule[]
  healthPermissionRules: HealthFieldPermissionRule[]
  updatedBy?: string
  updatedAt: string
}

export interface StudentAccessAuditLogItem {
  id: string
  tenantId: string
  schoolId: string
  userId: string
  userName: string
  userRole: string
  studentId?: string
  module: string
  profileSection: string
  recordCategory?: string
  action: string
  granted: boolean
  reason?: string
  metadata?: Record<string, unknown>
  createdAt: string
}

export type EffectiveStudentPermissionsMap = Record<
  string,
  {
    isSensitive: boolean
    scope?: StudentAccessScope
    actions: StudentAccessActions
  }
>

export interface EnrollmentSubjectOption {
  id?: string
  name: string
  code?: string
  teacherId?: string
  teacherName?: string
}

export interface EnrollmentConfiguration {
  studentId: string
  academicYears: Array<{ id?: string; label: string; status?: string }>
  programs: string[]
  semesters: string[]
  classes: Array<{ id?: string; name: string; divisionId?: string; academicYear?: string; sections: string[] }>
  sections: Array<{ id?: string; name: string; classTeacherId?: string; classTeacherName?: string; coordinatorName?: string }>
  selected: {
    academicYear?: string
    program?: string
    semester?: string
    className: string
    sectionName: string
    batch?: string
  }
  classTeacher: {
    configured: boolean
    classId?: string
    className?: string
    academicYear?: string
    divisionId?: string
    sectionId?: string
    sectionName?: string
    teacherId?: string
    teacherName?: string
    employeeId?: string
    avatarUrl?: string
    designation?: string
  }
  coreSubjects: EnrollmentSubjectOption[]
  electiveSubjects: EnrollmentSubjectOption[]
  electiveRules: { min: number; max: number }
  activeEnrollments: Array<{ id: string; subjectName: string; category: 'core' | 'elective'; status: string }>
  impactedSubjects: Record<string, { marksCount: number; attendanceCount: number }>
}

export interface StudentEnrollmentHistoryItem {
  id: string
  studentId: string
  academicYear: string
  program?: string
  semester?: string
  className: string
  sectionName: string
  batch?: string
  classTeacherId?: string
  classTeacherName?: string
  coreSubjects: string[]
  electiveSubjects: string[]
  subjects: string[]
  changeType: 'initial' | 'update' | 'transfer' | 'promotion'
  reason?: string
  effectiveFrom: string
  effectiveTo?: string
  changedBy?: string
  createdAt: string
}

export interface StudentTimelineEvent {
  id: string
  tenantId: string
  schoolId: string
  studentId: string
  type: StudentTimelineEventType
  title: string
  description?: string
  occurredAt: string
  recordedBy?: string
  category?: string
  confidentiality?: 'standard' | 'restricted' | 'highly_confidential'
  publishedToParent?: boolean
  publishedToStudent?: boolean
  allowedRoleSlugs?: string[]
  allowedUserIds?: string[]
  metadata?: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

export interface StudentProfile {
  student: Student
  sectionPermissions?: EffectiveStudentPermissionsMap
  healthFieldPermissions?: HealthFieldPermissionRule
  disciplineCategories?: DisciplineCategoryRule[]
  canViewSensitive: boolean
  canViewEmergencyHealth?: boolean
  canViewFullHealth?: boolean
  canManageHealth?: boolean
  admissionContactLog?: AdmissionContactLogEntry[]
  parent: {
    id: string
    firstName: string
    lastName: string
    email?: string
    phone?: string
    relation?: string
    occupation?: string
  } | null
  parents?: StudentParentLinkItem[]
  admission: {
    id: string
    enquiryNumber?: string
    applicationNumber?: string
    enquiryId?: string
    source?: string
    applyingForClass?: string
    preferredAcademicYear?: string
    allocatedBatch?: string
    enrollmentNumber?: string
    status?: string
  } | null
  family?: {
    familyId: string
    familyCode: string
    familyName: string
    siblingsCount: number
    siblings: Array<{
      id: string
      studentCode?: string
      admissionNumber: string
      firstName: string
      lastName: string
      class: string
      section: string
      academicYear?: string
      status: string
      avatarUrl?: string
      photographUrl?: string
    }>
  } | null
  registrationJourney?: RegistrationJourneyStage[]
  academics: {
    class: string
    section: string
    batch?: string
    program?: string
    academicYear?: string
    semester?: string
    subjects: string[]
    coreSubjects: string[]
    electiveSubjects: string[]
    classTeacherId?: string
    classTeacherName?: string
    classTeacherEmployeeId?: string
    classTeacherAvatarUrl?: string
    classTeacherConfigured?: boolean
    subjectEnrollments?: Array<{ id: string; subjectName: string; category: 'core' | 'elective'; status: string }>
    gradebookMemberships?: Array<{ id: string; subjectName: string; teacherId?: string; teacherName?: string; status: string }>
    faculty: Array<{ id: string; name: string; subjects: string[] }>
    timetable: Array<{
      id: string
      dayOfWeek: string
      period: number
      startTime?: string
      endTime?: string
      subject: string
      teacherName?: string
      room?: string
    }>
    courses: Array<{
      id: string
      title: string
      subject?: string
      teacherName?: string
      status?: string
    }>
  } | null
  recentAttendance: Array<{
    id: string
    date: string
    status: string
    remarks?: string
  }>
  results: Array<{
    id: string
    examName?: string
    subject?: string
    marksObtained?: number
    maxMarks?: number
    grade?: string
    createdAt: string
  }>
  feePayments: Array<{
    id: string
    amount?: number
    status?: string
    paidOn?: string
    createdAt: string
  }>
  timeline: StudentTimelineEvent[]
}

export interface StudentParentLinkItem {
  linkId: string
  parentId: string
  firstName: string
  lastName: string
  email?: string
  phone?: string
  alternatePhone?: string
  emergencyContact?: string
  relation?: string
  relationship: 'father' | 'mother' | 'guardian' | 'other'
  occupation?: string
  address?: string
  city?: string
  state?: string
  pincode?: string
  isPrimary: boolean
  linkedAt?: string
  linkedBy?: string
  status?: string
}

export interface RegistrationJourneyStage {
  key: 'enquiry' | 'application' | 'admission' | 'student' | 'parent'
  title: string
  status: 'completed' | 'skipped' | 'pending' | 'missing'
  referenceId?: string
  date?: string
  responsibleUser?: string
  detail?: string
  linkTarget?: { kind: 'enquiry' | 'application' | 'admission' | 'student' | 'parent'; id: string; label?: string }
}

export interface StudentParentNewInput {
  firstName: string
  lastName?: string
  relation?: 'father' | 'mother' | 'guardian' | 'other'
  phone: string
  alternatePhone?: string
  email?: string
  occupation?: string
  address?: string
  city?: string
  state?: string
  pincode?: string
  emergencyContact?: string
}

export interface StudentParentInput {
  parentId?: string
  relationship: 'father' | 'mother' | 'guardian' | 'other'
  isPrimary?: boolean
  newParent?: StudentParentNewInput
}

export interface RegistrationSourcePayload {
  mode: 'enquiry' | 'admission' | 'direct'
  admissionId?: string
  linkedEnquiryId?: string
}

export interface StudentRegistrationPayload
  extends Omit<Student, 'id' | 'createdAt' | 'updatedAt' | 'parentName'> {
  parents?: StudentParentInput[]
  registrationSource?: RegistrationSourcePayload
}

export const STUDENT_TIMELINE_LABELS: Record<StudentTimelineEventType, string> = {
  admission: 'Admission',
  enrollment: 'Enrollment',
  academic_progress: 'Academic progress',
  attendance: 'Attendance',
  discipline: 'Discipline',
  achievement: 'Achievement',
  transfer: 'Transfer',
  withdrawal: 'Withdrawal',
  campus_transfer: 'Campus transfer',
  dropout: 'Dropout',
  graduation: 'Graduation',
  communication: 'Communication',
  other: 'Other',
}

/** Primary timeline categories shown as filter chips in the Student Profile. */
export const STUDENT_TIMELINE_FILTER_TYPES: StudentTimelineEventType[] = [
  'admission',
  'enrollment',
  'academic_progress',
  'attendance',
  'discipline',
  'achievement',
  'transfer',
  'withdrawal',
]

export const STUDENT_TIMELINE_COLORS: Record<StudentTimelineEventType, string> = {
  admission: '#2563EB',
  enrollment: '#0D9488',
  academic_progress: '#7C3AED',
  attendance: '#16A34A',
  discipline: '#DC2626',
  achievement: '#D97706',
  transfer: '#EA580C',
  withdrawal: '#64748B',
  campus_transfer: '#9333EA',
  dropout: '#B91C1C',
  graduation: '#0369A1',
  communication: '#0891B2',
  other: '#94A3B8',
}

export const STUDENT_STATUS_LABELS: Record<StudentStatus, string> = {
  active: 'Active',
  inactive: 'Inactive',
  graduated: 'Graduated',
  transferred: 'Transferred',
  withdrawn: 'Withdrawn',
  dropped_out: 'Dropped Out',
}

export const STUDENT_STATUS_ACTION_LABELS: Record<StudentStatusAction, string> = {
  transfer: 'Transfer out',
  campus_transfer: 'Campus transfer',
  withdrawal: 'Withdrawal',
  dropout: 'Dropout',
  graduation: 'Graduation',
  reactivate: 'Reactivate',
}

export const STUDENT_SCHOLARSHIP_TYPE_LABELS: Record<StudentScholarshipType, string> = {
  merit: 'Merit',
  need_based: 'Need-based',
  sports: 'Sports',
  other: 'Other',
}

export const STUDENT_REFUND_STATUS_LABELS: Record<StudentRefundStatus, string> = {
  requested: 'Requested',
  approved: 'Approved',
  processed: 'Processed',
  rejected: 'Rejected',
}

/** Medical, biometric, and ID fields — admin/principal/hr/hod/super_admin only. */
export function canViewStudentSensitive(role?: string | null, canManage?: boolean): boolean {
  if (canManage) return true
  return Boolean(role && ['admin', 'principal', 'hr', 'hod', 'super_admin'].includes(role))
}
