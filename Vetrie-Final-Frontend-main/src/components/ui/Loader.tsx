import { cn } from '@/utils/cn'

interface LoaderProps {
  size?: 'sm' | 'md' | 'lg'
  className?: string
  label?: string
}

const sizeMap = {
  sm: 'h-4 w-4',
  md: 'h-8 w-8',
  lg: 'h-12 w-12',
}

export function Loader({ size = 'md', className, label = 'Loading...' }: LoaderProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3', className)} role="status" aria-label={label}>
      <svg
        className={cn('animate-spin text-[var(--color-primary)]', sizeMap[size])}
        viewBox="0 0 24 24"
        fill="none"
      >
        <circle className="opacity-20" cx="12" cy="12" r="10" stroke="var(--color-secondary)" strokeWidth="4" />
        <path
          className="opacity-85"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
        />
      </svg>
      {label && <span className="text-sm text-[var(--color-muted)] sr-only">{label}</span>}
    </div>
  )
}

export function PageLoader() {
  return (
    <div className="flex min-h-[380px] items-center justify-center">
      <Loader size="lg" />
    </div>
  )
}
