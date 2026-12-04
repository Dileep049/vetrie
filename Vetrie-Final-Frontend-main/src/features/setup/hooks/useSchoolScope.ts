import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getSchoolScopeOverride, setSchoolScopeOverride, type SchoolScopeOverride } from '@/services/api'
import { useAuth } from '@/features/auth/hooks/useAuth'

/**
 * Super admins open setup/settings pages for a specific school via `?schoolId=&tenantId=`.
 * The override is applied during render so the first queries already carry the school scope.
 */
export function useSchoolScope(): { scope: SchoolScopeOverride | null; isSuperAdmin: boolean; missingScope: boolean } {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const isSuperAdmin = user?.role === 'super_admin'
  const schoolId = params.get('schoolId') ?? ''
  const tenantId = params.get('tenantId') ?? ''
  const scope = isSuperAdmin && schoolId && tenantId ? { schoolId, tenantId } : null

  const current = getSchoolScopeOverride()
  if (scope && (current?.schoolId !== scope.schoolId || current?.tenantId !== scope.tenantId)) {
    setSchoolScopeOverride(scope)
  }

  useEffect(() => {
    if (!scope) return
    setSchoolScopeOverride(scope)
    return () => setSchoolScopeOverride(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope?.schoolId, scope?.tenantId])

  return { scope, isSuperAdmin, missingScope: isSuperAdmin && !scope }
}

/** Query string that carries the super-admin school scope across setup/settings links. */
export function scopeQuery(scope: SchoolScopeOverride | null): string {
  return scope ? `?schoolId=${encodeURIComponent(scope.schoolId)}&tenantId=${encodeURIComponent(scope.tenantId)}` : ''
}
