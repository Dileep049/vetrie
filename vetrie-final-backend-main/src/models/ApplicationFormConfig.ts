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

export const DEFAULT_MERIT_CRITERIA: IMeritCriteria = {
  academicWeight: 40,
  testWeight: 30,
  interviewWeight: 20,
  extracurricularWeight: 10,
}

export interface IApplicationFormConfig {
  id: string
  tenantId: string
  schoolId: string
  fields: IApplicationFormField[]
  meritCriteria?: IMeritCriteria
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

const schema = defineTenantScopedSchema(
  {
    schoolId: { type: String, required: true, index: true },
    fields: { type: [fieldSchema], default: [] },
    meritCriteria: { type: meritCriteriaSchema, default: () => ({ ...DEFAULT_MERIT_CRITERIA }) },
  },
  'application_form_configs',
  [{ schoolId: 1 }],
)

export const ApplicationFormConfigModel = model<IApplicationFormConfig>(
  'ApplicationFormConfig',
  schema,
)
