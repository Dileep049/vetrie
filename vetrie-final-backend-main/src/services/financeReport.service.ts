import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { FeePaymentModel } from '../models/FeePayment.js'
import { SchoolModel } from '../models/School.js'
import { TransactionModel } from '../models/Transaction.js'
import { paginate, parseListQuery, sortItems } from '../utils/response.js'

const REPORT_TITLES: Record<string, string> = {
  fee_collection: 'Fee Collection Report',
  expense_summary: 'Expense Summary',
  income_statement: 'Income Statement',
  outstanding_fees: 'Outstanding Fees',
}

async function buildReport(
  type: string,
  tenantFilter: Record<string, unknown>,
  req: AuthRequest,
) {
  const transactions = await TransactionModel.find(tenantFilter).lean()
  const payments = await FeePaymentModel.find(tenantFilter).lean()
  const now = new Date().toISOString()
  const user = req.user as { email?: string; firstName?: string; lastName?: string } | undefined
  const generatedBy = user
    ? `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.email
    : undefined

  let summary: Record<string, number> = {}

  if (type === 'fee_collection') {
    const totalCollected = payments.reduce(
      (sum, payment) => sum + (Number(payment.paidAmount ?? payment.amountPaid) || 0),
      0,
    )
    summary = {
      totalCollected,
      payments: payments.filter((payment) => (Number(payment.paidAmount ?? payment.amountPaid) || 0) > 0).length,
      partial: payments.filter((payment) => payment.status === 'partial').length,
      outstanding: payments.reduce((sum, payment) => sum + (Number(payment.dueAmount) || 0), 0),
    }
  } else if (type === 'expense_summary') {
    const expenses = transactions.filter((transaction) => transaction.type === 'expense')
    summary = {
      totalExpense: expenses.reduce((sum, transaction) => sum + (Number(transaction.amount) || 0), 0),
      categories: new Set(expenses.map((transaction) => String(transaction.category || 'Other'))).size,
      transactions: expenses.length,
    }
  } else if (type === 'income_statement') {
    const totalIncome = transactions
      .filter((transaction) => transaction.type === 'income')
      .reduce((sum, transaction) => sum + (Number(transaction.amount) || 0), 0)
    const totalExpense = transactions
      .filter((transaction) => transaction.type === 'expense')
      .reduce((sum, transaction) => sum + (Number(transaction.amount) || 0), 0)
    summary = { totalIncome, totalExpense, netBalance: totalIncome - totalExpense }
  } else if (type === 'outstanding_fees') {
    const outstanding = payments.filter((payment) =>
      ['pending', 'partial', 'overdue'].includes(String(payment.status)),
    )
    summary = {
      students: outstanding.length,
      pending: payments.filter((payment) => payment.status === 'pending').length,
      overdue: payments.filter((payment) => payment.status === 'overdue').length,
      totalDue: outstanding.reduce((sum, payment) => sum + (Number(payment.dueAmount) || 0), 0),
    }
  } else {
    summary = { records: transactions.length + payments.length }
  }

  const schoolId = String(tenantFilter.schoolId ?? req.user?.schoolId ?? '')
  const schoolDoc = schoolId
    ? await SchoolModel.findOne({ id: schoolId })
        .select('name code address city state country phone email logo branding')
        .lean()
    : null

  return {
    id: `rpt-${type}-${Date.now()}`,
    tenantId: String(tenantFilter.tenantId ?? req.user?.tenantId ?? ''),
    schoolId,
    type,
    title: REPORT_TITLES[type] ?? `${type.replace(/_/g, ' ')} Report`,
    generatedAt: now,
    generatedBy,
    school: schoolDoc
      ? {
          name: schoolDoc.name,
          code: schoolDoc.code,
          address: [schoolDoc.address, schoolDoc.city, schoolDoc.state, schoolDoc.country].filter(Boolean).join(', '),
          phone: schoolDoc.phone ?? '',
          email: schoolDoc.email ?? '',
          logoUrl: schoolDoc.branding?.logoUrl || schoolDoc.logo || '',
        }
      : undefined,
    summary,
    createdAt: now,
  }
}

export const financeReportService = {
  async listReports(req: AuthRequest, query: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const { page, limit } = parseListQuery(query)
    const types = ['fee_collection', 'expense_summary', 'income_statement', 'outstanding_fees']
    const reports = await Promise.all(types.map((type) => buildReport(type, tenantFilter, req)))
    const sorted = sortItems(reports, 'generatedAt', 'desc')
    return paginate(sorted, page, limit)
  },

  async generateReport(req: AuthRequest, type: string) {
    const tenantFilter = buildTenantFilter(req)
    return buildReport(type, tenantFilter, req)
  },
}
