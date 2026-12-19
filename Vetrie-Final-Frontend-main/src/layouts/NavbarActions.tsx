import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Bell, ChevronDown, KeyRound, LogOut, Search, Settings, User } from 'lucide-react'
import { ChangePasswordModal } from '@/features/auth/components/ChangePasswordModal'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { ThemeSwitcher } from '@/features/theme/components/ThemeSwitcher'
import { NAVIGATION_ITEMS } from '@/constants/navigation'
import { getNavIcon } from '@/utils/navigation'
import { ROLE_LABELS } from '@/constants/roles'
import type { UserRole } from '@/types/auth'
import type { NavItem } from '@/types/common'
import { apiGet } from '@/lib/http'
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  UserAvatar,
} from '@/components/ui'
import { cn } from '@/utils/cn'

interface NavbarActionsProps {
  compact?: boolean
}

interface SearchRouteEntry {
  id: string
  label: string
  group: string
  path: string
  icon: string
}

function flattenSearchRoutes(items: NavItem[], role?: string, parentLabel?: string): SearchRouteEntry[] {
  if (!role) return []
  const result: SearchRouteEntry[] = []
  for (const item of items) {
    if (role !== 'super_admin' && item.roles && !item.roles.includes(role)) continue
    if (item.path) {
      result.push({
        id: item.id,
        label: item.label,
        group: parentLabel ?? 'Workspace',
        path: item.path,
        icon: item.icon,
      })
    }
    if (item.children) {
      result.push(...flattenSearchRoutes(item.children, role, item.label))
    }
  }
  return result
}

