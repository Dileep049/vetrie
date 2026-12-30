import { Link, useLocation } from 'react-router-dom'
import { Menu } from 'lucide-react'
import { getNavIcon } from '@/utils/navigation'
import { useMobileBottomNav } from '@/hooks/useMobileBottomNav'
import { useAppDispatch, useAppSelector } from '@/hooks/useAppStore'
import { setMobileMenuOpen } from '@/store/slices/uiSlice'
import { NavbarActions } from './NavbarActions'
import { SchoolIdentityBadge } from './SchoolIdentityBadge'
import { Button } from '@/components/ui'
import { cn } from '@/utils/cn'
import { BrandMark } from '@/features/setup/components/BrandMark'

export function MobileBottomNav() {
  const location = useLocation()
  const items = useMobileBottomNav()
  const mobileMenuOpen = useAppSelector((state) => state.ui.mobileMenuOpen)

  if (mobileMenuOpen) return null

  return (
    <nav
      className="lg:hidden fixed bottom-0 left-0 right-0 z-50 flex items-center justify-around border-t border-[var(--color-border)] bg-[var(--color-navbar)] px-1 pb-safe shadow-[0_-6px_24px_-10px_rgba(6,43,85,0.12)] backdrop-blur-xl transition-colors duration-200"
      aria-label="Mobile navigation"
    >
      {items.map((item) => {
        const Icon = getNavIcon(item.icon)
        const isActive =
          item.path === '/dashboard'
            ? location.pathname === '/dashboard'
            : location.pathname === item.path || location.pathname.startsWith(`${item.path}/`)

        return (
          <Link
            key={item.id}
            to={item.path ?? '#'}
            className={cn(
              'relative flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1 py-2 text-[10px] sm:text-xs font-medium transition-colors',
              isActive ? 'text-[var(--color-primary)] font-semibold' : 'text-[var(--color-muted)]',
            )}
          >
            {isActive && (
              <span
                className="absolute top-0 h-0.5 w-8 rounded-full"
                style={{ background: 'var(--color-brand-gradient-active)' }}
              />
            )}
            <Icon className={cn('h-5 w-5 shrink-0', isActive && 'text-[var(--color-primary)]')} />
            <span className="truncate max-w-full">{item.label}</span>
            {item.badge !== undefined && (
              <span className="absolute top-0.5 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--color-danger)] text-[9px] font-bold text-white">
                {item.badge}
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}

export function MobileHeader() {
  const dispatch = useAppDispatch()

  return (
    <header className="lg:hidden sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-[var(--color-border)] bg-[var(--color-navbar)] px-3 pt-[max(0px,env(safe-area-inset-top))] shadow-[var(--shadow-sm)] backdrop-blur-xl transition-colors duration-200">
      <Link to="/dashboard" className="flex min-w-0 shrink-0 items-center gap-2">
        <BrandMark size="sm" showName={false} nameClassName="text-[var(--color-navbar-foreground)]" />
      </Link>
      <div className="min-w-0 flex-1">
        <SchoolIdentityBadge compact />
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <NavbarActions compact />
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => dispatch(setMobileMenuOpen(true))}
          aria-label="Open menu"
          className="shrink-0 text-[var(--color-navbar-foreground)]"
        >
          <Menu className="h-5 w-5" />
        </Button>
      </div>
    </header>
  )
}
