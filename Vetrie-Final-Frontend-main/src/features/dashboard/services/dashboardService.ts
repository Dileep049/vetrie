import type { DashboardData } from '../types'
import type { UserRole } from '@/types/auth'
import { apiGet } from '@/lib/http'

export const dashboardService = {
  async getDashboard(_role: UserRole, _schoolName?: string): Promise<DashboardData> {
    return apiGet<DashboardData>('/dashboard')
  },
}
