import { useCallback, useMemo } from 'react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { checkPermission, expandPermissions } from '../utils/permissionUtils'

export function usePermissions() {
  const { user } = useAuth()

  const permissions = useMemo(() => user?.permissions ?? [], [user])

  const expanded = useMemo(() => expandPermissions(permissions), [permissions])

  const can = useCallback(
    (permission: string) => {
      if (!user) return false
      if (user.role === 'super_admin') return true
      return checkPermission(permissions, permission)
    },
    [user, permissions],
  )

  const canAny = useCallback(
    (perms: string[]) => perms.some((p) => can(p)),
    [can],
  )

  const canAll = useCallback(
    (perms: string[]) => perms.every((p) => can(p)),
    [can],
  )

  return { permissions, expanded, can, canAny, canAll }
}
