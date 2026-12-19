import type { Role, Permission } from '@/types/auth'
import type { ManagedUser, AuditLog, AccessControlStats, ListParams, PaginatedResult } from '../types'
import { apiGet, apiGetPaginated, apiPost, apiPut, apiDelete } from '@/lib/http'

export const accessControlService = {
  async getStats(tenantId?: string): Promise<AccessControlStats> {
    return apiGet<AccessControlStats>('/access-control/stats', { tenantId })
  },

  async getAllPermissions(): Promise<Permission[]> {
    return apiGet<Permission[]>('/access-control/permissions')
  },

  async getUserByEmail(email: string): Promise<ManagedUser | null> {
    const res = await apiGetPaginated<ManagedUser>('/access-control/users', { search: email, limit: 1 })
    return res.data.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null
  },

  async getUsers(params: ListParams & { tenantId?: string } = {}): Promise<PaginatedResult<ManagedUser>> {
    return apiGetPaginated<ManagedUser>('/access-control/users', params)
  },

  async createUser(
    data: Omit<ManagedUser, 'id' | 'createdAt' | 'roleName' | 'permissions' | 'role'> & {
      roleId: string
      password?: string
    },
    _actorId?: string,
    _actorName?: string,
  ): Promise<ManagedUser> {
    return apiPost<ManagedUser>('/access-control/users', {
      ...data,
      password: data.password ?? 'Vtr!Usr#9pQ4$nM2',
      isActive: data.isActive ?? true,
    })
  },

  async updateUser(
    id: string,
    data: Partial<ManagedUser>,
    _actorId?: string,
    _actorName?: string,
  ): Promise<ManagedUser> {
    return apiPut<ManagedUser>(`/access-control/users/${id}`, data)
  },

  async deleteUser(id: string, _actorId?: string, _actorName?: string): Promise<void> {
    await apiDelete(`/access-control/users/${id}`)
  },

  async getRoles(params: ListParams & { tenantId?: string } = {}): Promise<PaginatedResult<Role>> {
    return apiGetPaginated<Role>('/access-control/roles', params)
  },

  async getAllRoles(tenantId?: string): Promise<Role[]> {
    const res = await apiGetPaginated<Role>('/access-control/roles', { tenantId, limit: 100 })
    return res.data
  },

  async createRole(
    data: Omit<Role, 'id'>,
    _actorId?: string,
    _actorName?: string,
  ): Promise<Role> {
    return apiPost<Role>('/access-control/roles', data)
  },

  async updateRole(
    id: string,
    data: Partial<Role>,
    _actorId?: string,
    _actorName?: string,
  ): Promise<Role> {
    return apiPut<Role>(`/access-control/roles/${id}`, data)
  },

  async deleteRole(id: string, _actorId?: string, _actorName?: string): Promise<void> {
    await apiDelete(`/access-control/roles/${id}`)
  },

  async getAuditLogs(params: ListParams & { tenantId?: string } = {}): Promise<PaginatedResult<AuditLog>> {
    return apiGetPaginated<AuditLog>('/access-control/audit-logs', params)
  },
}
