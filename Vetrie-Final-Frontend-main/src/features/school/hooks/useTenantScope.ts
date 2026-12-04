import { useAuth } from '@/features/auth/hooks/useAuth'

export function useTenantScope() {
  const { user } = useAuth()
  return {
    tenantId: user?.tenantId ?? 'tenant-001',
    schoolId: user?.schoolId ?? 'school-001',
    schoolName: user?.schoolName,
  }
}