export function NavbarActions({ compact = false }: NavbarActionsProps) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [searchQuery, setSearchQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [changePasswordOpen, setChangePasswordOpen] = useState(false)
  const searchBoxRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const { data: notifications } = useQuery({
    queryKey: ['notifications-badge'],
    queryFn: () => apiGet<{ unreadCount: number }>('/notifications'),
    refetchInterval: 60_000,
    enabled: Boolean(user),
  })
  const unread = notifications?.unreadCount ?? 0

  const searchableRoutes = useMemo(
    () => flattenSearchRoutes(NAVIGATION_ITEMS, user?.role),
    [user?.role],
  )

  const filteredRoutes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return searchableRoutes.slice(0, 6)
    return searchableRoutes
      .filter(
        (r) =>
          r.label.toLowerCase().includes(q) ||
          r.group.toLowerCase().includes(q) ||
          r.path.toLowerCase().includes(q),
      )
      .slice(0, 8)
  }, [searchQuery, searchableRoutes])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (compact) setMobileSearchOpen(true)
        setTimeout(() => searchInputRef.current?.focus(), 20)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [compact])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false)
        if (compact) setMobileSearchOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [compact])

  const handleSelectRoute = (path: string) => {
    setSearchQuery('')
    setSearchFocused(false)
    setMobileSearchOpen(false)
    navigate(path)
  }

  return (
    <>
      {/* Global Module Search */}
      <div
        ref={searchBoxRef}
        className={cn(
          'relative',
          compact ? (mobileSearchOpen ? 'w-36 sm:w-52' : 'w-9') : 'w-72 xl:w-80',
        )}
      >
        {!compact || mobileSearchOpen ? (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647D98]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setSearchFocused(true)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && filteredRoutes.length > 0) {
                  e.preventDefault()
                  handleSelectRoute(filteredRoutes[0].path)
                } else if (e.key === 'Escape') {
                  setSearchFocused(false)
                  setMobileSearchOpen(false)
                }
              }}
              placeholder={compact ? 'Search...' : 'Search modules, pages...'}
              aria-label="Global module search"
              className="h-9 w-full rounded-xl border border-[#D2E3F0] bg-[#EDF6FA]/90 pl-9 pr-20 text-xs font-medium text-[#0B1F3A] placeholder:text-[#748CA3] transition-all focus:border-[#008C95] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#00C9D2]/20 sm:text-sm"
            />
            {!compact && (
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-[#D2E3F0] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#52677D] xl:inline-block">
                Ctrl + K
              </kbd>
            )}

            {searchFocused && filteredRoutes.length > 0 && (
              <div className="absolute left-0 right-0 top-11 z-50 overflow-hidden rounded-2xl border border-[#D5E5F1] bg-white/98 p-1.5 shadow-[0_18px_40px_-12px_rgba(6,43,85,0.22)] backdrop-blur-xl">
                <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#647D98]">
                  Quick Navigation
                </p>
                {filteredRoutes.map((route) => {
                  const Icon = getNavIcon(route.icon)
                  return (
                    <button
                      key={`${route.id}-${route.path}`}
                      type="button"
                      onClick={() => handleSelectRoute(route.path)}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition-colors hover:bg-[#EBF7FC]"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#E5F5FC] text-[#07547B]">
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-[#071C3D]">
                          {route.label}
                        </span>
                        <span className="block truncate text-[10px] text-[#647D98]">
                          {route.group}
                        </span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#8AA3BC]" />
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        ) : (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => {
              setMobileSearchOpen(true)
              setTimeout(() => searchInputRef.current?.focus(), 20)
            }}
            aria-label="Open search"
            className="text-[#4B6580] hover:bg-[#EAF4FA] hover:text-[#071C3D]"
          >
            <Search className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Right Actions Group */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        <ThemeSwitcher />

        {/* Animated Notifications Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              className="relative shrink-0 rounded-xl text-[#4B6580] hover:bg-[#EAF4FA] hover:text-[#071C3D]"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unread > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gradient-to-r from-[#07547B] to-[#00A8B5] px-1 text-[10px] font-bold text-white shadow-xs">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            <DropdownMenuLabel className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[#071C3D]">Notifications</span>
              {unread > 0 ? (
                <Badge variant="default" className="text-[10px]">{unread} unread</Badge>
              ) : (
                <Badge variant="outline" className="text-[10px]">All caught up</Badge>
              )}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <div className="px-2 py-3 text-xs text-[#4B6580]">
              {unread > 0
                ? `You have ${unread} unread notification${unread > 1 ? 's' : ''} waiting in your inbox.`
                : 'No unread alerts right now.'}
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/notifications" className="cursor-pointer justify-between font-medium text-[#07547B]">
                <span>Open Notifications Center</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User Profile Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className={cn(
                'flex cursor-pointer items-center rounded-xl border border-transparent transition-all hover:border-[#D2E3F0] hover:bg-[#F2F8FC] focus:outline-none focus:ring-2 focus:ring-[#00C9CC] shrink-0',
                compact ? 'p-1' : 'gap-2.5 py-1 pl-1.5 pr-2.5',
              )}
              aria-label="Account menu"
            >
              <UserAvatar
                avatarUrl={user?.avatarUrl || user?.avatar}
                firstName={user?.firstName}
                lastName={user?.lastName}
                size="sm"
                className="h-8 w-8 ring-2 ring-[#E5F5FC]"
              />
              {!compact && (
                <>
                  <div className="hidden md:block text-left">
                    <p className="text-xs font-semibold leading-none text-[#071C3D]">
                      {user?.firstName} {user?.lastName}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-[#008C9E]">
                      {user ? ROLE_LABELS[user.role as UserRole] : ''}
                    </p>
                  </div>
                  <ChevronDown className="hidden md:block h-3.5 w-3.5 text-[#647D98]" />
                </>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel>
              <div className="flex flex-col gap-1">
                <span className="text-sm font-semibold text-[#071C3D]">
                  {user?.firstName} {user?.lastName}
                </span>
                <span className="text-xs font-normal text-[#4B6580] truncate">{user?.email}</span>
                <div className="mt-1 flex flex-wrap gap-1">
                  {user?.role && (
                    <Badge variant="default" className="text-[10px]">
                      {ROLE_LABELS[user.role as UserRole]}
                    </Badge>
                  )}
                  {user?.schoolName && (
                    <Badge variant="outline" className="text-[10px]">
                      {user.schoolName}
                    </Badge>
                  )}
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/profile" className="cursor-pointer">
                <User className="mr-2 h-4 w-4 text-[#07547B]" />
                Profile
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => setChangePasswordOpen(true)}
              className="cursor-pointer"
            >
              <KeyRound className="mr-2 h-4 w-4 text-[#007D91]" />
              Change Password
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/settings/themes" className="cursor-pointer">
                <Settings className="mr-2 h-4 w-4 text-[#07547B]" />
                Appearance &amp; Settings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={logout} className="text-[var(--color-danger)] cursor-pointer font-medium">
              <LogOut className="mr-2 h-4 w-4" />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <ChangePasswordModal open={changePasswordOpen} onOpenChange={setChangePasswordOpen} />
    </>
  )
}
