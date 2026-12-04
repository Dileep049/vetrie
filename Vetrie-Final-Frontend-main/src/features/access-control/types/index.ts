import type { Role, User, Permission } from '@/types/auth'
import type { ListParams, PaginatedResult } from '@/features/super-admin/types'

export interface ManagedUser extends User {
  roleName?: string
  phone?: string
}

export interface AuditLog {
  id: string
  tenantId: string
  schoolId?: string
  userId: string
  userName: string
  action: string
  module: string
  details: string
  ipAddress?: string
  createdAt: string
}

export interface AccessControlStats {
  totalUsers: number
  activeUsers: number
  totalRoles: number
  customRoles: number
  totalPermissions: number
}

export type { Role, Permission, ListParams, PaginatedResult }
