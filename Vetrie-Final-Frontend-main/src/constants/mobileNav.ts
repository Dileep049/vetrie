import type { NavItem } from '@/types/common'
import type { UserRole } from '@/types/auth'

export const BOTTOM_NAV_MIN = 3
export const BOTTOM_NAV_MAX = 5

/** Items users can pin to the mobile bottom bar */
export const BOTTOM_NAV_CATALOG: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', path: '/dashboard', icon: 'LayoutDashboard' },
  { id: 'students', label: 'Students', path: '/students', icon: 'GraduationCap', roles: ['admin', 'teacher', 'staff', 'hr', 'hod', 'counsellor'] },
  { id: 'classes', label: 'Classes', path: '/classes', icon: 'School', roles: ['admin', 'teacher', 'principal', 'hod', 'super_admin'] },
  { id: 'staff', label: 'Staff', path: '/staff', icon: 'Users', roles: ['admin', 'hr', 'hod'] },
  { id: 'parents', label: 'Parents', path: '/parents', icon: 'UserCircle', roles: ['admin', 'crm', 'staff', 'counsellor'] },
  { id: 'admissions', label: 'Admissions', path: '/admissions', icon: 'UserPlus', roles: ['admin', 'crm', 'counsellor'] },
  { id: 'attendance', label: 'Attendance', path: '/attendance', icon: 'ClipboardCheck', roles: ['admin', 'teacher', 'staff', 'hod'] },
  { id: 'timetable', label: 'Timetable', path: '/timetable', icon: 'CalendarDays', roles: ['admin', 'teacher', 'hod', 'super_admin', 'principal', 'student', 'parent'] },
  { id: 'calendar', label: 'Calendar', path: '/calendar', icon: 'Calendar', roles: ['admin', 'teacher', 'staff', 'crm', 'hod', 'counsellor'] },
  { id: 'exams', label: 'Exams', path: '/exams', icon: 'FileText', roles: ['admin', 'teacher', 'hod'] },
  { id: 'results', label: 'Results', path: '/results', icon: 'Award', roles: ['admin', 'teacher', 'student', 'parent', 'hod'] },
  { id: 'homework', label: 'Homework', path: '/homework', icon: 'BookMarked', roles: ['admin', 'teacher', 'student', 'parent'] },
  { id: 'assignments', label: 'Assignments', path: '/assignments', icon: 'ClipboardList', roles: ['admin', 'teacher', 'student', 'principal', 'hod'] },
  { id: 'lms', label: 'LMS', path: '/lms', icon: 'BookOpen', roles: ['admin', 'teacher', 'student'] },
  { id: 'my_student_profile', label: 'My Profile', path: '/my-profile', icon: 'IdCard', roles: ['student'] },
  { id: 'hrms', label: 'HRMS', path: '/hrms', icon: 'Briefcase', roles: ['admin', 'hr', 'principal', 'hod'] },
  { id: 'payroll', label: 'Payroll', path: '/payroll', icon: 'Wallet', roles: ['admin', 'hr', 'accounts', 'accountant'] },
  { id: 'inventory', label: 'Inventory', path: '/inventory', icon: 'Package', roles: ['admin', 'inventory', 'staff'] },
  { id: 'accounts', label: 'Accounts', path: '/accounts', icon: 'Calculator', roles: ['admin', 'accounts', 'accountant'] },
  { id: 'fees', label: 'Fees', path: '/fees', icon: 'IndianRupee', roles: ['admin', 'accounts', 'parent'] },
  { id: 'reports', label: 'Reports', path: '/reports', icon: 'BarChart3', roles: ['admin'] },
  { id: 'analytics', label: 'Analytics', path: '/analytics', icon: 'TrendingUp', roles: ['admin'] },
  { id: 'notifications', label: 'Alerts', path: '/notifications', icon: 'Bell' },
  { id: 'help', label: 'Help', path: '/help', icon: 'HelpCircle' },
  { id: 'profile', label: 'Profile', path: '/profile', icon: 'User' },
  { id: 'super_admin', label: 'Super Admin', path: '/super-admin', icon: 'Shield', roles: ['super_admin'] },
  { id: 'schools', label: 'Schools', path: '/super-admin/schools', icon: 'School', roles: ['super_admin'] },
]

export const DEFAULT_BOTTOM_NAV_BY_ROLE: Record<UserRole, string[]> = {
  super_admin: ['dashboard', 'schools', 'super_admin', 'analytics', 'profile'],
  admin: ['dashboard', 'students', 'admissions', 'attendance', 'profile'],
  crm: ['dashboard', 'admissions', 'parents', 'calendar', 'profile'],
  principal: ['dashboard', 'admissions', 'hrms', 'students', 'profile'],
  hod: ['dashboard', 'hrms', 'staff', 'students', 'profile'],
  teacher: ['dashboard', 'attendance', 'timetable', 'homework', 'profile'],
  staff: ['dashboard', 'attendance', 'students', 'inventory', 'profile'],
  hr: ['dashboard', 'staff', 'hrms', 'payroll', 'profile'],
  accounts: ['dashboard', 'fees', 'accounts', 'reports', 'profile'],
  accountant: ['dashboard', 'fees', 'accounts', 'reports', 'profile'],
  counsellor: ['dashboard', 'students', 'admissions', 'parents', 'profile'],
  inventory: ['dashboard', 'inventory', 'calendar', 'help', 'profile'],
  student: ['dashboard', 'my_student_profile', 'homework', 'results', 'lms'],
  parent: ['dashboard', 'results', 'homework', 'fees', 'profile'],
}

export function getBottomNavCatalogForRole(role?: string): NavItem[] {
  if (!role) return BOTTOM_NAV_CATALOG.filter((item) => item.id === 'dashboard' || item.id === 'profile')
  if (role === 'super_admin') return BOTTOM_NAV_CATALOG
  return BOTTOM_NAV_CATALOG.filter((item) => !item.roles || item.roles.includes(role))
}

export function resolveBottomNavItems(ids: string[]): NavItem[] {
  return ids
    .map((id) => BOTTOM_NAV_CATALOG.find((item) => item.id === id))
    .filter((item): item is NavItem => !!item && !!item.path)
}

export function getDefaultBottomNavIds(role?: string): string[] {
  if (!role) return DEFAULT_BOTTOM_NAV_BY_ROLE.admin
  return DEFAULT_BOTTOM_NAV_BY_ROLE[role as UserRole] ?? DEFAULT_BOTTOM_NAV_BY_ROLE.admin
}

/** @deprecated use useMobileBottomNav — kept for backwards compatibility */
export const MOBILE_BOTTOM_NAV: NavItem[] = resolveBottomNavItems(DEFAULT_BOTTOM_NAV_BY_ROLE.admin)
