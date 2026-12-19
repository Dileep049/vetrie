import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from './Button'

interface ErrorStateProps {
  title?: string
  message?: string
  onRetry?: () => void
  className?: string
}

export function ErrorState({
  title = 'Something went wrong',
  message = 'An unexpected error occurred. Please try again.',
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div className={`flex flex-col items-center justify-center py-14 px-4 text-center ${className ?? ''}`}>
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-200 bg-rose-50">
        <AlertTriangle className="h-8 w-8 text-rose-500" />
      </div>
      <h3 className="text-base font-bold text-[#071C3D]">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-[#4B6580]">{message}</p>
      {onRetry && (
        <Button variant="outline" onClick={onRetry} className="mt-6 gap-2">
          <RefreshCw className="h-4 w-4" />
          Try Again
        </Button>
      )}
    </div>
  )
}
