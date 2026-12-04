import { useQuery } from '@tanstack/react-query'
import { performanceAnalyticsService } from '../services/performanceAnalyticsService'

type Scope = { tenantId?: string; schoolId?: string }

export const performanceKeys = {
  all: ['hrms-performance'] as const,
  dashboard: (params: Scope & { cycle?: string }) => [...performanceKeys.all, 'dashboard', params] as const,
}

export function usePerformanceAnalytics(params: Scope & { cycle?: string } = {}) {
  return useQuery({
    queryKey: performanceKeys.dashboard(params),
    queryFn: () => performanceAnalyticsService.getDashboard(params),
    staleTime: 0,
  })
}
