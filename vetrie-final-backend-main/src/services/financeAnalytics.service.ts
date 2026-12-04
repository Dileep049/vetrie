import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { FeePaymentModel } from '../models/FeePayment.js'
import { TransactionModel } from '../models/Transaction.js'

const ANALYTICS_CATEGORY_COLORS = ['#3B82F6', '#EF4444', '#F59E0B', '#16A34A', '#8B5CF6', '#EC4899']
const ANALYTICS_STATUS_COLORS: Record<string, string> = {
  paid: '#16A34A',
  partial: '#F59E0B',
  pending: '#3B82F6',
  overdue: '#EF4444',
}
const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function formatInr(amount: number) {
  return `₹${amount.toLocaleString('en-IN')}`
}

function monthKeyFromDate(value: unknown) {
  const date = new Date(String(value ?? ''))
  if (Number.isNaN(date.getTime())) return null
  return {
    key: `${date.getFullYear()}-${String(date.getMonth()).padStart(2, '0')}`,
    label: MONTH_LABELS[date.getMonth()] ?? '—',
  }
}

export const financeAnalyticsService = {
  async getAnalytics(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const transactions = await TransactionModel.find(tenantFilter).lean()
    const payments = await FeePaymentModel.find(tenantFilter).lean()

    const income = transactions
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0)
    const expense = transactions
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0)
    const feesCollected = payments.reduce(
      (sum, p) => sum + (Number(p.paidAmount ?? p.amountPaid) || 0),
      0,
    )

    const revenueTrendMap = new Map<string, { month: string; income: number; expense: number }>()
    for (const transaction of transactions) {
      const month = monthKeyFromDate(transaction.date ?? transaction.createdAt)
      if (!month) continue
      const entry = revenueTrendMap.get(month.key) ?? { month: month.label, income: 0, expense: 0 }
      const amount = Number(transaction.amount) || 0
      if (transaction.type === 'income') entry.income += amount
      if (transaction.type === 'expense') entry.expense += amount
      revenueTrendMap.set(month.key, entry)
    }

    const feeCollectionMap = new Map<string, { month: string; collected: number; target: number }>()
    for (const payment of payments) {
      const month = monthKeyFromDate(payment.paidAt ?? payment.createdAt)
      if (!month) continue
      const entry = feeCollectionMap.get(month.key) ?? { month: month.label, collected: 0, target: 0 }
      entry.collected += Number(payment.paidAmount ?? payment.amountPaid) || 0
      entry.target += Number(payment.totalAmount) || 0
      feeCollectionMap.set(month.key, entry)
    }

    const expenseByCategoryMap = new Map<string, number>()
    for (const transaction of transactions.filter((t) => t.type === 'expense')) {
      const category = String(transaction.category || 'Other')
      expenseByCategoryMap.set(
        category,
        (expenseByCategoryMap.get(category) ?? 0) + (Number(transaction.amount) || 0),
      )
    }

    const feeStatusMap = new Map<string, number>()
    for (const payment of payments) {
      const status = String(payment.status || 'pending')
      feeStatusMap.set(status, (feeStatusMap.get(status) ?? 0) + 1)
    }

    return {
      kpis: [
        { id: 'income', label: 'Total Income', value: formatInr(income), change: '—', trend: 'up', color: '#16A34A' },
        { id: 'expense', label: 'Total Expenses', value: formatInr(expense), change: '—', trend: 'down', color: '#EF4444' },
        { id: 'net', label: 'Net Balance', value: formatInr(income - expense), change: '—', trend: income >= expense ? 'up' : 'down', color: '#3B82F6' },
        { id: 'fees', label: 'Fees Collected', value: formatInr(feesCollected), change: '—', trend: 'up', color: '#F59E0B' },
      ],
      revenueTrend: Array.from(revenueTrendMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, value]) => value)
        .slice(-6),
      feeCollection: Array.from(feeCollectionMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, value]) => value)
        .slice(-6),
      expenseByCategory: Array.from(expenseByCategoryMap.entries()).map(([category, amount], index) => ({
        category,
        amount,
        color: ANALYTICS_CATEGORY_COLORS[index % ANALYTICS_CATEGORY_COLORS.length],
      })),
      feeStatusBreakdown: Array.from(feeStatusMap.entries()).map(([status, count]) => ({
        status: status.charAt(0).toUpperCase() + status.slice(1),
        count,
        color: ANALYTICS_STATUS_COLORS[status] ?? '#6B7280',
      })),
    }
  },
}
