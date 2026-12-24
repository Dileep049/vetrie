import { model } from 'mongoose'
import { defineTenantScopedSchema } from './base.js'

export interface IApplicationFormField {
  key: string
  label: string
  type: 'text' | 'email' | 'tel' | 'date' | 'select' | 'textarea' | 'number'
  enabled: boolean
  required: boolean
  options?: string[]
  order: number
}

export interface IMeritCriteria {
  academicWeight: number
  testWeight: number
  interviewWeight: number
  extracurricularWeight: number
}

export interface IRequiredDocumentConfig {
  key: string
  label: string
  description?: string
  required: boolean
  mandatoryForTest: boolean
  mandatoryForEnrollment: boolean
  acceptedFormats: string[]
  maxSizeMb: number
  applicableGrades?: string[]
  enabled: boolean
  order: number
}

export interface IAdmissionWorkflowConfig {
  registrationFeeRequired: boolean
  mandatoryDocumentsRequired: boolean
  admissionTestRequired: boolean
  gradesWithoutTest: string[]
  interviewRequired: boolean
  applicationLinkExpiryDays: number
}

export const DEFAULT_MERIT_CRITERIA: IMeritCriteria = {
  academicWeight: 40,
  testWeight: 30,
  interviewWeight: 20,
  extracurricularWeight: 10,
}

export const DEFAULT_WORKFLOW_CONFIG: IAdmissionWorkflowConfig = {
  registrationFeeRequired: true,
  mandatoryDocumentsRequired: true,
  admissionTestRequired: true,
  gradesWithoutTest: [],
  interviewRequired: true,
  applicationLinkExpiryDays: 14,
}

export const DEFAULT_REQUIRED_DOCUMENTS: IRequiredDocumentConfig[] = [
  {
    key: 'birth_certificate',
    label: 'Birth Certificate',
    description: 'Official municipal or hospital birth certificate of the applicant',
    required: true,
    mandatoryForTest: true,
    mandatoryForEnrollment: true,
    acceptedFormats: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    maxSizeMb: 5,
    enabled: true,
    order: 1,
  },
  {
    key: 'previous_marksheet',
    label: 'Previous Academic Marksheet / Report Card',
    description: 'Most recent academic transcript or progress report',
    required: true,
    mandatoryForTest: true,
    mandatoryForEnrollment: true,
    acceptedFormats: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    maxSizeMb: 5,
    enabled: true,
    order: 2,
  },
  {
    key: 'passport_photo',
    label: 'Applicant Photograph',
    description: 'Recent passport-size colour photograph',
    required: true,
    mandatoryForTest: true,
    mandatoryForEnrollment: true,
    acceptedFormats: ['image/jpeg', 'image/png', 'image/webp'],
    maxSizeMb: 5,
    enabled: true,
    order: 3,
  },
  {
    key: 'parent_id_proof',
    label: 'Parent / Guardian ID Proof',
    description: 'Government-issued photo ID of parent or legal guardian',
    required: true,
    mandatoryForTest: true,
    mandatoryForEnrollment: true,
    acceptedFormats: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    maxSizeMb: 5,
    enabled: true,
    order: 4,
  },
  {
    key: 'transfer_certificate',
    label: 'Transfer Certificate (TC)',
    description: 'Transfer or leaving certificate from the previous school',
    required: false,
    mandatoryForTest: false,
    mandatoryForEnrollment: true,
    acceptedFormats: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    maxSizeMb: 5,
    enabled: true,
    order: 5,
  },
  {
    key: 'address_proof',
    label: 'Residence / Address Proof',
    description: 'Utility bill, passport, or official address proof',
    required: false,
    mandatoryForTest: false,
    mandatoryForEnrollment: true,
    acceptedFormats: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    maxSizeMb: 5,
    enabled: true,
    order: 6,
  },
]

export interface IApplicationFormConfig {
  id: string
  tenantId: string
  schoolId: string
  fields: IApplicationFormField[]
  meritCriteria?: IMeritCriteria
  requiredDocuments?: IRequiredDocumentConfig[]
  workflowConfig?: IAdmissionWorkflowConfig
  createdAt: string
  updatedAt: string
}

