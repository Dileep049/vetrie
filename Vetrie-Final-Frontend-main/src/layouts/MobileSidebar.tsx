import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { ChevronDown } from 'lucide-react'
import { useAppDispatch, useAppSelector } from '@/hooks/useAppStore'
import { setMobileMenuOpen } from '@/store/slices/uiSlice'
import { NAVIGATION_ITEMS } from '@/constants/navigation'
import { getNavIcon } from '@/utils/navigation'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { BrandMark } from '@/features/setup/components/BrandMark'
import { Drawer } from '@/components/ui'
import { cn } from '@/utils/cn'
import type { NavItem } from '@/types/common'
import {
  filterNavByRole,
  isRouteActive,
  NAV_CATEGORIES,
} from './sidebarNav'
import './Sidebar.css'

function MobileNavItem({
  item,
  onNavigate,
}: {
  item: NavItem
  onNavigate: () => void
}) {
  const location = useLocation()
  const reduceMotion = useReducedMotion()
  const Icon = getNavIcon(item.icon)
  const hasChildren = Boolean(item.children && item.children.length > 0)
  const hasActiveChild = Boolean(
    item.children?.some((child) => isRouteActive(location.pathname, child.path)),
  )
  const [expanded, setExpanded] = useState(hasActiveChild)

  if (hasChildren) {
    return (
      <div>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className={cn(
            'vetriea-nav-item group w-full cursor-pointer',
            hasActiveChild && 'vetriea-nav-item-active',
          )}
          aria-expanded={expanded}
        >
          {hasActiveChild && <span className="vetriea-nav-indicator" />}
          <Icon
            className={cn(
              'vetriea-nav-icon h-[18px] w-[18px] shrink-0',
              hasActiveChild ? 'text-[var(--color-primary-foreground)]' : 'text-[var(--color-sidebar-muted)]',
            )}
          />
          <span className="flex-1 truncate text-left">{item.label}</span>
          <ChevronDown
            className={cn(
              'h-4 w-4 shrink-0 text-[var(--color-sidebar-muted)] transition-transform duration-200',
              expanded && 'rotate-180 text-[var(--color-primary-foreground)]',
            )}
          />
        </button>

        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              initial={reduceMotion ? false : { height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.2, ease: 'easeOut' }}
              className="overflow-hidden"
            >
              <div className="vetriea-submenu-tree space-y-0.5">
                {item.children!.map((child) => {
                  const ChildIcon = getNavIcon(child.icon)
                  const active = isRouteActive(location.pathname, child.path)
                  return (
                    <Link
                      key={child.id}
                      to={child.path ?? '#'}
                      onClick={onNavigate}
                      className={cn(
                        'vetriea-subnav-item group',
                        active && 'vetriea-subnav-item-active',
                      )}
                    >
                      {active && <span className="vetriea-nav-indicator" />}
                      <ChildIcon
                        className={cn(
                          'vetriea-nav-icon h-4 w-4 shrink-0',
                          active ? 'text-[var(--color-accent)]' : 'text-[var(--color-sidebar-muted)]',
                        )}
                      />
                      <span className="truncate">{child.label}</span>
                    </Link>
                  )
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    )
  }

  const active = isRouteActive(location.pathname, item.path)
  return (
    <Link
      to={item.path ?? '#'}
      onClick={onNavigate}
      className={cn(
        'vetriea-nav-item group',
        active && 'vetriea-nav-item-active',
      )}
    >
      {active && <span className="vetriea-nav-indicator" />}
      <Icon
        className={cn(
          'vetriea-nav-icon h-[18px] w-[18px] shrink-0',
          active ? 'text-[var(--color-primary-foreground)]' : 'text-[var(--color-sidebar-muted)]',
        )}
      />
      <span className="truncate">{item.label}</span>
    </Link>
  )
}

export function MobileSidebar() {
  const dispatch = useAppDispatch()
  const open = useAppSelector((state) => state.ui.mobileMenuOpen)
  const { user } = useAuth()
  const navItems = filterNavByRole(NAVIGATION_ITEMS, user?.role)

  const close = () => dispatch(setMobileMenuOpen(false))
  const categorizedIds = new Set(NAV_CATEGORIES.flatMap((c) => c.ids))
  const uncategorized = navItems.filter((item) => !categorizedIds.has(item.id))

  return (
    <Drawer
      open={open}
      onClose={close}
      title={<BrandMark variant="sidebar" size="sm" />}
      side="left"
      className="vetriea-sidebar max-w-[300px] border-r-white/10"
      headerClassName="vetriea-sidebar-header"
      closeButtonClassName="text-[#CBE0F0] hover:bg-white/15 hover:text-white"
      contentClassName="vetriea-sidebar-scroll px-3 py-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
    >
      <nav className="space-y-4" aria-label="Mobile drawer navigation">
        {NAV_CATEGORIES.map((category) => {
          const items = navItems.filter((item) => category.ids.includes(item.id))
          if (items.length === 0) return null
          return (
            <div key={category.title} className="space-y-1">
              <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--color-sidebar-muted)]">
                {category.title}
              </p>
              {items.map((item) => (
                <MobileNavItem key={item.id} item={item} onNavigate={close} />
              ))}
            </div>
          )
        })}

        {uncategorized.length > 0 && (
          <div className="space-y-1">
            {uncategorized.map((item) => (
              <MobileNavItem key={item.id} item={item} onNavigate={close} />
            ))}
          </div>
        )}
      </nav>
    </Drawer>
  )
}
