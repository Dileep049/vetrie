import { useState, useCallback } from 'react'
import { Receipt, Plus, Pencil, Trash2 } from 'lucide-react'
import type { Subscription } from '@/features/super-admin/types'
import type { TableColumn } from '@/types/common'
import {
  useSubscriptions,
  useSubscriptionMutations,
  useAllSchools,
  useAllPlans,
} from '@/features/super-admin/hooks/useSuperAdmin'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { SubscriptionFormDialog } from '@/features/super-admin/components/SubscriptionFormDialog'
import { SubscriptionStatusBadge } from '@/features/super-admin/components/StatusBadges'
import { formatCurrency, formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button,
  Card,
  CardContent,
  DataTable,
  RowActionsMenu,
  DropdownMenuItem,
  ConfirmDialog,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui'

export default function SubscriptionsPage() {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Subscription | null>(null)
  const [deleting, setDeleting] = useState<Subscription | null>(null)

  const { data, isLoading, isError, refetch } = useSubscriptions({
    page, limit: 10, search, sortBy, sortOrder,
    status: statusFilter && statusFilter !== 'all' ? statusFilter : undefined,
  })
  const { data: schools = [] } = useAllSchools()
  const { data: plans = [] } = useAllPlans()
  const { create, update, remove } = useSubscriptionMutations()

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const columns: TableColumn<Subscription>[] = [
    { id: 'schoolName', header: 'School', accessorKey: 'schoolName', sortable: true,
      cell: (row) => (
        <div>
          <p className="font-medium">{row.schoolName}</p>
          <p className="text-xs text-[var(--color-muted)]">{row.tenantName}</p>
        </div>
      ),
    },
    { id: 'planName', header: 'Plan', accessorKey: 'planName', sortable: true },
    { id: 'status', header: 'Status', sortable: true,
      cell: (row) => <SubscriptionStatusBadge status={row.status} />,
    },
    { id: 'amount', header: 'Amount', accessorKey: 'amount', sortable: true,
      cell: (row) => (
        <div>
          <p className="font-medium">{formatCurrency(row.amount, row.currency)}</p>
          <p className="text-xs text-[var(--color-muted)] capitalize">{row.billingCycle}</p>
        </div>
      ),
    },
    { id: 'startDate', header: 'Period', sortable: true,
      cell: (row) => (
        <div className="text-sm">
          <p>{formatDate(row.startDate)}</p>
          <p className="text-xs text-[var(--color-muted)]">to {formatDate(row.endDate)}</p>
        </div>
      ),
    },
    { id: 'nextBillingDate', header: 'Next Billing',
      cell: (row) => row.nextBillingDate ? formatDate(row.nextBillingDate) : '—',
    },
    { id: 'autoRenew', header: 'Auto Renew',
      cell: (row) => row.autoRenew ? 'Yes' : 'No',
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscriptions"
        description="Manage school subscriptions, billing cycles, and renewals."
        actions={
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <Plus className="h-4 w-4 mr-2" />
            New Subscription
          </Button>
        }
      />

      <Card>
        <CardContent className="p-6">
          <DataTable
            data={data?.data ?? []}
            columns={columns}
            isLoading={isLoading}
            isError={isError}
            onRetry={refetch}
            searchPlaceholder="Search subscriptions..."
            searchValue={search}
            onSearch={setSearch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="subscriptions"
            toolbar={
              <Select value={statusFilter || 'all'} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-36 h-9">
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="trial">Trial</SelectItem>
                  <SelectItem value="expired">Expired</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                  <SelectItem value="suspended">Suspended</SelectItem>
                </SelectContent>
              </Select>
            }
            emptyTitle="No subscriptions"
            emptyDescription="Create a subscription when a school signs up for a plan."
            renderMobileCard={(row) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary)]/10">
                      <Receipt className="h-5 w-5 text-[var(--color-primary)]" />
                    </div>
                    <div>
                      <p className="font-semibold">{row.schoolName}</p>
                      <p className="text-xs text-[var(--color-muted)]">{row.planName}</p>
                    </div>
                  </div>
                  <SubscriptionStatusBadge status={row.status} />
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div><span className="text-[var(--color-muted)]">Amount:</span> {formatCurrency(row.amount)}</div>
                  <div><span className="text-[var(--color-muted)]">Billing:</span> <span className="capitalize">{row.billingCycle}</span></div>
                  <div><span className="text-[var(--color-muted)]">Start:</span> {formatDate(row.startDate)}</div>
                  <div><span className="text-[var(--color-muted)]">Auto Renew:</span> {row.autoRenew ? 'Yes' : 'No'}</div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="flex-1" onClick={() => { setEditing(row); setFormOpen(true) }}>
                    <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                  </Button>
                  <Button size="sm" variant="outline" className="text-[var(--color-danger)]" onClick={() => setDeleting(row)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}
            rowActions={(row) => (
              <RowActionsMenu>
                <DropdownMenuItem onClick={() => { setEditing(row); setFormOpen(true) }}>
                  <Pencil className="mr-2 h-4 w-4" /> Edit
                </DropdownMenuItem>
                <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => setDeleting(row)}>
                  <Trash2 className="mr-2 h-4 w-4" /> Delete
                </DropdownMenuItem>
              </RowActionsMenu>
            )}
          />
        </CardContent>
      </Card>

      <SubscriptionFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        subscription={editing}
        schools={schools}
        plans={plans}
        isLoading={create.isPending || update.isPending}
        onSubmit={(formData) => {
          const payload = {
            ...formData,
            currency: 'INR',
            startDate: new Date(formData.startDate).toISOString(),
            endDate: new Date(formData.endDate).toISOString(),
          }
          if (editing) {
            update.mutate({ id: editing.id, data: payload }, { onSuccess: () => setFormOpen(false) })
          } else {
            create.mutate(payload, { onSuccess: () => setFormOpen(false) })
          }
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title="Delete subscription?"
        description={`Remove subscription for "${deleting?.schoolName}"?`}
        confirmLabel="Delete"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
