import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronDown, PanelLeftClose, PanelLeft } from 'lucide-react'
import { NAVIGATION_ITEMS } from '@/constants/navigation'
import { getNavIcon } from '@/utils/navigation'
import { useAppDispatch, useAppSelector } from '@/hooks/useAppStore'
import { toggleSidebar } from '@/store/slices/uiSlice'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { BrandMark } from '@/features/setup/components/BrandMark'
import { Badge } from '@/components/ui'
import { cn } from '@/utils/cn'
import type { NavItem } from '@/types/common'

function filterNavByRole(items: NavItem[], role?: string): NavItem[] {
  if (!role) return []
  if (role === 'super_admin') return items

  return items
    .filter((item) => !item.roles || item.roles.includes(role))
    .map((item) => ({
      ...item,
      children: item.children ? filterNavByRole(item.children, role) : undefined,
    }))
    .filter((item) => !item.children || item.children.length > 0)
}

function NavLinkItem({
  item,
  collapsed,
  depth = 0,
}: {
  item: NavItem
  collapsed: boolean
  depth?: number
}) {
  const location = useLocation()
  const [expanded, setExpanded] = useState(false)
  const Icon = getNavIcon(item.icon)
  const isActive = item.path ? location.pathname === item.path : false
  const hasChildren = item.children && item.children.length > 0

  if (hasChildren) {
    return (
      <div>
        <button
          onClick={() => setExpanded(!expanded)}
          className={cn(
            'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
            'text-[var(--color-sidebar-foreground)]/70 hover:bg-white/5 hover:text-[var(--color-sidebar-foreground)]',
            collapsed && 'justify-center px-2',
          )}
          aria-expanded={expanded}
        >
          <Icon className="h-5 w-5 shrink-0" />
          {!collapsed && (
            <>
              <span className="flex-1 text-left">{item.label}</span>
              <ChevronDown className={cn('h-4 w-4 transition-transform', expanded && 'rotate-180')} />
            </>
          )}
        </button>
        <AnimatePresence>
          {expanded && !collapsed && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="ml-4 mt-1 space-y-0.5 border-l border-white/10 pl-3">
                {item.children!.map((child) => (
                  <NavLinkItem key={child.id} item={child} collapsed={collapsed} depth={depth + 1} />
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    )
  }

  return (
    <Link
      to={item.path ?? '#'}
      className={cn(
        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
        isActive
          ? 'bg-[var(--color-primary)]/15 text-[var(--color-primary)]'
          : 'text-[var(--color-sidebar-foreground)]/70 hover:bg-white/5 hover:text-[var(--color-sidebar-foreground)]',
        collapsed && 'justify-center px-2',
      )}
      title={collapsed ? item.label : undefined}
    >
      <Icon className="h-5 w-5 shrink-0" />
      {!collapsed && (
        <>
          <span className="flex-1">{item.label}</span>
          {item.badge !== undefined && (
            <Badge variant="default" className="ml-auto">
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
  const { user } = useAuth()
  const navItems = filterNavByRole(NAVIGATION_ITEMS, user?.role)

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 72 : 260 }}
      transition={{ duration: 0.2, ease: 'easeInOut' }}
      className="hidden lg:flex flex-col border-r border-white/5 bg-[var(--color-sidebar)] h-screen sticky top-0 shrink-0"
    >
      <div className={cn('flex h-16 items-center border-b border-white/5 px-4', collapsed && 'justify-center')}>
        <Link to="/dashboard" className="flex items-center gap-2.5">
          <BrandMark showName={!collapsed} nameClassName="max-w-[180px] text-lg text-[var(--color-sidebar-foreground)]" />
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-0.5" aria-label="Main navigation">
        {navItems.map((item) => (
          <NavLinkItem key={item.id} item={item} collapsed={collapsed} />
        ))}
      </nav>

      <div className="border-t border-white/5 p-3">
        <button
          onClick={() => dispatch(toggleSidebar())}
          className="flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm text-[var(--color-sidebar-foreground)]/70 hover:bg-white/5 transition-colors"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeft className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
          {!collapsed && <span>Collapse</span>}
        </button>
      </div>
    </motion.aside>
  )
}