export const DEFAULT_APPLICATION_FIELDS: IApplicationFormField[] = [
  { key: 'applicantFirstName', label: 'Student first name', type: 'text', enabled: true, required: true, order: 1 },
  { key: 'applicantLastName', label: 'Student last name', type: 'text', enabled: true, required: true, order: 2 },
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date', enabled: true, required: true, order: 3 },
  { key: 'gender', label: 'Gender', type: 'select', enabled: true, required: true, options: ['male', 'female', 'other'], order: 4 },
  { key: 'applyingForClass', label: 'Applying for class', type: 'text', enabled: true, required: true, order: 5 },
  { key: 'bloodGroup', label: 'Blood group', type: 'text', enabled: true, required: false, order: 6 },
  { key: 'nationality', label: 'Nationality', type: 'text', enabled: true, required: false, order: 7 },
  { key: 'aadhaarNumber', label: 'Aadhaar number', type: 'text', enabled: true, required: false, order: 8 },
  { key: 'motherTongue', label: 'Mother tongue', type: 'text', enabled: false, required: false, order: 9 },
  { key: 'currentAddress', label: 'Current address', type: 'textarea', enabled: true, required: false, order: 10 },
  { key: 'permanentAddress', label: 'Permanent address', type: 'textarea', enabled: false, required: false, order: 11 },
  { key: 'parentName', label: 'Parent / guardian name', type: 'text', enabled: true, required: true, order: 12 },
  { key: 'parentPhone', label: 'Parent phone', type: 'tel', enabled: true, required: true, order: 13 },
  { key: 'parentEmail', label: 'Parent email', type: 'email', enabled: true, required: true, order: 14 },
  { key: 'previousInstitution', label: 'Previous school', type: 'text', enabled: true, required: false, order: 15 },
  { key: 'notes', label: 'Additional notes', type: 'textarea', enabled: true, required: false, order: 16 },
]

const fieldSchema = {
  key: { type: String, required: true },
  label: { type: String, required: true },
  type: { type: String, required: true },
  enabled: { type: Boolean, default: true },
  required: { type: Boolean, default: false },
  options: [String],
  order: { type: Number, default: 0 },
}

const meritCriteriaSchema = {
  academicWeight: { type: Number, default: 40 },
  testWeight: { type: Number, default: 30 },
  interviewWeight: { type: Number, default: 20 },
  extracurricularWeight: { type: Number, default: 10 },
}

const requiredDocumentSchema = {
  key: { type: String, required: true },
  label: { type: String, required: true },
  description: String,
  required: { type: Boolean, default: true },
  mandatoryForTest: { type: Boolean, default: true },
  mandatoryForEnrollment: { type: Boolean, default: true },
  acceptedFormats: { type: [String], default: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] },
  maxSizeMb: { type: Number, default: 5 },
  applicableGrades: [String],
  enabled: { type: Boolean, default: true },
  order: { type: Number, default: 0 },
}

const workflowConfigSchema = {
  registrationFeeRequired: { type: Boolean, default: true },
  mandatoryDocumentsRequired: { type: Boolean, default: true },
  admissionTestRequired: { type: Boolean, default: true },
  gradesWithoutTest: { type: [String], default: [] },
  interviewRequired: { type: Boolean, default: true },
  applicationLinkExpiryDays: { type: Number, default: 14 },
}

const schema = defineTenantScopedSchema(
  {
    schoolId: { type: String, required: true, index: true },
    fields: { type: [fieldSchema], default: [] },
    meritCriteria: { type: meritCriteriaSchema, default: () => ({ ...DEFAULT_MERIT_CRITERIA }) },
    requiredDocuments: {
      type: [requiredDocumentSchema],
      default: () => DEFAULT_REQUIRED_DOCUMENTS.map((d) => ({ ...d })),
    },
    workflowConfig: {
      type: workflowConfigSchema,
      default: () => ({ ...DEFAULT_WORKFLOW_CONFIG }),
    },
  },
  'application_form_configs',
)

export const ApplicationFormConfigModel = model<IApplicationFormConfig>(
  'ApplicationFormConfig',
  schema,
)
