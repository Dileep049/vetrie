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
        'relative overflow-hidden flex flex-col gap-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] px-5 py-4 shadow-[var(--shadow-sm)] transition-colors sm:flex-row sm:items-center sm:justify-between sm:px-6',
        className,
      )}
    >
      <div
        className="pointer-events-none absolute inset-y-0 left-0 w-1.5"
        style={{ background: 'linear-gradient(180deg, var(--color-tertiary), var(--color-primary), var(--color-accent))' }}
      />
      <div className="min-w-0 pl-1">
        <h1 className="text-xl font-bold tracking-tight text-[var(--color-foreground)] sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-[var(--color-muted)]">{description}</p>}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0 w-full sm:w-auto">
          {actions}
        </div>
      )}
    </div>
  )
}
