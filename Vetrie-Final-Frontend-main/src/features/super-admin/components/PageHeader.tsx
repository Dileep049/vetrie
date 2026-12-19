import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

interface PageHeaderProps {
  title: string
  description?: string
  actions?: ReactNode
  className?: string
}

export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  return (
    <div
      className={cn(
        'relative overflow-hidden flex flex-col gap-4 rounded-2xl border border-[#D5E6F2] bg-white px-5 py-4 shadow-[0_6px_24px_-12px_rgba(6,29,53,0.10)] sm:flex-row sm:items-center sm:justify-between sm:px-6',
        className,
      )}
    >
      <div className="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-[#082B4C] via-[#008C95] to-[#00C9D2]" />
      <div className="min-w-0 pl-1">
        <h1 className="text-xl font-bold tracking-tight text-[#0B1F3A] sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-[#52677D]">{description}</p>}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0 w-full sm:w-auto">
          {actions}
        </div>
      )}
    </div>
  )
}
