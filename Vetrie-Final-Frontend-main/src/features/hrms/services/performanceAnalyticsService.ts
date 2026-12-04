import { apiGet } from '@/lib/http'
import type { PerformanceAnalytics } from '../types/performance'

export const performanceAnalyticsService = {
  async getDashboard(params: { cycle?: string; tenantId?: string; schoolId?: string } = {}) {
    return apiGet<PerformanceAnalytics>('/hrms/performance-analytics', params)
  },
}
