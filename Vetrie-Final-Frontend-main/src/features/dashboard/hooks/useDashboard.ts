import { useQuery } from '@tanstack/react-query'
import { dashboardService } from '../services/dashboardService'
import type { UserRole } from '@/types/auth'

export const dashboardKeys = {
  all: ['dashboard'] as const,
  data: (role: UserRole, schoolName?: string) => [...dashboardKeys.all, role, schoolName] as const,
}

export function useDashboard(role: UserRole, schoolName?: string) {
  return useQuery({
    queryKey: dashboardKeys.data(role, schoolName),
    queryFn: () => dashboardService.getDashboard(role, schoolName),
    enabled: !!role,
  })
}
