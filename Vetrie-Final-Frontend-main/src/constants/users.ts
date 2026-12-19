import type { User, UserRole } from '@/types/auth'

interface DummyAccount {
  email: string
  password: string
  role: UserRole
  firstName: string
  lastName: string
  tenantId?: string
  schoolId?: string
  schoolName?: string
}

export const DUMMY_ACCOUNTS: DummyAccount[] = [
  {
    email: 'superadmin@mbw.in',
    password: 'Vtr!Sup#8kP2$mN9',
    role: 'super_admin',
    firstName: 'Super',
    lastName: 'Admin',
  },
  {
    email: 'admin@mbw.in',
    password: 'Vtr!Adm#4qL7$xR5',
    role: 'admin',
    firstName: 'School',
    lastName: 'Admin',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'hr@mbw.in',
    password: 'Vtr!Hrm#6wT3$vB8',
    role: 'hr',
    firstName: 'HR',
    lastName: 'Manager',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'principal@mbw.in',
    password: 'Vtr!Prn#9zJ4$cK2',
    role: 'principal',
    firstName: 'School',
    lastName: 'Principal',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'hod@mbw.in',
    password: 'Vtr!Hod#3nM8$pW6',
    role: 'hod',
    firstName: 'Head of',
    lastName: 'Department',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'crm@mbw.in',
    password: 'Vtr!Cre#5yG9$fD4',
    role: 'crm',
    firstName: 'CRE',
    lastName: 'Executive',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'accounts@mbw.in',
    password: 'Vtr!Acc#7hS2$tQ9',
    role: 'accounts',
    firstName: 'Chief',
    lastName: 'Accountant',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'staff@mbw.in',
    password: 'Vtr!Stf#2rV6$bN3',
    role: 'staff',
    firstName: 'Office',
    lastName: 'Staff',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'dileep.kumar@school.edu',
    password: 'Vtr!Tch#8mK5$jL7',
    role: 'teacher',
    firstName: 'Dileep',
    lastName: 'Kumar',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'parent@mbw.in',
    password: 'Vtr!Par#4dX9$wZ6',
    role: 'parent',
    firstName: 'Sarah',
    lastName: 'Parent',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'student@mbw.in',
    password: 'Vtr!Stu#6cF3$gH8',
    role: 'student',
    firstName: 'Alex',
    lastName: 'Student',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
]

export function buildUserFromAccount(account: DummyAccount): User {
  return {
    id: `user-${account.role}`,
    email: account.email,
    firstName: account.firstName,
    lastName: account.lastName,
    role: account.role,
    roleId: `role-${account.role}`,
    tenantId: account.tenantId,
    schoolId: account.schoolId,
    schoolName: account.schoolName,
    permissions: [`${account.role}.*`],
    isActive: true,
    lastLogin: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  }
}
