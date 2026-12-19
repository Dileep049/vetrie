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
  getNavIconColor,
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
  const iconColor = getNavIconColor(item.id)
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
            className="vetriea-nav-icon h-[18px] w-[18px] shrink-0"
            style={{ color: hasActiveChild ? '#008C9E' : iconColor }}
          />
          {!collapsed && (
            <>
              <span className="flex-1 truncate text-left">{item.label}</span>
              <ChevronDown
                className={cn(
                  'h-4 w-4 shrink-0 text-[#5C7793] transition-transform duration-200',
                  expanded && 'rotate-180 text-[#008C9E]',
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
                  const childColor = getNavIconColor(child.id, iconColor)
                  return (
                    <Link
                      key={child.id}
                      to={child.path ?? '#'}
                      className={cn(
                        'vetriea-subnav-item group',
                        childActive && 'vetriea-subnav-item-active',
                      )}
                    >
                      {childActive && (
                        <span className="vetriea-nav-indicator" />
                      )}
                      <ChildIcon
                        className="vetriea-nav-icon h-4 w-4 shrink-0"
                        style={{ color: childActive ? '#008C9E' : childColor }}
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
        className="vetriea-nav-icon h-[18px] w-[18px] shrink-0"
        style={{ color: isActive ? '#008C9E' : iconColor }}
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
      animate={{ width: collapsed ? 74 : 260 }}
      transition={reduceMotion ? { duration: 0 } : { duration: 0.22, ease: 'easeInOut' }}
      className="vetriea-sidebar relative hidden h-dvh sticky top-0 shrink-0 flex-col lg:flex overflow-hidden"
    >
      {/* Brand Header (clean white, original Vetriea logo with no capsule or ERP badge) */}
      <div
        className={cn(
          'vetriea-sidebar-header flex h-16 shrink-0 items-center px-4',
          collapsed && 'justify-center px-2',
        )}
      >
        <Link to="/dashboard" className="flex items-center gap-2.5 min-w-0">
          <BrandMark
            showName={!collapsed}
            nameClassName="max-w-[175px] text-base text-[#071C3D]"
          />
        </Link>
      </div>

      {/* Categorized Navigation */}
      <nav
        className="vetriea-sidebar-scroll flex-1 overflow-y-auto px-3 py-3.5 space-y-4"
        aria-label="Main navigation"
      >
        {NAV_CATEGORIES.map((category) => {
          const items = navItems.filter((item) => category.ids.includes(item.id))
          if (items.length === 0) return null
          return (
            <div key={category.title} className="space-y-0.5">
              {!collapsed ? (
                <p className="px-2.5 pb-1 text-[10.5px] font-bold uppercase tracking-[0.13em] text-[#6E89A3]">
                  {category.title}
                </p>
              ) : (
                <div className="mx-auto my-1.5 h-px w-6 bg-[#DCEAF4]" aria-hidden="true" />
              )}
              {items.map((item) => (
                <NavLinkItem key={item.id} item={item} collapsed={collapsed} />
              ))}
            </div>
          )
        })}

        {uncategorized.length > 0 && (
          <div className="space-y-0.5">
            {uncategorized.map((item) => (
              <NavLinkItem key={item.id} item={item} collapsed={collapsed} />
            ))}
          </div>
        )}
      </nav>

      {/* Modern Collapse Toggle Button */}
      <div className="border-t border-[#E6F1F8] bg-white/75 p-3">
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
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white text-[#008C9E] shadow-2xs border border-[#D8E7F3]"
          >
            <ChevronsLeft className="h-4 w-4" />
          </motion.span>
        </button>
      </div>
    </motion.aside>
  )
}
