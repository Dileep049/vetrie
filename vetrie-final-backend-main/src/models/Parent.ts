import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IParent {
  id: string
  tenantId: string
  schoolId: string
  firstName: string
  lastName: string
  email: string
  phone: string
  alternatePhone?: string
  emergencyContact?: string
  relation: 'father' | 'mother' | 'guardian' | 'other'
  occupation?: string
  familyId?: string
  childrenIds: string[]
  childrenNames?: string[]
  address: string
  city: string
  state: string
  pincode: string
  status: 'active' | 'inactive'
  createdAt: string
  updatedAt: string
}

const parentSchema = defineSchoolScopedSchema(
  {
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, required: true },
    alternatePhone: String,
    emergencyContact: String,
    relation: { type: String, required: true },
    occupation: String,
    familyId: { type: String, index: true },
    childrenIds: { type: [String], default: [] },
    childrenNames: { type: [String], default: [] },
    address: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    pincode: { type: String, required: true },
    status: { type: String, default: 'active' },
  },
  'parents',
)

export const ParentModel = model<IParent>('Parent', parentSchema)
