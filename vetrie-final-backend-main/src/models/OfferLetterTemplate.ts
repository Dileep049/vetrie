import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IOfferLetterTemplate {
  id: string
  tenantId: string
  schoolId: string
  subject: string
  body: string
  createdAt: string
  updatedAt: string
}

export const DEFAULT_OFFER_SUBJECT = 'Offer of Appointment — {{designation}} at {{schoolName}}'

export const DEFAULT_OFFER_BODY = `Dear {{candidateName}},

We are pleased to offer you the position of {{designation}} in the {{department}} department at {{schoolName}}.

Compensation (CTC): ₹{{ctc}}
Proposed joining date: {{joiningDate}}

{{notes}}

Please use the Accept or Reject buttons below this letter to respond.

Regards,
Human Resources
{{schoolName}}`

export const OFFER_LETTER_PLACEHOLDERS = [
  { key: 'candidateName', label: 'Selected candidate name' },
  { key: 'designation', label: 'Role / designation' },
  { key: 'department', label: 'Department' },
  { key: 'ctc', label: 'Offer CTC / salary' },
  { key: 'joiningDate', label: 'Proposed joining date' },
  { key: 'schoolName', label: 'School name' },
  { key: 'requisitionNumber', label: 'Requisition number' },
  { key: 'notes', label: 'Offer notes' },
] as const

const schema = defineSchoolScopedSchema(
  {
    subject: { type: String, required: true },
    body: { type: String, required: true },
  },
  'offer_letter_templates',
  [{ schoolId: 1 }],
)

export const OfferLetterTemplateModel = model<IOfferLetterTemplate>(
  'OfferLetterTemplate',
  schema,
)
