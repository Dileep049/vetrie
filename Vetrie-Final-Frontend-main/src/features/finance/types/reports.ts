export type ReportType =
  | 'fee_collection'
  | 'expense_summary'
  | 'income_statement'
  | 'outstanding_fees'

export interface GeneratedReport {
  id: string
  tenantId: string
  schoolId: string
  type: ReportType
  title: string
  generatedAt: string
  generatedBy?: string
  school?: {
    name?: string
    code?: string
    address?: string
    phone?: string
    email?: string
    logoUrl?: string
  }
  summary: Record<string, string | number>
  createdAt: string
}

export const REPORT_DEFINITIONS: { type: ReportType; title: string; description: string }[] = [
  { type: 'fee_collection', title: 'Fee Collection Report', description: 'Summary of all fee payments received in the period.' },
  { type: 'expense_summary', title: 'Expense Summary', description: 'Breakdown of expenses by category.' },
  { type: 'income_statement', title: 'Income Statement', description: 'Income vs expenses for the current academic year.' },
  { type: 'outstanding_fees', title: 'Outstanding Fees', description: 'Students with pending or overdue fee payments.' },
]
