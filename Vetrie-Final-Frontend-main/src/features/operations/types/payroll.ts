export type PayrollRunStatus = 'draft' | 'processed' | 'paid'
export type PayslipStatus = 'pending' | 'paid'

export interface PayrollRun {
  id: string
  tenantId: string
  schoolId: string
  month: string
  label: string
  status: PayrollRunStatus
  employeeCount: number
  totalAmount: number
  processedAt?: string
  createdAt: string
  updatedAt: string
}

export interface Payslip {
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
  status: PayslipStatus
  paidAt?: string
  createdAt: string
  updatedAt: string
}
