import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type StudentStatus =
  | 'active'
  | 'inactive'
  | 'graduated'
  | 'transferred'
  | 'withdrawn'
  | 'dropped_out'

export type StudentStatusAction =
  | 'transfer'
  | 'campus_transfer'
  | 'withdrawal'
  | 'dropout'
  | 'graduation'
  | 'reactivate'

export interface IStudentStatusHistoryEntry {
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

export interface IEmergencyContact {
  name: string
  relation?: string
  phone: string
  email?: string
}

export interface ICommunicationLogEntry {
  id: string
  date: string
  channel: 'phone' | 'email' | 'sms' | 'in_person' | 'other'
  summary: string
  recordedBy?: string
}

export interface IStudentVaccination {
  id: string
  vaccineName: string
  dose?: string
  administeredOn: string
  nextDueOn?: string
  administeredBy?: string
  notes?: string
}

export interface IStudentHealthCheckup {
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

export interface IStudentMedicalRecord {
  id: string
  title: string
  recordDate: string
  category: 'illness' | 'injury' | 'chronic' | 'surgery' | 'other'
  description?: string
  treatment?: string
  attachmentUrl?: string
  recordedBy?: string
}

export interface IStudentHealthData {
  vaccinations?: IStudentVaccination[]
  checkups?: IStudentHealthCheckup[]
  medicalRecords?: IStudentMedicalRecord[]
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

export type StudentScholarshipType = 'merit' | 'need_based' | 'sports' | 'other'
export type StudentScholarshipStatus = 'active' | 'pending' | 'expired' | 'revoked'
export type StudentRefundStatus = 'requested' | 'approved' | 'processed' | 'rejected'

export interface IStudentScholarship {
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

export interface IStudentRefund {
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

export interface IStudent {
  id: string
  tenantId: string
  schoolId: string
  /** Unique student identifier shown in UI (often same as admission/enrollment number). */
  studentCode?: string
  admissionNumber: string
  rollNumber: string
  firstName: string
  lastName: string
  email?: string
  phone?: string
  userId?: string
  dateOfBirth: string
  gender: 'male' | 'female' | 'other'
  nationality?: string
  religion?: string
  motherTongue?: string
  aadhaarNumber?: string
  class: string
  section: string
  campus?: string
  batch?: string
  program?: string
  academicYear?: string
  semester?: string
  /** All registered subjects (core + electives) — used by profile/attendance/results. */
  subjects?: string[]
  coreSubjects?: string[]
  electiveSubjects?: string[]
  classTeacherId?: string
  classTeacherName?: string
  sectionCoordinatorId?: string
  sectionCoordinatorName?: string
  documents?: Record<string, { status?: string; url?: string; receivedAt?: string }>
  parentId?: string
  parentName?: string
  familyId?: string
  guardianName?: string
  guardianPhone?: string
  guardianRelation?: string
  emergencyContacts?: IEmergencyContact[]
  communicationHistory?: ICommunicationLogEntry[]
  address: string
  city: string
  state: string
  country?: string
  countryCode?: string
  stateCode?: string
  cityId?: string
  pincode: string
  academicHistory?: Record<string, unknown>
  bloodGroup?: string
  medicalNotes?: string
  allergies?: string
  medications?: string
  specialNeeds?: string
  health?: IStudentHealthData
  feePlanId?: string
  scholarships?: IStudentScholarship[]
  refunds?: IStudentRefund[]
  avatarUrl?: string
  photographUrl?: string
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
  statusHistory?: IStudentStatusHistoryEntry[]
  createdAt: string
  updatedAt: string
}

const emergencyContactSchema = {
  name: { type: String, required: true },
  relation: String,
  phone: { type: String, required: true },
  email: String,
}

const communicationLogSchema = {
  id: { type: String, required: true },
  date: { type: String, required: true },
  channel: { type: String, required: true },
  summary: { type: String, required: true },
  recordedBy: String,
}

const studentSchema = defineSchoolScopedSchema(
  {
    studentCode: { type: String, index: true },
    admissionNumber: { type: String, required: true },
    rollNumber: { type: String, required: true, index: true },
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    email: { type: String, index: true },
    phone: String,
    userId: { type: String, index: true },
    dateOfBirth: { type: String, required: true },
    gender: { type: String, required: true },
    nationality: String,
    religion: String,
    motherTongue: String,
    aadhaarNumber: String,
    class: { type: String, required: true, index: true },
    section: { type: String, required: true },
    campus: String,
    batch: String,
    program: String,
    academicYear: String,
    semester: String,
    subjects: { type: [String], default: undefined },
    coreSubjects: { type: [String], default: undefined },
    electiveSubjects: { type: [String], default: undefined },
    classTeacherId: String,
    classTeacherName: String,
    sectionCoordinatorId: String,
    sectionCoordinatorName: String,
    documents: { type: Object, default: undefined },
    parentId: String,
    parentName: String,
    familyId: { type: String, index: true },
    guardianName: String,
    guardianPhone: String,
    guardianRelation: String,
    emergencyContacts: { type: [emergencyContactSchema], default: undefined },
    communicationHistory: { type: [communicationLogSchema], default: undefined },
    address: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    country: String,
    countryCode: String,
    stateCode: String,
    cityId: String,
    pincode: { type: String, required: true },
    academicHistory: { type: Object, default: undefined },
    bloodGroup: String,
    medicalNotes: String,
    allergies: String,
    medications: String,
    specialNeeds: String,
    health: { type: Object, default: undefined },
    feePlanId: String,
    scholarships: { type: [Object], default: undefined },
    refunds: { type: [Object], default: undefined },
    avatarUrl: String,
    photographUrl: String,
    biometricRef: String,
    hostelRequired: Boolean,
    hostelBlock: String,
    hostelRoom: String,
    transportRequired: Boolean,
    transportRoute: String,
    transportStop: String,
    admissionId: { type: String, index: true },
    enquiryId: { type: String, index: true },
    applicationNumber: { type: String, index: true },
    registrationMode: String,
    createdBy: String,
    status: { type: String, default: 'active', index: true },
    enrollmentDate: { type: String, required: true },
    withdrawalDate: String,
    transferDate: String,
    dropoutDate: String,
    graduationDate: String,
    statusHistory: { type: [Object], default: undefined },
  },
  'students',
)

export const StudentModel = model<IStudent>('Student', studentSchema)
