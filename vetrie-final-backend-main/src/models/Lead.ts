import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface ILead {
  id: string
  tenantId: string
  schoolId: string
  name: string
  email: string
  phone: string
  source: string
  status: string
  interestedClass?: string
  assignedTo?: string
  notes?: string
  followUpDate?: string
  createdAt: string
  updatedAt: string
}

const leadSchema = defineSchoolScopedSchema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, required: true },
    source: { type: String, required: true },
    status: { type: String, default: 'new', index: true },
    interestedClass: String,
    assignedTo: String,
    notes: String,
    followUpDate: String,
  },
  'leads',
  [{ status: 1 }],
)

export const LeadModel = model<ILead>('Lead', leadSchema)
