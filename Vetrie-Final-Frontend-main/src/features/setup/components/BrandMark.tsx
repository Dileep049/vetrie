import { cn } from '@/utils/cn'
import { useAppBranding } from '../hooks/useSchoolBranding'

/** School logo (or initial badge) plus app name, driven by the school's saved branding. */
export function BrandMark({
  size = 'md',
  showName = true,
  nameClassName,
}: {
  size?: 'sm' | 'md'
  showName?: boolean
  nameClassName?: string
}) {
  const { appName, logoUrl } = useAppBranding()
  const box = size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-9 w-9 rounded-xl'

  return (
    <>
      {logoUrl ? (
        <img src={logoUrl} alt={appName} className={cn(box, 'shrink-0 object-contain')} />
      ) : (
        <div className={cn(box, 'flex shrink-0 items-center justify-center bg-[var(--color-primary)]')}>
          <span className={cn('font-bold text-[var(--color-primary-foreground)]', size === 'sm' ? 'text-xs' : 'text-sm')}>
            {appName.charAt(0).toUpperCase()}
          </span>
        </div>
      )}
      {showName && <span className={cn('truncate font-bold', nameClassName)}>{appName}</span>}
    </>
  )
}
