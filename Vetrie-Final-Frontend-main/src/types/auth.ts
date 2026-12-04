export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'hr'
  | 'principal'
  | 'hod'
  | 'teacher'
  | 'staff'
  | 'crm'
  | 'accounts'
  | 'accountant'
  | 'counsellor'
  | 'inventory'
  | 'parent'
  | 'student'

export type PermissionAction =
  | 'create'
  | 'read'
  | 'update'
  | 'delete'
  | 'export'
  | 'import'
  | 'approve'
  | 'manage'

export interface Permission {
  id: string
  module: string
  action: PermissionAction
  label: string
}

export interface Role {
  id: string
  name: string
  slug: UserRole
  description: string
  permissions: string[]
  isSystem: boolean
  tenantId?: string
}

export interface User {
  id: string
  email: string
  firstName: string
  lastName: string
  avatar?: string
  avatarUrl?: string | null
  role: UserRole
  roleId: string
  tenantId?: string
  schoolId?: string
  schoolName?: string
  studentId?: string
  isSetupCompleted?: boolean
  permissions: string[]
  isActive: boolean
  lastLogin?: string
  createdAt: string
}

export interface AuthState {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
}

export interface LoginCredentials {
  email: string
  password: string
}

export interface StudentOtpCredentials {
  email: string
  code: string
}

export interface AuthResponse {
  user: User
  token: string
}
