import { cn } from '@/utils/cn'
import { APP_NAME } from '@/constants/app'
import { useAppBranding } from '../hooks/useSchoolBranding'

/** School logo (or original Vetriea logo mark), driven by the school's saved branding. */
export function BrandMark({
  size = 'md',
  showName = true,
  nameClassName,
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
        <img src={logoUrl} alt={appName} className={cn(box, 'shrink-0 object-contain')} />
        {showName && <span className={cn('truncate font-bold', nameClassName)}>{appName}</span>}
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
          aria-label="Vetriea"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
            <path d="M4.5 5.5h3.8L12 16.4l3.7-10.9h3.8L13.8 19.5h-3.6L4.5 5.5z" fill="#00A8B5" />
          </svg>
        </div>
      )
    }

    return (
      <img
        src="/vetriea-logo.png"
        alt="Vetriea"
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
          'flex shrink-0 items-center justify-center bg-gradient-to-br from-[#062B55] via-[#07547B] to-[#00A8B5] text-white shadow-sm',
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
