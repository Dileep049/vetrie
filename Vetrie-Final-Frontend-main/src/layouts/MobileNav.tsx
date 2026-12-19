import { Link, useLocation } from 'react-router-dom'
import { Menu } from 'lucide-react'
import { getNavIcon } from '@/utils/navigation'
import { useMobileBottomNav } from '@/hooks/useMobileBottomNav'
import { useAppDispatch, useAppSelector } from '@/hooks/useAppStore'
import { setMobileMenuOpen } from '@/store/slices/uiSlice'
import { NavbarActions } from './NavbarActions'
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
      className="lg:hidden fixed bottom-0 left-0 right-0 z-50 flex items-center justify-around border-t border-[#D8E7F3] bg-white/92 px-1 pb-safe shadow-[0_-6px_24px_-10px_rgba(6,43,85,0.12)] backdrop-blur-xl"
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
              isActive ? 'text-[#07547B] font-semibold' : 'text-[#647D98]',
            )}
          >
            {isActive && (
              <span className="absolute top-0 h-0.5 w-8 rounded-full bg-gradient-to-r from-[#07547B] to-[#00C9CC]" />
            )}
            <Icon className={cn('h-5 w-5 shrink-0', isActive && 'text-[#00A8B5]')} />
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
    <header className="lg:hidden sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-[#D8E7F3] bg-white/88 px-3 pt-[max(0px,env(safe-area-inset-top))] shadow-[0_4px_18px_-8px_rgba(6,43,85,0.1)] backdrop-blur-xl">
      <Link to="/dashboard" className="flex min-w-0 flex-1 items-center gap-2">
        <BrandMark size="sm" nameClassName="text-[#071C3D]" />
      </Link>

      <div className="flex shrink-0 items-center gap-1">
        <NavbarActions compact />
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => dispatch(setMobileMenuOpen(true))}
          aria-label="Open menu"
          className="shrink-0 text-[#071C3D]"
        >
          <Menu className="h-5 w-5" />
        </Button>
      </div>
    </header>
  )
}
