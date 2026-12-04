import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Wrench } from 'lucide-react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useSetupState } from '../hooks/useSetupData'

const SETUP_OWNER_ROLES = new Set(['admin', 'principal'])
const UNGATED_ROLES = new Set(['super_admin', 'student', 'parent'])

/**
 * Shows a non-blocking "School setup is in progress" notice to non-admin staff
 * while setup is incomplete. Admin and Principal are never blocked from navigating
 * to any sidebar route.
 */
export function SetupGate({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const role = user?.role ?? ''
  const gated = !!user && !UNGATED_ROLES.has(role) && !SETUP_OWNER_ROLES.has(role)
  const { data } = useSetupState(gated)

  if (!gated || !data || data.status === 'completed' || data.isSetupCompleted) {
    return <>{children}</>
  }

  return (
    <>
      <div className="mb-4 flex items-center gap-3 rounded-xl border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/10 px-4 py-3 text-sm">
        <Wrench className="h-4 w-4 shrink-0 text-[var(--color-warning)]" />
        <span>
          <strong>School setup is in progress</strong> — some classes, subjects, workload, and timetables may be incomplete until configured by the Admin or Principal.
        </span>
        {role === 'hod' && (
          <Link to="/settings/academic/workload" className="ml-auto font-medium text-[var(--color-primary)]">
            Review workload
          </Link>
        )}
      </div>
      {children}
    </>
  )
}
