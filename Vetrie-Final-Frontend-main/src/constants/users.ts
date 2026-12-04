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
    password: 'Superadmin@123',
    role: 'super_admin',
    firstName: 'Super',
    lastName: 'Admin',
  },
  {
    email: 'admin@mbw.in',
    password: 'Admin@123',
    role: 'admin',
    firstName: 'School',
    lastName: 'Admin',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'hr@mbw.in',
    password: 'Hr@123',
    role: 'hr',
    firstName: 'HR',
    lastName: 'Manager',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'principal@mbw.in',
    password: 'Principal@123',
    role: 'principal',
    firstName: 'School',
    lastName: 'Principal',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'hod@mbw.in',
    password: 'Hod@123',
    role: 'hod',
    firstName: 'Head of',
    lastName: 'Department',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'crm@mbw.in',
    password: 'Crm@123',
    role: 'crm',
    firstName: 'CRE',
    lastName: 'Executive',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'accounts@mbw.in',
    password: 'Accounts@123',
    role: 'accounts',
    firstName: 'Chief',
    lastName: 'Accountant',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'staff@mbw.in',
    password: 'Staff@123',
    role: 'staff',
    firstName: 'Office',
    lastName: 'Staff',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'dileep.kumar@school.edu',
    password: 'Teacher@123',
    role: 'teacher',
    firstName: 'Dileep',
    lastName: 'Kumar',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'parent@mbw.in',
    password: 'Parent@123',
    role: 'parent',
    firstName: 'Sarah',
    lastName: 'Parent',
    tenantId: 'tenant-001',
    schoolId: 'school-001',
    schoolName: 'MBW International School',
  },
  {
    email: 'student@mbw.in',
    password: 'Student@123',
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
