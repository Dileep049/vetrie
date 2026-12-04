import { useMemo } from 'react'
import { useLocation } from 'react-router-dom'
import { NAVIGATION_ITEMS } from '@/constants/navigation'
import type { BreadcrumbItem, NavItem } from '@/types/common'

function findBreadcrumb(path: string, items: NavItem[], trail: BreadcrumbItem[] = []): BreadcrumbItem[] | null {
  for (const item of items) {
    if (item.path === path) {
      return [...trail, { label: item.label, path: item.path }]
    }
    if (item.children) {
      const childTrail = [...trail, { label: item.label }]
      const found = findBreadcrumb(path, item.children, childTrail)
      if (found) return found
    }
  }
  return null
}

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/settings/themes': 'Themes',
  '/profile': 'Profile',
}

export function useBreadcrumbs(): BreadcrumbItem[] {
  const location = useLocation()

  return useMemo(() => {
    const fromNav = findBreadcrumb(location.pathname, NAVIGATION_ITEMS)
    if (fromNav) return fromNav

    const title = PAGE_TITLES[location.pathname]
    if (title) return [{ label: title }]

    return []
  }, [location.pathname])
}
