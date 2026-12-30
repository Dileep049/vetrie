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
  phone?: string
  alternatePhone?: string
  address?: string
  city?: string
  state?: string
  pincode?: string
  gender?: string
  dateOfBirth?: string
  department?: string
  designation?: string
  role: UserRole
  roleId: string
  tenantId?: string
  schoolId?: string
  schoolName?: string
  schoolCode?: string
  schoolSlug?: string
  studentId?: string
  parentId?: string
  isSetupCompleted?: boolean
  permissions: string[]
  isAccountsAuthorized?: boolean
  canEditFees?: boolean
  isActive: boolean
  isDemo?: boolean
  mustChangePassword?: boolean
  lastLogin?: string
  createdAt: string
}

export interface UpdateMyProfilePayload {
  firstName?: string
  lastName?: string
  phone?: string
  alternatePhone?: string
  address?: string
  city?: string
  state?: string
  pincode?: string
  gender?: string
  dateOfBirth?: string
}

export interface RichProfileResponse {
  user: User
  personal: {
    fullName: string
    firstName: string
    lastName: string
    role: UserRole
    roleLabel: string
    roleDescription: string
    schoolName: string
    department: string
    designation: string
    gender: string
    dateOfBirth: string
    tenantId?: string
    showTenantId: boolean
  }
  contact: {
    email: string
    phone: string
    alternatePhone: string
    address: string
    city: string
    state: string
    pincode: string
  }
  account: {
    id: string
    status: string
    isActive: boolean
    joiningDate?: string
    lastLogin?: string
    createdAt: string
    updatedAt?: string
    employeeId?: string
    staffCategory?: string
    academicRoles?: string[]
    reportingManagerName?: string
    studentCode?: string
    admissionNumber?: string
    rollNumber?: string
    className?: string
    section?: string
    academicYear?: string
    bloodGroup?: string
    relation?: string
    occupation?: string
    childrenNames?: string[]
  }
}

export interface ProfileActivityItem {
  id: string
  action: string
  module: string
  title: string
  details: string
  timestamp: string
  ipAddress?: string
  source: 'audit' | 'timeline'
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
  schoolCode?: string
  schoolId?: string
  schoolSlug?: string
  expectedRole?: string
}

export interface StudentLoginCredentials {
  schoolCode?: string
  schoolId?: string
  schoolSlug?: string
  expectedRole?: string
  identifier: string
  password: string
}

export interface SchoolPortalInfo {
  id: string
  tenantId: string
  name: string
  slug: string
  code: string
  logoUrl?: string
  bannerImageUrl?: string
  welcomeMessage?: string
  address?: string
  city?: string
  state?: string
  country?: string
  phone?: string
  email?: string
  status: string
}

export interface SchoolAccessResponse {
  portalToken: string
  school: SchoolPortalInfo
}

export interface SchoolDemoAccount {
  role: Exclude<UserRole, 'super_admin'>
  label: string
  subtitle: string
  email: string
  password: string
  mode: 'staff' | 'student'
}

export interface SchoolPortalLookupResponse {
  school: SchoolPortalInfo
  verifiedViaAccessStep: boolean
  demoModeEnabled?: boolean
  demoAccounts?: SchoolDemoAccount[]
}

export interface SchoolCodeVerification {
  valid: boolean
  schoolCode: string
  schoolName: string
  city?: string
  state?: string
}

export interface PasswordSetupVerification {
  valid: boolean
  mode: 'invite' | 'reset'
  email: string
  firstName: string
  lastName: string
  schoolName: string
  schoolCode: string
  organizationName: string
}

export interface StudentOtpCredentials {
  email: string
  code: string
}

export interface ChangePasswordPayload {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

export interface AuthResponse {
  user: User
  token: string
}
