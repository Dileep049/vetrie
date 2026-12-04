import { model } from 'mongoose'
import { defineTenantScopedSchema } from './base.js'

export interface IHrApplicationFormField {
  key: string
  label: string
  type: 'text' | 'email' | 'tel' | 'date' | 'select' | 'textarea' | 'number'
  enabled: boolean
  required: boolean
  options?: string[]
  order: number
}

export interface IHrApplicationFormConfig {
  id: string
  tenantId: string
  schoolId: string
  fields: IHrApplicationFormField[]
  requiredDocs: string[]
  createdAt: string
  updatedAt: string
}

export const DEFAULT_HR_APPLICATION_FIELDS: IHrApplicationFormField[] = [
  { key: 'fullName', label: 'Full name', type: 'text', enabled: true, required: true, order: 1 },
  { key: 'email', label: 'Email', type: 'email', enabled: true, required: true, order: 2 },
  { key: 'phone', label: 'Phone', type: 'tel', enabled: true, required: true, order: 3 },
  { key: 'yearsOfExperience', label: 'Years of experience', type: 'number', enabled: true, required: false, order: 4 },
  { key: 'highestQualification', label: 'Highest qualification', type: 'text', enabled: true, required: true, order: 5 },
  {
    key: 'currentEmployer',
    label: 'Current / last employer',
    type: 'text',
    enabled: true,
    required: false,
    order: 6,
  },
  {
    key: 'expectedCtc',
    label: 'Expected CTC (annual)',
    type: 'number',
    enabled: true,
    required: false,
    order: 7,
  },
  {
    key: 'noticePeriodDays',
    label: 'Notice period (days)',
    type: 'number',
    enabled: true,
    required: false,
    order: 8,
  },
  {
    key: 'coverNote',
    label: 'Cover note / why you are a fit',
    type: 'textarea',
    enabled: true,
    required: false,
    order: 9,
  },
]

export const DEFAULT_HR_REQUIRED_DOCS = ['resume', 'photo', 'identityProof']

const fieldSchema = {
  key: { type: String, required: true },
  label: { type: String, required: true },
  type: { type: String, required: true },
  enabled: { type: Boolean, default: true },
  required: { type: Boolean, default: false },
  options: [String],
  order: { type: Number, default: 0 },
}

const schema = defineTenantScopedSchema(
  {
    schoolId: { type: String, required: true, index: true },
    fields: { type: [fieldSchema], default: [] },
    requiredDocs: { type: [String], default: () => [...DEFAULT_HR_REQUIRED_DOCS] },
  },
  'hr_application_form_configs',
  [{ schoolId: 1 }],
)

export const HrApplicationFormConfigModel = model<IHrApplicationFormConfig>(
  'HrApplicationFormConfig',
  schema,
)
