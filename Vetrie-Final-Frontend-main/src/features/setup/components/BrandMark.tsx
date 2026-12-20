import { GraduationCap } from 'lucide-react'
import { cn } from '@/utils/cn'
import { APP_NAME } from '@/constants/app'
import { useAppBranding } from '../hooks/useSchoolBranding'

/** School logo (or original Vetriea Eduverse logo mark), driven by the school's saved branding. */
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
  const { appName, logoUrl } = useAppBranding()
  const isDefaultBrand = !logoUrl && appName === APP_NAME
  const box = size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-9 w-9 rounded-xl'

  if (logoUrl) {
    return (
      <>
        <img src={logoUrl} alt={appName} className={cn(box, 'shrink-0 object-contain bg-white/95 p-0.5')} />
        {showName && (
          <span
            className={cn(
              'truncate font-bold',
              variant === 'sidebar' ? 'text-white' : 'text-[#0B1F3A]',
              nameClassName,
            )}
          >
            {appName}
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
          <GraduationCap className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
        </div>
        {showName && (
          <div className="min-w-0 leading-none">
            <span className="block truncate text-lg font-extrabold tracking-tight text-white">
              {isDefaultBrand ? 'Vetriea' : appName}
            </span>
            <span
              className="mt-1 inline-flex items-center rounded-full px-2.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.14em] text-[var(--color-primary-foreground)] shadow-xs"
              style={{ background: 'linear-gradient(90deg, var(--color-primary), var(--color-accent))' }}
            >
              Eduverse
            </span>
          </div>
        )}
      </div>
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
