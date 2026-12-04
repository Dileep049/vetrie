import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, LogOut, Search, Settings, User } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { ThemeSwitcher } from '@/features/theme/components/ThemeSwitcher'
import { ROLE_LABELS } from '@/constants/roles'
import type { UserRole } from '@/types/auth'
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
  Input,
  UserAvatar,
} from '@/components/ui'
import { cn } from '@/utils/cn'

interface NavbarActionsProps {
  compact?: boolean
}

export function NavbarActions({ compact = false }: NavbarActionsProps) {
  const { user, logout } = useAuth()
  const [searchOpen, setSearchOpen] = useState(false)
  const { data: notifications } = useQuery({
    queryKey: ['notifications-badge'],
    queryFn: () => apiGet<{ unreadCount: number }>('/notifications'),
    refetchInterval: 60_000,
    enabled: Boolean(user),
  })
  const unread = notifications?.unreadCount ?? 0

  return (
    <>
      <div
        className={cn(
          'relative transition-all duration-200',
          searchOpen ? (compact ? 'w-28 sm:w-40' : 'w-64') : 'w-9',
        )}
      >
        {searchOpen ? (
          <Input
            placeholder="Search..."
            leftIcon={<Search className="h-4 w-4" />}
            className="h-9"
            autoFocus
            onBlur={() => setSearchOpen(false)}
          />
        ) : (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setSearchOpen(true)}
            aria-label="Open search"
          >
            <Search className="h-4 w-4" />
          </Button>
        )}
      </div>

      <ThemeSwitcher />

      <Button asChild variant="ghost" size="icon-sm" className="relative shrink-0" aria-label="Notifications">
        <Link to="/notifications">
          <Bell className="h-4 w-4" />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 px-0.5 items-center justify-center rounded-full bg-[var(--color-danger)] text-[10px] font-bold text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Link>
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className={cn(
              'flex items-center rounded-xl hover:bg-[var(--color-border)]/50 transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)] shrink-0',
              compact ? 'p-1' : 'gap-2 p-1.5',
            )}
            aria-label="Account menu"
          >
            <UserAvatar
              avatarUrl={user?.avatarUrl || user?.avatar}
              firstName={user?.firstName}
              lastName={user?.lastName}
              size="sm"
              className="h-8 w-8"
            />
            {!compact && (
              <div className="hidden md:block text-left">
                <p className="text-sm font-medium leading-none">
                  {user?.firstName} {user?.lastName}
                </p>
                <p className="text-xs text-[var(--color-muted)] mt-0.5">
                  {user ? ROLE_LABELS[user.role as UserRole] : ''}
                </p>
              </div>
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>
            <div className="flex flex-col gap-1">
              <span>{user?.email}</span>
              {user?.schoolName && (
                <Badge variant="outline" className="w-fit text-xs">
                  {user.schoolName}
                </Badge>
              )}
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/profile" className="cursor-pointer">
              <User className="mr-2 h-4 w-4" />
              Profile
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/settings/themes" className="cursor-pointer">
              <Settings className="mr-2 h-4 w-4" />
              Settings
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={logout} className="text-[var(--color-danger)] cursor-pointer">
            <LogOut className="mr-2 h-4 w-4" />
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}
