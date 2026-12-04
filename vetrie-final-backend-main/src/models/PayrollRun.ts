import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IPayrollRun {
  id: string
  tenantId: string
  schoolId: string
  month: string
  label: string
  title?: string
  status: string
  employeeCount: number
  totalAmount: number
  processedAt?: string
  createdAt: string
  updatedAt: string
}

const payrollRunSchema = defineSchoolScopedSchema(
  {
    month: { type: String, required: true, index: true },
    label: { type: String, required: true },
    title: String,
    status: { type: String, default: 'draft', index: true },
    employeeCount: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 },
    processedAt: String,
  },
  'payroll_runs',
  [{ status: 1 }],
)

export const PayrollRunModel = model<IPayrollRun>('PayrollRun', payrollRunSchema)
