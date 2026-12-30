import { Building2, Shield } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useAppBranding } from '@/features/setup/hooks/useSchoolBranding'
import { cn } from '@/utils/cn'

export function SchoolIdentityBadge({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth()
  const { branding, logoUrl } = useAppBranding()

  if (!user) return null

  if (user.role === 'super_admin') {
    return (
      <div className="inline-flex min-w-0 max-w-[220px] items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-2.5 py-1.5">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
          <Shield className="h-3.5 w-3.5" />
        </span>
        <span className="truncate text-xs font-semibold text-[var(--color-navbar-foreground)]">
          Platform Admin
        </span>
      </div>
    )
  }

  const schoolName = branding?.schoolName?.trim() || user.schoolName?.trim() || ''
  if (!schoolName) return null

  const canManageProfile = user.role === 'admin' || user.role === 'principal'
  const inner = (
    <div
      title={schoolName}
      className={cn(
        'inline-flex min-w-0 items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] transition-colors',
        canManageProfile && 'hover:border-[var(--color-primary-border)] hover:bg-[var(--color-primary-soft)]',
        compact ? 'max-w-[165px] px-2 py-1' : 'max-w-[260px] px-2.5 py-1.5',
      )}
    >
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={`${schoolName} logo`}
          className="h-6 w-6 shrink-0 rounded-lg border border-[var(--color-border)] bg-white object-contain p-0.5"
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary-soft)] text-[var(--color-primary)]"
        >
          <Building2 className="h-3.5 w-3.5" />
        </span>
      )}
      <span className="truncate text-xs font-semibold text-[var(--color-navbar-foreground)]">
        {schoolName}
      </span>
    </div>
  )

  return canManageProfile ? (
    <Link to="/settings/academic/profile" className="min-w-0 shrink-0">
      {inner}
    </Link>
  ) : (
    inner
  )
}
