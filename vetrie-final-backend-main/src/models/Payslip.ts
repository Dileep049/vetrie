import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IPayslip {
  id: string
  tenantId: string
  schoolId: string
  payrollRunId: string
  staffId: string
  staffName: string
  employeeId: string
  month: string
  basicSalary: number
  allowances: number
  deductions: number
  netSalary: number
  status: string
  paidAt?: string
  createdAt: string
  updatedAt: string
}

const payslipSchema = defineSchoolScopedSchema(
  {
    payrollRunId: { type: String, required: true, index: true },
    staffId: { type: String, required: true, index: true },
    staffName: { type: String, required: true },
    employeeId: { type: String, required: true },
    month: { type: String, required: true },
    basicSalary: { type: Number, required: true },
    allowances: { type: Number, default: 0 },
    deductions: { type: Number, default: 0 },
    netSalary: { type: Number, required: true },
    status: { type: String, default: 'pending' },
    paidAt: String,
  },
  'payslips',
)

export const PayslipModel = model<IPayslip>('Payslip', payslipSchema)
