import { Schema, model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

const contactLogEntrySchema = new Schema(
  {
    contactedAt: { type: String, required: true },
    method: { type: String, required: true },
    contactedBy: String,
    response: { type: String, required: true },
    notes: String,
    nextFollowUpDate: String,
  },
  { _id: false },
)

const testExamSubjectSchema = new Schema(
  {
    name: { type: String, required: true },
    maxMarks: Number,
    score: Number,
    isCustom: Boolean,
  },
  { _id: false },
)

const nestedObjectSchema = new Schema({}, { _id: false, strict: false })

export interface IAdmission {
  id: string
  tenantId: string
  schoolId: string
  enquiryId: string
  applicationNumber?: string
  applicantFirstName: string
  applicantLastName: string
  dateOfBirth?: string
  gender?: 'male' | 'female' | 'other'
  applyingForClass: string
  preferredAcademicYear?: string
  currentCity?: string
  state?: string
  country?: string
  bloodGroup?: string
  nationality?: string
  religion?: string
  aadhaarNumber?: string
  motherTongue?: string
  identificationMarks?: string
  parentName: string
  parentEmail: string
  parentPhone: string
  parents?: Record<string, unknown>
  permanentAddress?: string
  currentAddress?: string
  address?: string
  city?: string
  pincode?: string
  academicHistory?: Record<string, unknown>
  hostelRequired?: boolean
  transportRequired?: boolean
  status: string
  source: string
  campaignName?: string
  referralName?: string
  counsellorAssigned?: string
  followUpDate?: string
  creAssigned?: string
  crmReviewer?: string
  contactLog?: Record<string, unknown>[]
  lastContactedAt?: string
  lastContactMethod?: string
  lastContactResponse?: string
  counselling?: Record<string, unknown>
  campusVisitDate?: string
  campusVisitTime?: string
  campusVisitType?: string
  campusVisitAttendees?: string
  campusVisitNotes?: string
  campusVisitCompleted?: boolean
  campusTourId?: string
  applicationToken?: string
  applicationLinkSentAt?: string
  applicationFormData?: Record<string, unknown>
  registrationFeeAmount?: number
  registrationFeeDate?: string
  registrationFeeMode?: string
  registrationFeeReference?: string
  registrationFeeConfirmed?: boolean
  registrationFeeConfirmedBy?: string
  applicationIssuedAt?: string
  applicationIssuedVia?: string
  applicationDeadline?: string
  applicationLinkShared?: boolean
  applicationSubmittedAt?: string
  documentsReceived?: Record<string, unknown>
  applicationAcknowledged?: boolean
  verificationStatus?: string
  verifiedAt?: string
  verifiedBy?: string
  verification?: Record<string, unknown>
  eligibility?: Record<string, unknown>
  test?: Record<string, unknown>
  interview?: Record<string, unknown>
  interviewDate?: string
  evaluation?: Record<string, unknown>
  offerSentAt?: string
  offerApprovedBy?: string
  offerSentVia?: string
  offerLetterNotes?: string
  feePaymentStatus?: string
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

const admissionSchema = defineSchoolScopedSchema(
  {
    enquiryId: { type: String, required: true, index: true },
    applicationNumber: String,
    applicantFirstName: { type: String, required: true },
    applicantLastName: { type: String, required: true },
    dateOfBirth: { type: String, default: '' },
    gender: { type: String, default: 'other' },
    applyingForClass: { type: String, required: true },
    preferredAcademicYear: String,
    currentCity: String,
    state: String,
    country: String,
    bloodGroup: String,
    nationality: String,
    religion: String,
    aadhaarNumber: String,
    motherTongue: String,
    identificationMarks: String,
    parentName: { type: String, required: true },
    parentEmail: { type: String, required: true },
    parentPhone: { type: String, required: true },
    parents: nestedObjectSchema,
    permanentAddress: String,
    currentAddress: String,
    address: String,
    city: String,
    pincode: String,
    academicHistory: nestedObjectSchema,
    hostelRequired: Boolean,
    transportRequired: Boolean,
    status: { type: String, required: true, index: true },
    source: { type: String, required: true },
    campaignName: String,
    referralName: String,
    counsellorAssigned: String,
    followUpDate: String,
    creAssigned: String,
    crmReviewer: String,
    contactLog: [contactLogEntrySchema],
    lastContactedAt: String,
    lastContactMethod: String,
    lastContactResponse: String,
    counselling: nestedObjectSchema,
    campusVisitDate: String,
    campusVisitTime: String,
    campusVisitType: String,
    campusVisitAttendees: String,
    campusVisitNotes: String,
    campusVisitCompleted: Boolean,
    campusTourId: { type: String, index: true },
    applicationToken: { type: String, index: true, sparse: true },
    applicationLinkSentAt: String,
    applicationFormData: nestedObjectSchema,
    registrationFeeAmount: Number,
    registrationFeeDate: String,
    registrationFeeMode: String,
    registrationFeeReference: String,
    registrationFeeConfirmed: Boolean,
    registrationFeeConfirmedBy: String,
    applicationIssuedAt: String,
    applicationIssuedVia: String,
    applicationDeadline: String,
    applicationLinkShared: Boolean,
    applicationSubmittedAt: String,
    documentsReceived: nestedObjectSchema,
    applicationAcknowledged: Boolean,
    verificationStatus: String,
    verifiedAt: String,
    verifiedBy: String,
    verification: nestedObjectSchema,
    eligibility: nestedObjectSchema,
    test: new Schema(
      {
        testId: String,
        testDate: String,
        testTime: String,
        testMode: String,
        testCenter: String,
        hallTicketNumber: String,
        invigilatorName: String,
        examSubjects: [testExamSubjectSchema],
        attendanceStatus: String,
        mathematicsScore: Number,
        scienceScore: Number,
        englishScore: Number,
        logicalReasoningScore: Number,
        generalKnowledgeScore: Number,
        totalScore: Number,
        percentage: Number,
        rank: Number,
        resultStatus: String,
      },
      { _id: false },
    ),
    interview: nestedObjectSchema,
    interviewDate: String,
    evaluation: nestedObjectSchema,
    offerSentAt: String,
    offerApprovedBy: String,
    offerSentVia: String,
    offerLetterNotes: String,
    feePaymentStatus: String,
    feeAmount: Number,
    feePaidDate: String,
    feePaymentMode: String,
    feePaymentReference: String,
    feeConfirmedBy: String,
    enrollmentNumber: String,
    enrollmentDate: String,
    allocatedClass: String,
    allocatedSection: String,
    allocatedBatch: String,
    rollNumber: String,
    notes: String,
    remarks: String,
    enrolledStudentId: String,
    enrolledParentId: String,
  },
  'admissions',
  [{ status: 1 }, { enquiryId: 1 }],
)

export const AdmissionModel = model<IAdmission>('Admission', admissionSchema)
