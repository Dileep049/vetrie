import type { NavItem } from '@/types/common'

export interface NavCategory {
  title: string
  ids: string[]
}

export const NAV_CATEGORIES: NavCategory[] = [
  { title: 'Overview', ids: ['dashboard', 'super_admin'] },
  {
    title: 'Academics & Campus',
    ids: [
      'students',
      'classes',
      'parents',
      'admissions',
      'attendance',
      'timetable',
      'calendar',
      'exams',
      'results',
      'homework',
      'assignments',
      'lms',
      'my_student_profile',
    ],
  },
  {
    title: 'People & Finance',
    ids: ['staff', 'hrms', 'my_leave', 'payroll', 'inventory', 'accounts', 'fees'],
  },
  { title: 'Insights & System', ids: ['reports', 'analytics', 'settings', 'profile', 'help'] },
]

export const NAV_ICON_COLORS: Record<string, string> = {
  dashboard: '#009CA8',
  super_admin: '#7C3AED',
  students: '#0284C7',
  classes: '#0D9488',
  staff: '#2563EB',
  parents: '#0891B2',
  admissions: '#EC4899',
  attendance: '#10B981',
  timetable: '#6366F1',
  calendar: '#F59E0B',
  exams: '#8B5CF6',
  results: '#D97706',
  homework: '#F97316',
  assignments: '#0EA5E9',
  lms: '#14B8A6',
  my_student_profile: '#7C3AED',
  hrms: '#D97706',
  my_leave: '#06B6D4',
  payroll: '#16A34A',
  inventory: '#EA580C',
  accounts: '#16A34A',
  fees: '#059669',
  reports: '#07547B',
  analytics: '#00A8B5',
  settings: '#4F46E5',
  profile: '#3B82F6',
  help: '#0D9488',
}

export function getNavIconColor(id: string, fallback = '#07547B'): string {
  return NAV_ICON_COLORS[id] ?? fallback
}

export function filterNavByRole(items: NavItem[], role?: string): NavItem[] {
  if (!role) return []
  if (role === 'super_admin') return items

  return items
    .filter((item) => !item.roles || item.roles.includes(role))
    .map((item) => ({
      ...item,
      children: item.children ? filterNavByRole(item.children, role) : undefined,
    }))
    .filter((item) => !item.children || item.children.length > 0)
}

export function isRouteActive(pathname: string, path?: string): boolean {
  if (!path) return false
  if (path === '/dashboard' || path === '/super-admin') return pathname === path
  return pathname === path || pathname.startsWith(`${path}/`)
}
