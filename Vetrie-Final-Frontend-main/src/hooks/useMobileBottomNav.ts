import { useMemo } from 'react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useAppSelector } from '@/hooks/useAppStore'
import {
  getDefaultBottomNavIds,
  resolveBottomNavItems,
} from '@/constants/mobileNav'
import type { NavItem } from '@/types/common'

export function useMobileBottomNav(): NavItem[] {
  const { user } = useAuth()
  const bottomNavByUserId = useAppSelector((state) => state.ui.bottomNavByUserId)

  return useMemo(() => {
    if (!user?.id) return resolveBottomNavItems(getDefaultBottomNavIds(user?.role))
    const saved = bottomNavByUserId[user.id]
    const ids = saved?.length ? saved : getDefaultBottomNavIds(user.role)
    return resolveBottomNavItems(ids)
  }, [user?.id, user?.role, bottomNavByUserId])
}
