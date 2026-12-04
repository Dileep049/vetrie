import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { accessControlService } from '../services/accessControlService'
import type { Role } from '@/types/auth'
import type { ManagedUser, ListParams } from '../types'

export const accessControlKeys = {
  all: ['access-control'] as const,
  stats: (tenantId?: string) => [...accessControlKeys.all, 'stats', tenantId] as const,
  permissions: () => [...accessControlKeys.all, 'permissions'] as const,
  users: (params?: ListParams & { tenantId?: string }) => [...accessControlKeys.all, 'users', params] as const,
  roles: (params?: ListParams & { tenantId?: string }) => [...accessControlKeys.all, 'roles', params] as const,
  allRoles: (tenantId?: string) => [...accessControlKeys.all, 'all-roles', tenantId] as const,
  auditLogs: (params?: ListParams & { tenantId?: string }) => [...accessControlKeys.all, 'audit-logs', params] as const,
}

export function useAccessControlStats(tenantId?: string) {
  return useQuery({
    queryKey: accessControlKeys.stats(tenantId),
    queryFn: () => accessControlService.getStats(tenantId),
  })
}

export function useAllPermissions() {
  return useQuery({
    queryKey: accessControlKeys.permissions(),
    queryFn: () => accessControlService.getAllPermissions(),
    staleTime: Infinity,
  })
}

export function useUsers(params: ListParams & { tenantId?: string } = {}) {
  return useQuery({
    queryKey: accessControlKeys.users(params),
    queryFn: () => accessControlService.getUsers(params),
  })
}

export function useUserMutations(actor?: { id: string; name: string }) {
  const qc = useQueryClient()
  const invalidate = () => qc.invalidateQueries({ queryKey: accessControlKeys.all })

  const create = useMutation({
    mutationFn: (data: Omit<ManagedUser, 'id' | 'createdAt' | 'roleName' | 'permissions' | 'role'> & { roleId: string }) =>
      accessControlService.createUser(data, actor?.id, actor?.name),
    onSuccess: () => { invalidate(); toast.success('User created successfully') },
    onError: (e: Error) => toast.error(e.message),
  })

  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<ManagedUser> }) =>
      accessControlService.updateUser(id, data, actor?.id, actor?.name),
    onSuccess: () => { invalidate(); toast.success('User updated successfully') },
    onError: (e: Error) => toast.error(e.message),
  })

  const remove = useMutation({
    mutationFn: (id: string) => accessControlService.deleteUser(id, actor?.id, actor?.name),
    onSuccess: () => { invalidate(); toast.success('User deleted successfully') },
    onError: (e: Error) => toast.error(e.message),
  })

  return { create, update, remove }
}

export function useRoles(params: ListParams & { tenantId?: string } = {}) {
  return useQuery({
    queryKey: accessControlKeys.roles(params),
    queryFn: () => accessControlService.getRoles(params),
  })
}

export function useAllRoles(tenantId?: string) {
  return useQuery({
    queryKey: accessControlKeys.allRoles(tenantId),
    queryFn: () => accessControlService.getAllRoles(tenantId),
  })
}

export function useRoleMutations(actor?: { id: string; name: string }) {
  const qc = useQueryClient()
  const invalidate = () => qc.invalidateQueries({ queryKey: accessControlKeys.all })

  const create = useMutation({
    mutationFn: (data: Omit<Role, 'id'>) =>
      accessControlService.createRole(data, actor?.id, actor?.name),
    onSuccess: () => { invalidate(); toast.success('Role created successfully') },
    onError: (e: Error) => toast.error(e.message),
  })

  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Role> }) =>
      accessControlService.updateRole(id, data, actor?.id, actor?.name),
    onSuccess: () => { invalidate(); toast.success('Role updated successfully') },
    onError: (e: Error) => toast.error(e.message),
  })

  const remove = useMutation({
    mutationFn: (id: string) => accessControlService.deleteRole(id, actor?.id, actor?.name),
    onSuccess: () => { invalidate(); toast.success('Role deleted successfully') },
    onError: (e: Error) => toast.error(e.message),
  })

  return { create, update, remove }
}

export function useAuditLogs(params: ListParams & { tenantId?: string } = {}) {
  return useQuery({
    queryKey: accessControlKeys.auditLogs(params),
    queryFn: () => accessControlService.getAuditLogs(params),
  })
}
