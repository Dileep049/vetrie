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
    <nav aria-label="Breadcrumb" className={cn('inline-flex items-center', className)}>
      <ol className="flex flex-wrap items-center gap-1 rounded-full border border-[#D8E7F3] bg-white/85 px-3.5 py-1.5 text-xs shadow-xs backdrop-blur-sm">
        <li>
          <Link
            to="/dashboard"
            className="flex items-center text-[#647D98] hover:text-[#07547B] transition-colors"
            aria-label="Home"
          >
            <Home className="h-3.5 w-3.5" />
          </Link>
        </li>
        {items.map((item, index) => {
          const isLast = index === items.length - 1
          return (
            <li key={item.label} className="flex items-center gap-1">
              <ChevronRight className="h-3.5 w-3.5 text-[#9CB4CA]" />
              {isLast || !item.path ? (
                <span className="font-semibold text-[#071C3D]" aria-current="page">
                  {item.label}
                </span>
              ) : (
                <Link
                  to={item.path}
                  className="font-medium text-[#4B6580] hover:text-[#07547B] transition-colors"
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
