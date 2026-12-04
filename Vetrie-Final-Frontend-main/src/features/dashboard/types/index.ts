export interface DashboardStat {
  id: string
  label: string
  value: string | number
  change?: string
  trend?: 'up' | 'down'
  icon: string
  color: string
  path?: string
  permission?: string
}

export interface DashboardActivity {
  id: string
  action: string
  detail: string
  time: string
}

export interface DashboardEvent {
  id: string
  title: string
  date: string
  type: string
}

export interface DashboardData {
  stats: DashboardStat[]
  revenueData: { month: string; revenue: number; admissions: number }[]
  attendanceData: { name: string; value: number; color: string }[]
  recentActivities: DashboardActivity[]
  upcomingEvents: DashboardEvent[]
  quickActions: { label: string; path: string; permission?: string }[]
}

export interface AdminDashboardStats {
  totalStudents: number
  totalStaff: number
  feeCollected: number
  attendanceToday: number
  pendingAdmissions: number
  openTickets: number
}
