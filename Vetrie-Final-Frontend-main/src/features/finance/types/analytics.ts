export interface AnalyticsKPI {
  id: string
  label: string
  value: string
  change: string
  trend: 'up' | 'down'
  color: string
}

export interface AnalyticsDashboard {
  kpis: AnalyticsKPI[]
  revenueTrend: { month: string; income: number; expense: number }[]
  feeCollection: { month: string; collected: number; target: number }[]
  expenseByCategory: { category: string; amount: number; color: string }[]
  feeStatusBreakdown: { status: string; count: number; color: string }[]
}
