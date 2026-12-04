export type SubscriptionStatus = 'active' | 'trial' | 'expired' | 'cancelled' | 'suspended'
export type BillingCycle = 'monthly' | 'quarterly' | 'yearly'
export type SchoolStatus = 'active' | 'inactive' | 'pending' | 'suspended'
export type PlanTier = 'starter' | 'professional' | 'enterprise' | 'custom'

export interface Tenant {
  id: string
  name: string
  slug: string
  domain?: string
  contactEmail: string
  contactPhone?: string
  isActive: boolean
  schoolCount: number
  createdAt: string
  updatedAt: string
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
  pincode: string
  principalName: string
  status: SchoolStatus
  studentCount: number
  staffCount: number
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
