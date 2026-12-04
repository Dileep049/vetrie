import { Link } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '@/hooks/useAppStore'
import { setMobileMenuOpen } from '@/store/slices/uiSlice'
import { NAVIGATION_ITEMS } from '@/constants/navigation'
import { getNavIcon } from '@/utils/navigation'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { Drawer } from '@/components/ui'
import type { NavItem } from '@/types/common'

function filterNav(items: NavItem[], role?: string): NavItem[] {
  if (!role) return []
  if (role === 'super_admin') return items
  return items.filter((item) => !item.roles || item.roles.includes(role))
}

export function MobileSidebar() {
  const dispatch = useAppDispatch()
  const open = useAppSelector((state) => state.ui.mobileMenuOpen)
  const { user } = useAuth()
  const navItems = filterNav(NAVIGATION_ITEMS, user?.role)

  return (
    <Drawer
      open={open}
      onClose={() => dispatch(setMobileMenuOpen(false))}
      title="Menu"
      side="left"
      contentClassName="pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <nav className="space-y-1">
        {navItems.map((item) => {
          const Icon = getNavIcon(item.icon)
          if (item.children) {
            return (
              <div key={item.id} className="space-y-1">
                <p className="px-3 py-2 text-xs font-semibold uppercase text-[var(--color-muted)]">
                  {item.label}
                </p>
                {item.children.map((child) => {
                  const ChildIcon = getNavIcon(child.icon)
                  return (
                    <Link
                      key={child.id}
                      to={child.path ?? '#'}
                      onClick={() => dispatch(setMobileMenuOpen(false))}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-[var(--color-border)]/50 transition-colors"
                    >
                      <ChildIcon className="h-4 w-4" />
                      {child.label}
                    </Link>
                  )
                })}
              </div>
            )
          }
          return (
            <Link
              key={item.id}
              to={item.path ?? '#'}
              onClick={() => dispatch(setMobileMenuOpen(false))}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-[var(--color-border)]/50 transition-colors"
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          )
        })}
      </nav>
    </Drawer>
  )
}
