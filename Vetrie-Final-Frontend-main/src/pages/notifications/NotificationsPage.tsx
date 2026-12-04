import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle, Info, AlertTriangle } from 'lucide-react'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { apiGet, apiPost } from '@/lib/http'
import { Button, Card, CardContent, Badge } from '@/components/ui'
import { formatDate } from '@/features/super-admin/utils/formatters'

interface AppNotification {
  id: string
  type: string
  title: string
  message: string
  readAt?: string
  createdAt: string
}

function iconFor(type: string) {
  if (type.includes('reject') || type.includes('absent')) return AlertTriangle
  if (type.includes('approv') || type.includes('hired') || type.includes('payroll')) return CheckCircle
  return Info
}

export default function NotificationsPage() {
  const qc = useQueryClient()
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiGet<{ items: AppNotification[]; unreadCount: number }>('/notifications'),
  })

  const markRead = useMutation({
    mutationFn: (id: string) => apiPost(`/notifications/${id}/read`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })
  const markAll = useMutation({
    mutationFn: () => apiPost('/notifications/read-all', {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const items = data?.items ?? []
  const unread = data?.unreadCount ?? 0

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description={unread > 0 ? `${unread} unread notification(s)` : 'You are all caught up.'}
        actions={
          unread > 0 ? (
            <Button size="sm" variant="outline" onClick={() => markAll.mutate()} disabled={markAll.isPending}>
              Mark all read
            </Button>
          ) : undefined
        }
      />

      {isLoading && <p className="text-sm text-[var(--color-muted)]">Loading…</p>}
      {isError && (
        <div className="space-y-2">
          <p className="text-sm text-[var(--color-danger)]">Failed to load notifications.</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
        </div>
      )}

      <div className="space-y-3">
        {!isLoading && items.length === 0 && (
          <Card><CardContent className="p-6 text-sm text-[var(--color-muted)]">No notifications yet</CardContent></Card>
        )}
        {items.map((notification) => {
          const Icon = iconFor(notification.type)
          const read = Boolean(notification.readAt)
          return (
            <Card
              key={notification.id}
              className={read ? 'opacity-75' : 'border-[var(--color-primary)]/20 cursor-pointer'}
              onClick={() => { if (!read) markRead.mutate(notification.id) }}
            >
              <CardContent className="p-4 flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-sm">{notification.title}</p>
                    {!read && <Badge variant="default" className="shrink-0 text-[10px]">New</Badge>}
                  </div>
                  <p className="text-sm text-[var(--color-muted)] mt-1">{notification.message}</p>
                  <p className="text-xs text-[var(--color-muted)] mt-2">{formatDate(notification.createdAt)}</p>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
