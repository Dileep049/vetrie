import { Building2, GraduationCap } from 'lucide-react'
import { cn } from '@/utils/cn'
import { APP_NAME } from '@/constants/app'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useAppBranding } from '../hooks/useSchoolBranding'

function getSchoolInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) return 'SC'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0]}${words[1][0]}`.toUpperCase()
}

/** School logo & name for signed-in school users, or Vetriea Eduverse on public/super-admin screens. */
export function BrandMark({
  size = 'md',
  showName = true,
  nameClassName,
  variant = 'light',
}: {
  size?: 'sm' | 'md'
  showName?: boolean
  nameClassName?: string
  variant?: 'light' | 'sidebar'
}) {
  const { user } = useAuth()
  const { branding, appName, logoUrl } = useAppBranding()
  const isSchoolUser = Boolean(user && user.role !== 'super_admin')
  const registeredSchoolName = isSchoolUser
    ? branding?.schoolName?.trim() || user?.schoolName?.trim() || ''
    : ''
  const displayName = registeredSchoolName || appName
  const isDefaultBrand = !isSchoolUser && !logoUrl && appName === APP_NAME
  const box = size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-9 w-9 rounded-xl'

  if (logoUrl && variant === 'sidebar') {
    return (
      <div className="flex items-center gap-2.5 min-w-0 select-none">
        <img src={logoUrl} alt={displayName} className={cn(box, 'shrink-0 object-contain bg-white/95 p-0.5')} />
        {showName && (
          <div className="min-w-0 leading-none">
            <span className={cn('block truncate text-sm font-extrabold tracking-tight text-white', nameClassName)}>
              {displayName}
            </span>
            <span
              className="mt-1 inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-[var(--color-primary-foreground)] shadow-xs"
              style={{ background: 'linear-gradient(90deg, var(--color-primary), var(--color-accent))' }}
            >
              {APP_NAME}
            </span>
          </div>
        )}
      </div>
    )
  }

  if (logoUrl) {
    return (
      <>
        <img src={logoUrl} alt={displayName} className={cn(box, 'shrink-0 object-contain bg-white/95 p-0.5')} />
        {showName && (
          <span
            className={cn(
              'truncate font-bold text-[#0B1F3A]',
              nameClassName,
            )}
          >
            {displayName}
          </span>
        )}
      </>
    )
  }

  if (variant === 'sidebar') {
    return (
      <div className="flex items-center gap-2.5 min-w-0 select-none">
        <div
          className={cn(
            box,
            'flex shrink-0 items-center justify-center border border-[var(--color-primary-border)] bg-[var(--color-primary-soft-strong)] text-[var(--color-accent)] shadow-sm',
          )}
        >
          {isSchoolUser && registeredSchoolName ? (
            <span className={cn('font-extrabold tracking-tight', size === 'sm' ? 'text-xs' : 'text-xs')}>
              {getSchoolInitials(registeredSchoolName)}
            </span>
          ) : (
            <GraduationCap className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
          )}
        </div>
        {showName && (
          <div className="min-w-0 leading-none">
            <span className={cn('block truncate font-extrabold tracking-tight text-white', registeredSchoolName ? 'text-sm' : 'text-lg')}>
              {isDefaultBrand ? 'Vetriea' : displayName}
            </span>
            <span
              className="mt-1 inline-flex items-center rounded-full px-2.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.14em] text-[var(--color-primary-foreground)] shadow-xs"
              style={{ background: 'linear-gradient(90deg, var(--color-primary), var(--color-accent))' }}
            >
              {registeredSchoolName ? APP_NAME : 'Eduverse'}
            </span>
          </div>
        )}
      </div>
    )
  }

  if (isSchoolUser && registeredSchoolName) {
    return (
      <>
        <div
          className={cn(
            box,
            'flex shrink-0 items-center justify-center border border-[#CBE8F6] bg-[#EDF7FB] text-[#082B4C] shadow-2xs',
          )}
        >
          <Building2 className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
        </div>
        {showName && <span className={cn('truncate font-bold text-[#0B1F3A]', nameClassName)}>{registeredSchoolName}</span>}
      </>
    )
  }

  if (isDefaultBrand) {
    if (!showName) {
      return (
        <div
          className={cn(
            box,
            'flex shrink-0 items-center justify-center border border-[#CBE8F6] bg-gradient-to-br from-[#F2FAFE] to-[#DCF3FA] shadow-2xs',
          )}
          aria-label="Vetriea Eduverse"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
            <path d="M4.5 5.5h3.8L12 16.4l3.7-10.9h3.8L13.8 19.5h-3.6L4.5 5.5z" fill="#008C95" />
          </svg>
        </div>
      )
    }

    return (
      <img
        src="/vetriea-logo.png"
        alt="Vetriea Eduverse"
        className={cn(size === 'sm' ? 'h-6' : 'h-7', 'w-auto object-contain select-none')}
        draggable={false}
      />
    )
  }

  return (
    <>
      <div
        className={cn(
          box,
          'flex shrink-0 items-center justify-center bg-gradient-to-br from-[#061D35] via-[#082B4C] to-[#008C95] text-white shadow-sm',
        )}
      >
        <span className={cn('font-bold', size === 'sm' ? 'text-xs' : 'text-sm')}>
          {appName.charAt(0).toUpperCase()}
        </span>
      </div>
      {showName && <span className={cn('truncate font-bold', nameClassName)}>{appName}</span>}
    </>
  )
}
