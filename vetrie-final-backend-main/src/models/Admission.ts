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

const admissionDocumentVersionSchema = new Schema(
  {
    version: { type: Number, required: true },
    fileName: String,
    fileUrl: String,
    mimeType: String,
    sizeBytes: Number,
    uploadedAt: String,
    uploadedByRole: String,
    verificationStatus: String,
    rejectionReason: String,
  },
  { _id: false },
)

const admissionDocumentSchema = new Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    required: { type: Boolean, default: true },
    fileName: String,
    fileUrl: String,
    mimeType: String,
    sizeBytes: Number,
    uploadedAt: String,
    uploadedByRole: String,
    receiptStatus: { type: String, default: 'not_uploaded' },
    verificationStatus: { type: String, default: 'not_uploaded' },
    rejectionReason: String,
    correctionInstructions: String,
    verifiedBy: String,
    verifiedAt: String,
    remarks: String,
    versions: { type: [admissionDocumentVersionSchema], default: [] },
  },
  { _id: false },
)

const nestedObjectSchema = new Schema({}, { _id: false, strict: false })

const admissionTimelineEntrySchema = new Schema(
  {
    id: { type: String, required: true },
    stage: String,
    action: { type: String, required: true },
    title: { type: String, required: true },
    description: String,
    performedBy: String,
    performedAt: { type: String, required: true },
    metadata: nestedObjectSchema,
  },
  { _id: false },
)

export interface IAdmissionDocumentVersion {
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

export interface IAdmissionDocument {
  key: string
  label: string
  required: boolean
  fileName?: string
  fileUrl?: string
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
  versions?: IAdmissionDocumentVersion[]
}

export interface IAdmissionTimelineEntry {
  id: string
  stage?: string
  action: string
  title: string
  description?: string
  performedBy?: string
  performedAt: string
  metadata?: Record<string, unknown>
}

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
  countryCode?: string
  stateCode?: string
  cityId?: string
  bloodGroup?: string
  nationality?: string
  religion?: string
  aadhaarNumber?: string
  motherTongue?: string
  identificationMarks?: string
  parentName: string
  parentEmail: string
  parentPhone: string
  familyId?: string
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
  applicationTokenExpiresAt?: string
  applicationLinkSentAt?: string
  applicationLinkSentBy?: string
  applicationPreviewReconfirmed?: boolean
  applicationPreviewReconfirmedAt?: string
  applicationPreviewReconfirmedBy?: string
  applicationPreviewSnapshotHash?: string
  applicationDraftData?: Record<string, unknown>
  applicationFormData?: Record<string, unknown>
  applicationSubmittedBy?: string
  parentDeclarations?: {
    accurateInfo?: boolean
    termsAccepted?: boolean
    submittedAt?: string
    ipAddress?: string
  }
  registrationFeeAmount?: number
  registrationFeeDate?: string
  registrationFeeMode?: string
  registrationFeeReference?: string
  registrationFeeRemarks?: string
  registrationFeeRecordedBy?: string
  registrationFeeConfirmed?: boolean
  registrationFeeConfirmedBy?: string
  applicationIssuedAt?: string
  applicationIssuedVia?: string
  applicationDeadline?: string
  applicationLinkShared?: boolean
  applicationSubmittedAt?: string
  documentsReceived?: Record<string, unknown>
  documents?: IAdmissionDocument[]
  documentsVerificationMeta?: {
    allMandatoryVerified?: boolean
    confirmedBy?: string
    confirmedAt?: string
    remarks?: string
  }
  applicationAcknowledged?: boolean
  verificationStatus?: string
  verifiedAt?: string
  verifiedBy?: string
  verification?: Record<string, unknown>
  eligibility?: Record<string, unknown>
  isExemptFromTest?: boolean
  test?: Record<string, unknown>
  admissionTimeline?: IAdmissionTimelineEntry[]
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
  convertedAt?: string
  convertedBy?: string
  registrationMode?: 'enquiry' | 'admission' | 'direct'
  createdBy?: string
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
    countryCode: String,
    stateCode: String,
    cityId: String,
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
    applicationTokenExpiresAt: String,
    applicationLinkSentAt: String,
    applicationLinkSentBy: String,
    applicationPreviewReconfirmed: Boolean,
    applicationPreviewReconfirmedAt: String,
    applicationPreviewReconfirmedBy: String,
    applicationPreviewSnapshotHash: String,
    applicationDraftData: nestedObjectSchema,
    applicationFormData: nestedObjectSchema,
    applicationSubmittedBy: String,
    parentDeclarations: nestedObjectSchema,
    registrationFeeAmount: Number,
    registrationFeeDate: String,
    registrationFeeMode: String,
    registrationFeeReference: String,
    registrationFeeRemarks: String,
    registrationFeeRecordedBy: String,
    registrationFeeConfirmed: Boolean,
    registrationFeeConfirmedBy: String,
    applicationIssuedAt: String,
    applicationIssuedVia: String,
    applicationDeadline: String,
    applicationLinkShared: Boolean,
    applicationSubmittedAt: String,
    documentsReceived: nestedObjectSchema,
    documents: { type: [admissionDocumentSchema], default: [] },
    documentsVerificationMeta: nestedObjectSchema,
    applicationAcknowledged: Boolean,
    verificationStatus: String,
    verifiedAt: String,
    verifiedBy: String,
    verification: nestedObjectSchema,
    eligibility: nestedObjectSchema,
    isExemptFromTest: Boolean,
    test: new Schema(
      {
        testId: String,
        testName: String,
        testType: String,
        testDate: String,
        startTime: String,
        endTime: String,
        testTime: String,
        testMode: String,
        testCenter: String,
        meetingLink: String,
        hallTicketNumber: String,
        evaluatorId: String,
        evaluatorName: String,
        invigilatorName: String,
        maximumMarks: Number,
        instructions: String,
        remarks: String,
        calendarEventId: String,
        status: String,
        scheduledBy: String,
        scheduledAt: String,
        cancelledReason: String,
        publishedAt: String,
        scheduleHistory: [nestedObjectSchema],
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
    admissionTimeline: { type: [admissionTimelineEntrySchema], default: [] },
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
    familyId: { type: String, index: true },
    convertedAt: String,
    convertedBy: String,
    registrationMode: String,
    createdBy: String,
  },
  'admissions',
)

export const AdmissionModel = model<IAdmission>('Admission', admissionSchema)
