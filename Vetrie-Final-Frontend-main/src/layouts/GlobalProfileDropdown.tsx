import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Building2,
  ChevronDown,
  ChevronRight,
  KeyRound,
  LogOut,
  Settings,
  ShieldCheck,
  User,
} from 'lucide-react'
import authCampusPhoto from '@/assets/auth-campus-photo.jpg'
import { ChangePasswordModal } from '@/features/auth/components/ChangePasswordModal'
import { getPortalReturnSlug, useAuth } from '@/features/auth/hooks/useAuth'
import { useAppBranding } from '@/features/setup/hooks/useSchoolBranding'
import type { SchoolBranding } from '@/features/setup/types'
import { useTheme } from '@/contexts/ThemeContext'
import { ROLE_LABELS } from '@/constants/roles'
import type { UserRole } from '@/types/auth'
import {
  Badge,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  UserAvatar,
} from '@/components/ui'
import { resolveUploadUrl } from '@/utils/resolveUploadUrl'
import { cn } from '@/utils/cn'

interface GlobalProfileDropdownProps {
  compact?: boolean
}

type BrandingWithCampus = SchoolBranding & {
  campusImageUrl?: string
  bannerUrl?: string
  coverImageUrl?: string
}

export function GlobalProfileDropdown({ compact = false }: GlobalProfileDropdownProps) {
  const { user, logout } = useAuth()
  const { appName, branding } = useAppBranding()
  const { isDark } = useTheme()
  const [open, setOpen] = useState(false)
  const [changePasswordOpen, setChangePasswordOpen] = useState(false)
  const [bannerLoadFailed, setBannerLoadFailed] = useState(false)

  if (!user) return null

  const role = user.role as UserRole
  const roleLabel = ROLE_LABELS[role] || user.role
  const fullName = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.email
  const schoolLabel =
    user.schoolName?.trim() || (user.role === 'super_admin' ? `${appName} Platform` : appName)
  const avatarSrc = user.avatarUrl || user.avatar || null
  const canExitSchoolPortal = user.role !== 'super_admin' && Boolean(getPortalReturnSlug())

  const extendedBranding = branding as BrandingWithCampus | undefined
  const extendedUser = user as typeof user & {
    campusImageUrl?: string
    schoolCampusImageUrl?: string
  }
  const customCampusPath =
    extendedBranding?.campusImageUrl ||
    extendedBranding?.bannerUrl ||
    extendedBranding?.coverImageUrl ||
    extendedUser.campusImageUrl ||
    extendedUser.schoolCampusImageUrl ||
    ''
  const resolvedCustomCampus = resolveUploadUrl(customCampusPath)
  const campusImageSrc = !bannerLoadFailed
    ? resolvedCustomCampus || (user.role === 'super_admin' ? authCampusPhoto : '')
    : user.role === 'super_admin'
      ? authCampusPhoto
      : ''

  const textReadabilityScrim = isDark
    ? 'linear-gradient(90deg, rgba(11,18,32,0.92) 0%, rgba(11,18,32,0.80) 40%, rgba(11,18,32,0.34) 60%, rgba(11,18,32,0) 76%)'
    : 'linear-gradient(90deg, rgba(255,255,255,0.94) 0%, rgba(255,255,255,0.84) 40%, rgba(255,255,255,0.36) 60%, rgba(255,255,255,0) 76%)'

  return (
    <>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Account menu"
            aria-expanded={open}
            className={cn(
              'group flex cursor-pointer items-center rounded-xl border border-transparent transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)] shrink-0',
              'hover:border-[var(--color-primary-border)] hover:bg-[var(--color-primary-soft)]',
              open && 'border-[var(--color-primary-border)] bg-[var(--color-primary-soft)]',
              compact ? 'p-1' : 'gap-2.5 py-1 pl-1.5 pr-2.5',
            )}
          >
            <UserAvatar
              avatarUrl={avatarSrc}
              firstName={user.firstName}
              lastName={user.lastName}
              size="sm"
              className="h-8 w-8 border border-[var(--color-card)] ring-2 ring-[var(--color-primary-border)] shadow-xs transition-transform duration-200 group-hover:scale-[1.03]"
            />
            {!compact && (
              <>
                <div className="hidden md:block max-w-[140px] text-left">
                  <p className="truncate text-xs font-semibold leading-none text-[var(--color-navbar-foreground)]">
                    {fullName}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-medium text-[var(--color-primary)]">
                    {roleLabel}
                  </p>
                </div>
                <ChevronDown
                  className={cn(
                    'hidden md:block h-3.5 w-3.5 text-[var(--color-muted)] transition-transform duration-200',
                    open && 'rotate-180 text-[var(--color-primary)]',
                  )}
                />
              </>
            )}
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="end"
          sideOffset={10}
          collisionPadding={12}
          className={cn(
            'w-[min(calc(100vw-24px),368px)] overflow-hidden rounded-[22px] p-0',
            'border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-foreground)]',
            'shadow-[var(--shadow-xl)]',
            'data-[state=open]:animate-in data-[state=closed]:animate-out',
            'data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
            'data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
            'data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2 duration-200',
          )}
        >
          {/* School Campus Header: Sharp full-opacity campus on right, user details + subtle scrim on left */}
          <div className="relative min-h-[126px] overflow-hidden border-b border-[var(--color-border)] px-4 py-4">
            {campusImageSrc ? (
              <img
                src={campusImageSrc}
                alt={`${schoolLabel} campus`}
                onError={() => setBannerLoadFailed(true)}
                className="vetriea-banner-motion pointer-events-none absolute inset-0 h-full w-full object-cover object-[76%_46%] opacity-100"
              />
            ) : (
              <div
                aria-hidden="true"
                className="vetriea-banner-motion pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(135deg, #072A54 0%, #07547B 55%, #008C9E 100%)',
                }}
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ background: textReadabilityScrim }}
            />

            <div className="relative z-10 flex max-w-[66%] items-center gap-3">
              <div
                className="shrink-0 rounded-full p-[2.5px] shadow-md"
                style={{
                  background:
                    'linear-gradient(135deg, var(--color-secondary), var(--color-primary), var(--color-accent))',
                }}
              >
                <UserAvatar
                  avatarUrl={avatarSrc}
                  firstName={user.firstName}
                  lastName={user.lastName}
                  size="lg"
                  className="h-13 w-13 border-2 border-white bg-[var(--color-card)] text-sm font-bold text-[var(--color-secondary)]"
                  fallbackClassName="font-bold tracking-tight text-[var(--color-secondary)]"
                />
              </div>

              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    'truncate text-[14.5px] font-bold leading-snug tracking-tight',
                    isDark ? 'text-slate-100' : 'text-[#071C3D]',
                  )}
                >
                  {fullName}
                </p>
                <p
                  className={cn(
                    'mt-0.5 truncate text-[11.5px] font-medium',
                    isDark ? 'text-slate-300' : 'text-[#334E68]',
                  )}
                >
                  {user.email}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-1">
                  <Badge className="px-2 py-0.5 text-[10px]">
                    <ShieldCheck className="mr-1 h-2.5 w-2.5 text-[var(--color-primary)]" />
                    {roleLabel}
                  </Badge>
                  <span
                    title={schoolLabel}
                    className={cn(
                      'inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold shadow-2xs',
                      isDark
                        ? 'border-slate-700 bg-slate-900/85 text-slate-100'
                        : 'border-[#CFE3F2] bg-white/95 text-[#082B4C]',
                    )}
                  >
                    <Building2 className="h-2.5 w-2.5 shrink-0 text-[var(--color-primary)]" />
                    <span className="truncate">{schoolLabel}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Primary Menu Items */}
          <div className="space-y-1 p-2">
            <DropdownMenuItem
              asChild
              className="group/item rounded-xl px-2.5 py-2.5 text-[13.5px] font-medium text-[var(--color-foreground)] transition-all duration-150 focus:bg-[var(--color-primary-soft)] focus:text-[var(--color-primary)]"
            >
              <Link to="/profile" className="flex w-full items-center justify-between gap-2.5">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--color-secondary-soft)] text-[var(--color-secondary)] transition-colors">
                    <User className="h-4 w-4" />
                  </span>
                  <span className="truncate font-semibold">Profile</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[var(--color-muted-foreground)] transition-transform duration-150 group-hover/item:translate-x-0.5 group-hover/item:text-[var(--color-primary)]" />
              </Link>
            </DropdownMenuItem>

            <DropdownMenuItem
              onSelect={() => setChangePasswordOpen(true)}
              className="group/item flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2.5 text-[13.5px] font-medium text-[var(--color-foreground)] transition-all duration-150 focus:bg-[var(--color-primary-soft)] focus:text-[var(--color-primary)]"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-primary)] transition-colors">
                  <KeyRound className="h-4 w-4" />
                </span>
                <span className="truncate font-semibold">Change Password</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--color-muted-foreground)] transition-transform duration-150 group-hover/item:translate-x-0.5 group-hover/item:text-[var(--color-primary)]" />
            </DropdownMenuItem>

            <DropdownMenuItem
              asChild
              className="group/item rounded-xl px-2.5 py-2.5 text-[13.5px] font-medium text-[var(--color-foreground)] transition-all duration-150 focus:bg-[var(--color-primary-soft)] focus:text-[var(--color-primary)]"
            >
              <Link to="/settings/themes" className="flex w-full items-center justify-between gap-2.5">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--color-accent-soft)] text-[var(--color-primary)] transition-colors">
                    <Settings className="h-4 w-4" />
                  </span>
                  <span className="truncate font-semibold">Appearance &amp; Settings</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[var(--color-muted-foreground)] transition-transform duration-150 group-hover/item:translate-x-0.5 group-hover/item:text-[var(--color-primary)]" />
              </Link>
            </DropdownMenuItem>
          </div>

          <DropdownMenuSeparator className="mx-2 my-0.5 bg-[var(--color-border)]" />

          {/* Highlighted Soft-Red Logout & Exit School Actions */}
          <div className="space-y-1.5 p-2">
            <DropdownMenuItem
              onSelect={() => {
                void logout()
              }}
              className={cn(
                'group/logout flex w-full items-center justify-between gap-2.5 rounded-xl border px-2.5 py-2.5 text-[13.5px] font-semibold transition-all duration-150',
                isDark
                  ? 'border-rose-500/30 bg-rose-500/12 text-rose-400 focus:border-rose-500/50 focus:bg-rose-500/20 focus:text-rose-300'
                  : 'border-rose-200/80 bg-rose-50/95 text-rose-600 focus:border-rose-300 focus:bg-rose-100 focus:text-rose-700',
              )}
            >
              <span className="flex items-center gap-2.5">
                <span
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-transform duration-150 group-hover/logout:scale-105',
                    isDark ? 'bg-rose-500/20 text-rose-400' : 'bg-rose-100 text-rose-600',
                  )}
                >
                  <LogOut className="h-4 w-4" />
                </span>
                <span>Log out</span>
              </span>
            </DropdownMenuItem>
            {canExitSchoolPortal && (
              <DropdownMenuItem
                onSelect={() => {
                  void logout({ exitSchool: true })
                }}
                className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-[var(--color-border)] px-2.5 py-2 text-[12.5px] font-semibold text-[var(--color-muted-foreground)] transition-colors focus:bg-[var(--color-primary-soft)] focus:text-[var(--color-primary)]"
              >
                <span className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--color-muted)]/15 text-[var(--color-muted-foreground)]">
                    <Building2 className="h-3.5 w-3.5" />
                  </span>
                  <span>Exit School</span>
                </span>
              </DropdownMenuItem>
            )}
          </div>
        </DropdownMenuContent>
      </DropdownMenu>

      <ChangePasswordModal open={changePasswordOpen} onOpenChange={setChangePasswordOpen} />
    </>
  )
}
