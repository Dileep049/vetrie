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

export interface StudentDistributionSlice {
  name: string
  count: number
  pct: number
  color: string
}

export interface AttendanceOverviewBar {
  day: string
  date: string
  pct: number
  present: number
  total: number
}

export interface RecentStudentRow {
  id: string
  admissionNumber: string
  name: string
  class: string
  division: string
  gender: string
  admissionDate: string
  status: string
  avatarUrl?: string
}

export interface DashboardScheduleItem {
  id: string
  time: string
  subject: string
  classSection: string
  kind: 'lesson' | 'break'
}

export interface DashboardData {
  academicYearLabel?: string
  stats: DashboardStat[]
  studentDistribution?: StudentDistributionSlice[]
  attendanceOverview?: AttendanceOverviewBar[]
  examStatus?: {
    upcoming: number
    ongoing: number
    completed: number
  }
  recentStudents?: RecentStudentRow[]
  todaySchedule?: DashboardScheduleItem[]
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
