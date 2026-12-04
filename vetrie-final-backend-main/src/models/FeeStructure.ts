import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IFeeStructure {
  id: string
  tenantId: string
  schoolId: string
  name: string
  class: string
  amount: number
  academicYear: string
  dueDate: string
  status: string
  createdAt: string
  updatedAt: string
}

const feeStructureSchema = defineSchoolScopedSchema(
  {
    name: { type: String, required: true },
    class: { type: String, required: true },
    amount: { type: Number, required: true },
    academicYear: { type: String, required: true },
    dueDate: { type: String, required: true },
    status: { type: String, default: 'active' },
  },
  'fee_structures',
)

export const FeeStructureModel = model<IFeeStructure>('FeeStructure', feeStructureSchema)
