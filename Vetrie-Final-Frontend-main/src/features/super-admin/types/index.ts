export type SubscriptionStatus = 'active' | 'trial' | 'expired' | 'cancelled' | 'suspended'
export type BillingCycle = 'monthly' | 'quarterly' | 'yearly'
export type SchoolStatus = 'active' | 'inactive' | 'pending' | 'suspended'
export type PlanTier = 'starter' | 'professional' | 'enterprise' | 'custom'

export type InvitationDeliveryStatus = 'pending' | 'sent' | 'failed' | 'accepted'

export interface Tenant {
  id: string
  name: string
  slug: string
  domain?: string
  contactEmail: string
  contactPhone?: string
  country?: string
  countryCode?: string
  state?: string
  stateCode?: string
  city?: string
  cityId?: string
  address?: string
  pincode?: string
  primarySchoolId?: string
  primarySchoolCode?: string
  primarySchoolName?: string
  schoolName?: string
  schoolLoginEmail?: string
  logoUrl?: string
  bannerImageUrl?: string
  adminUserId?: string
  adminName?: string
  adminEmail?: string
  mobileNumber?: string
  invitationStatus?: InvitationDeliveryStatus
  invitationSentAt?: string
  invitationError?: string
  isActive: boolean
  schoolCount: number
  userCount?: number
  createdAt: string
  updatedAt: string
}

export interface CreateTenantProvisionPayload {
  organizationName: string
  schoolName: string
  logoBase64?: string
  bannerImageBase64?: string
  schoolLoginEmail: string
  schoolPassword: string
  confirmSchoolPassword: string
  adminName: string
  adminEmail: string
  adminPassword?: string
  temporaryPassword?: string
  confirmPassword: string
  mobileNumber: string
  country: string
  countryCode?: string
  state: string
  stateCode?: string
  city: string
  cityId?: string
  address: string
  pincode?: string
  isActive: boolean
}

export interface UpdateTenantProvisionPayload {
  organizationName: string
  schoolName: string
  logoBase64?: string
  removeLogo?: boolean
  bannerImageBase64?: string
  removeBanner?: boolean
  schoolLoginEmail: string
  schoolPassword?: string
  confirmSchoolPassword?: string
  adminName: string
  adminEmail: string
  adminPassword?: string
  temporaryPassword?: string
  confirmPassword?: string
  mobileNumber: string
  country: string
  countryCode?: string
  state: string
  stateCode?: string
  city: string
  cityId?: string
  address: string
  pincode?: string
  isActive: boolean
}

export interface TenantProvisionResult {
  tenant: Tenant
  school: School
  schoolCode: string
  userCount?: number
  adminUser: {
    id: string
    email: string
    firstName: string
    lastName: string
    role: string
    tenantId: string
    schoolId: string
    mustChangePassword?: boolean
  }
  invitationStatus?: InvitationDeliveryStatus
  invitationError?: string
  devSetupUrl?: string
  mustChangePassword?: boolean
}

export interface ResetAdminPasswordPayload {
  temporaryPassword: string
  confirmPassword: string
}

export interface ResetAdminPasswordResult {
  tenantId: string
  schoolId: string
  schoolCode: string
  schoolName: string
  adminEmail: string
  mustChangePassword: boolean
}

export interface ResendInvitationResult {
  tenantId: string
  schoolId: string
  schoolCode: string
  adminEmail: string
  invitationStatus: InvitationDeliveryStatus
  invitationSentAt?: string
  invitationError?: string
  devSetupUrl?: string
}

export interface School {
  id: string
  tenantId: string
  tenantName?: string
  name: string
  slug: string
  code: string
  email: string
  phone: string
  address: string
  city: string
  state: string
  country: string
  countryCode?: string
  stateCode?: string
  cityId?: string
  pincode: string
  principalName: string
  adminUserId?: string
  adminName?: string
  invitationStatus?: InvitationDeliveryStatus
  invitationSentAt?: string
  invitationError?: string
  status: SchoolStatus
  studentCount: number
  staffCount: number
  userCount?: number
  establishedYear?: number
  board?: string
  logo?: string
  createdAt: string
  updatedAt: string
}

export interface Plan {
  id: string
  name: string
  slug: string
  tier: PlanTier
  description: string
  price: number
  billingCycle: BillingCycle
  currency: string
  maxStudents: number
  maxStaff: number
  maxStorage: number
  features: string[]
  isActive: boolean
  isPopular?: boolean
  createdAt: string
  updatedAt: string
}

export interface Subscription {
  id: string
  tenantId: string
  tenantName?: string
  schoolId: string
  schoolName?: string
  planId: string
  planName?: string
  status: SubscriptionStatus
  billingCycle: BillingCycle
  amount: number
  currency: string
  startDate: string
  endDate: string
  trialEndsAt?: string
  autoRenew: boolean
  paymentMethod?: string
  lastPaymentDate?: string
  nextBillingDate?: string
  createdAt: string
  updatedAt: string
}

export interface SuperAdminStats {
  totalTenants: number
  activeTenants: number
  totalSchools: number
  activeSchools: number
  totalSubscriptions: number
  activeSubscriptions: number
  monthlyRevenue: number
  trialSubscriptions: number
}

export interface ListParams {
  page?: number
  limit?: number
  search?: string
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
  status?: string
}

export interface PaginatedResult<T> {
  data: T[]
  meta: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}
