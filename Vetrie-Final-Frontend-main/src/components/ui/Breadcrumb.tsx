import { ChevronRight, Home } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { BreadcrumbItem } from '@/types/common'
import { cn } from '@/utils/cn'

interface BreadcrumbProps {
  items: BreadcrumbItem[]
  className?: string
}

export function Breadcrumb({ items, className }: BreadcrumbProps) {
  return (
    <nav aria-label="Breadcrumb" className={cn('flex items-center', className)}>
      <ol className="flex items-center gap-1 text-sm">
        <li>
          <Link
            to="/dashboard"
            className="flex items-center text-[var(--color-muted)] hover:text-[var(--color-foreground)] transition-colors"
            aria-label="Home"
          >
            <Home className="h-4 w-4" />
          </Link>
        </li>
        {items.map((item, index) => {
          const isLast = index === items.length - 1
          return (
            <li key={item.label} className="flex items-center gap-1">
              <ChevronRight className="h-4 w-4 text-[var(--color-muted-foreground)]" />
              {isLast || !item.path ? (
                <span className="font-medium text-[var(--color-foreground)]" aria-current="page">
                  {item.label}
                </span>
              ) : (
                <Link
                  to={item.path}
                  className="text-[var(--color-muted)] hover:text-[var(--color-foreground)] transition-colors"
                >
                  {item.label}
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
