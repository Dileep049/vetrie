import { useCallback, useMemo } from 'react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { checkPermission, expandPermissions } from '../utils/permissionUtils'

const ACCOUNTS_TEAM_ROLES = new Set(['accounts', 'accountant'])
const EXPLICIT_FEE_MANAGE_PERMS = new Set([
  'accounts.manage',
  'fees.manage',
  'accounts.record_fee',
  'fees.record_payment',
])

export function usePermissions() {
  const { user } = useAuth()

  const permissions = useMemo(() => user?.permissions ?? [], [user])

  const expanded = useMemo(() => expandPermissions(permissions), [permissions])

  /** Strictly true ONLY for authorized Accounts Team members (never auto-granted via admin/super_admin wildcard). */
  const canEditFees = useMemo(() => {
    if (!user || user.isActive === false) return false
    const roleLower = String(user.role || '').toLowerCase()
    if (ACCOUNTS_TEAM_ROLES.has(roleLower)) {
      return user.isAccountsAuthorized !== false && user.canEditFees !== false
    }
    if (user.canEditFees === true || user.isAccountsAuthorized === true) {
      return true
    }
    return permissions.some((p) => EXPLICIT_FEE_MANAGE_PERMS.has(String(p || '').toLowerCase()))
  }, [user, permissions])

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

  return { permissions, expanded, can, canAny, canAll, canEditFees }
}
