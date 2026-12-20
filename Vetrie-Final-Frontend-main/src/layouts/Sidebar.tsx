import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { ChevronDown, ChevronsLeft } from 'lucide-react'
import { NAVIGATION_ITEMS } from '@/constants/navigation'
import { getNavIcon } from '@/utils/navigation'
import { useAppDispatch, useAppSelector } from '@/hooks/useAppStore'
import { toggleSidebar } from '@/store/slices/uiSlice'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { BrandMark } from '@/features/setup/components/BrandMark'
import { Badge } from '@/components/ui'
import { cn } from '@/utils/cn'
import type { NavItem } from '@/types/common'
import {
  filterNavByRole,
  isRouteActive,
  NAV_CATEGORIES,
} from './sidebarNav'
import './Sidebar.css'

function NavLinkItem({
  item,
  collapsed,
}: {
  item: NavItem
  collapsed: boolean
}) {
  const location = useLocation()
  const reduceMotion = useReducedMotion()
  const Icon = getNavIcon(item.icon)
  const hasChildren = Boolean(item.children && item.children.length > 0)
  const hasActiveChild = Boolean(
    item.children?.some((child) => isRouteActive(location.pathname, child.path)),
  )
  const [expanded, setExpanded] = useState(hasActiveChild)

  useEffect(() => {
    if (hasActiveChild) setExpanded(true)
  }, [hasActiveChild])

  if (hasChildren) {
    return (
      <div>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className={cn(
            'vetriea-nav-item group w-full cursor-pointer',
            hasActiveChild && 'vetriea-nav-item-active',
            collapsed && 'justify-center px-2',
          )}
          aria-expanded={expanded}
          title={collapsed ? item.label : undefined}
        >
          {hasActiveChild && (
            <motion.span
              layoutId="vetriea-sidebar-indicator"
              transition={
                reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }
              }
              className="vetriea-nav-indicator"
            />
          )}
          <Icon
            className={cn(
              'vetriea-nav-icon h-[18px] w-[18px] shrink-0',
              hasActiveChild
                ? 'text-[var(--color-primary-foreground)]'
                : 'text-[var(--color-sidebar-muted)] group-hover:text-[var(--color-accent)]',
            )}
          />
          {!collapsed && (
            <>
              <span className="flex-1 truncate text-left">{item.label}</span>
              <ChevronDown
                className={cn(
                  'h-4 w-4 shrink-0 text-[var(--color-sidebar-muted)] transition-transform duration-200',
                  expanded && 'rotate-180 text-[var(--color-primary-foreground)]',
                )}
              />
            </>
          )}
        </button>

        <AnimatePresence initial={false}>
          {expanded && !collapsed && (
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
                  const childActive = isRouteActive(location.pathname, child.path)
                  return (
                    <Link
                      key={child.id}
                      to={child.path ?? '#'}
                      className={cn(
                        'vetriea-subnav-item group',
                        childActive && 'vetriea-subnav-item-active',
                      )}
                    >
                      {childActive && <span className="vetriea-nav-indicator" />}
                      <ChildIcon
                        className={cn(
                          'vetriea-nav-icon h-4 w-4 shrink-0',
                          childActive ? 'text-[var(--color-accent)]' : 'text-[var(--color-sidebar-muted)] group-hover:text-[var(--color-accent)]',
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

  const isActive = isRouteActive(location.pathname, item.path)

  return (
    <Link
      to={item.path ?? '#'}
      className={cn(
        'vetriea-nav-item group',
        isActive && 'vetriea-nav-item-active',
        collapsed && 'justify-center px-2',
      )}
      title={collapsed ? item.label : undefined}
    >
      {isActive && (
        <motion.span
          layoutId="vetriea-sidebar-indicator"
          transition={
            reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }
          }
          className="vetriea-nav-indicator"
        />
      )}
      <Icon
        className={cn(
          'vetriea-nav-icon h-[18px] w-[18px] shrink-0',
          isActive ? 'text-[var(--color-primary-foreground)]' : 'text-[var(--color-sidebar-muted)] group-hover:text-[var(--color-accent)]',
        )}
      />
      {!collapsed && (
        <>
          <span className="flex-1 truncate">{item.label}</span>
          {item.badge !== undefined && (
            <Badge variant="default" className="ml-auto text-[11px]">
              {item.badge}
            </Badge>
          )}
        </>
      )}
    </Link>
  )
}

export function Sidebar() {
  const dispatch = useAppDispatch()
  const collapsed = useAppSelector((state) => state.ui.sidebarCollapsed)
  const reduceMotion = useReducedMotion()
  const { user } = useAuth()
  const navItems = filterNavByRole(NAVIGATION_ITEMS, user?.role)

  const categorizedIds = new Set(NAV_CATEGORIES.flatMap((c) => c.ids))
  const uncategorized = navItems.filter((item) => !categorizedIds.has(item.id))

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 76 : 260 }}
      transition={reduceMotion ? { duration: 0 } : { duration: 0.22, ease: 'easeInOut' }}
      className="vetriea-sidebar relative hidden h-dvh sticky top-0 shrink-0 flex-col lg:flex overflow-hidden"
    >
      {/* Decorative dynamic wave in bottom-left */}
      <svg
        aria-hidden="true"
        viewBox="0 0 260 220"
        className="pointer-events-none absolute bottom-0 left-0 w-full opacity-35"
      >
        <path d="M0,120 C75,85 135,165 260,130 L260,220 L0,220 Z" fill="var(--color-primary)" />
        <path d="M0,160 C65,135 120,200 220,175 L220,220 L0,220 Z" fill="var(--color-accent)" opacity="0.65" />
      </svg>

      {/* Brand Header */}
      <div
        className={cn(
          'vetriea-sidebar-header relative z-10 flex h-16 shrink-0 items-center px-4',
          collapsed && 'justify-center px-2',
        )}
      >
        <Link to="/dashboard" className="flex items-center gap-2.5 min-w-0">
          <BrandMark variant="sidebar" showName={!collapsed} />
        </Link>
      </div>

      {/* Categorized Navigation */}
      <nav
        className="vetriea-sidebar-scroll relative z-10 flex-1 overflow-y-auto px-3 py-4 space-y-4"
        aria-label="Main navigation"
      >
        {NAV_CATEGORIES.map((category) => {
          const items = navItems.filter((item) => category.ids.includes(item.id))
          if (items.length === 0) return null
          return (
            <div key={category.title} className="space-y-1">
              {!collapsed ? (
                <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--color-sidebar-muted)]">
                  {category.title}
                </p>
              ) : (
                <div className="mx-auto my-1.5 h-px w-6 bg-white/15" aria-hidden="true" />
              )}
              {items.map((item) => (
                <NavLinkItem key={item.id} item={item} collapsed={collapsed} />
              ))}
            </div>
          )
        })}

        {uncategorized.length > 0 && (
          <div className="space-y-1">
            {uncategorized.map((item) => (
              <NavLinkItem key={item.id} item={item} collapsed={collapsed} />
            ))}
          </div>
        )}
      </nav>

      {/* Collapse Toggle Button */}
      <div className="relative z-10 border-t border-white/10 bg-black/15 p-3 backdrop-blur-md">
        <button
          type="button"
          onClick={() => dispatch(toggleSidebar())}
          className={cn(
            'vetriea-collapse-btn',
            collapsed ? 'justify-center px-2' : 'justify-between',
          )}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {!collapsed && <span className="truncate">Collapse Menu</span>}
          <motion.span
            animate={{ rotate: collapsed ? 180 : 0 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.22, ease: 'easeInOut' }}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/12 text-[var(--color-accent)]"
          >
            <ChevronsLeft className="h-4 w-4" />
          </motion.span>
        </button>
      </div>
    </motion.aside>
  )
}
