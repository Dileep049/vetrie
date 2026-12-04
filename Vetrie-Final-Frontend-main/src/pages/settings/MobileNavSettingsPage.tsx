import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useAppDispatch, useAppSelector } from '@/hooks/useAppStore'
import { resetUserBottomNav, setUserBottomNav } from '@/store/slices/uiSlice'
import {
  BOTTOM_NAV_MAX,
  BOTTOM_NAV_MIN,
  getBottomNavCatalogForRole,
  getDefaultBottomNavIds,
} from '@/constants/mobileNav'
import { getNavIcon } from '@/utils/navigation'
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
} from '@/components/ui'
import { cn } from '@/utils/cn'
import toast from 'react-hot-toast'

export default function MobileNavSettingsPage() {
  const { user } = useAuth()
  const dispatch = useAppDispatch()
  const savedIds = useAppSelector((state) =>
    user?.id ? state.ui.bottomNavByUserId[user.id] : undefined,
  )
  const catalog = useMemo(() => getBottomNavCatalogForRole(user?.role), [user?.role])
  const defaultIds = useMemo(() => getDefaultBottomNavIds(user?.role), [user?.role])

  const [selected, setSelected] = useState<string[]>(defaultIds)

  useEffect(() => {
    setSelected(savedIds?.length ? savedIds : defaultIds)
  }, [savedIds, defaultIds])

  const toggle = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id)
      if (prev.length >= BOTTOM_NAV_MAX) {
        toast.error(`You can select at most ${BOTTOM_NAV_MAX} items`)
        return prev
      }
      return [...prev, id]
    })
  }

  const isValid = selected.length >= BOTTOM_NAV_MIN && selected.length <= BOTTOM_NAV_MAX

  const save = () => {
    if (!user?.id || !isValid) return
    dispatch(setUserBottomNav({ userId: user.id, itemIds: selected }))
    toast.success('Mobile navigation updated')
  }

  const reset = () => {
    if (!user?.id) return
    dispatch(resetUserBottomNav(user.id))
    setSelected(defaultIds)
    toast.success('Reset to role defaults')
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Mobile Navigation</h1>
        <p className="text-[var(--color-muted)] mt-1">
          Choose {BOTTOM_NAV_MIN}–{BOTTOM_NAV_MAX} shortcuts for your bottom navigation bar on mobile.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Bottom Bar Shortcuts</CardTitle>
          <CardDescription>
            Selected: {selected.length} / {BOTTOM_NAV_MAX}
            {selected.length < BOTTOM_NAV_MIN && (
              <span className="text-[var(--color-danger)]"> — select at least {BOTTOM_NAV_MIN}</span>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {catalog.map((item) => {
            const Icon = getNavIcon(item.icon)
            const checked = selected.includes(item.id)
            const atMax = selected.length >= BOTTOM_NAV_MAX && !checked
            return (
              <label
                key={item.id}
                className={cn(
                  'flex items-center gap-3 rounded-xl border p-3 cursor-pointer transition-colors',
                  checked
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/5'
                    : 'border-[var(--color-border)] hover:border-[var(--color-primary)]/40',
                  atMax && 'opacity-50 cursor-not-allowed',
                )}
              >
                <Checkbox
                  checked={checked}
                  disabled={atMax}
                  onCheckedChange={() => toggle(item.id)}
                />
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)]/10">
                  <Icon className="h-4 w-4 text-[var(--color-primary)]" />
                </span>
                <span className="text-sm font-medium">{item.label}</span>
              </label>
            )
          })}
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button onClick={save} disabled={!isValid}>
          Save Navigation
        </Button>
        <Button variant="outline" onClick={reset}>
          Reset to Default
        </Button>
      </div>
    </div>
  )
}
