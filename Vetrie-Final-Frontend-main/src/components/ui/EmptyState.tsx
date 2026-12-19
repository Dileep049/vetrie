import type { LucideIcon } from 'lucide-react'
import { Inbox } from 'lucide-react'
import { Button } from './Button'

interface EmptyStateProps {
  icon?: LucideIcon
  title: string
  description?: string
  actionLabel?: string
  onAction?: () => void
  className?: string
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  actionLabel,
  onAction,
  className,
}: EmptyStateProps) {
  return (
    <div className={`flex flex-col items-center justify-center py-14 px-4 text-center ${className ?? ''}`}>
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#CBE7F6] bg-gradient-to-br from-[#E5F5FC] to-[#F3FAFE] shadow-xs">
        <Icon className="h-8 w-8 text-[#07547B]" />
      </div>
      <h3 className="text-base font-bold text-[#071C3D]">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-sm text-[#4B6580]">{description}</p>
      )}
      {actionLabel && onAction && (
        <Button onClick={onAction} className="mt-6">
          {actionLabel}
        </Button>
      )}
    </div>
  )
}
