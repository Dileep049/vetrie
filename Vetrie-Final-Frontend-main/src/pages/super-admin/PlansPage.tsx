import { useState, useCallback } from 'react'
import { CreditCard, Plus, Pencil, Trash2, Star } from 'lucide-react'
import type { Plan } from '@/features/super-admin/types'
import type { TableColumn } from '@/types/common'
import { usePlans, usePlanMutations } from '@/features/super-admin/hooks/useSuperAdmin'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { PlanFormDialog } from '@/features/super-admin/components/PlanFormDialog'
import { ActiveBadge } from '@/features/super-admin/components/StatusBadges'
import { formatCurrency } from '@/features/super-admin/utils/formatters'
import { slugify } from '@/features/super-admin/utils/helpers'
import {
  Button,
  Card,
  CardContent,
  Badge,
  DataTable,
  RowActionsMenu,
  DropdownMenuItem,
  ConfirmDialog,
} from '@/components/ui'

export default function PlansPage() {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState('price')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Plan | null>(null)
  const [deleting, setDeleting] = useState<Plan | null>(null)

  const { data, isLoading, isError, refetch } = usePlans({ page, limit: 10, search, sortBy, sortOrder })
  const { create, update, remove } = usePlanMutations()

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const columns: TableColumn<Plan>[] = [
    { id: 'name', header: 'Plan', accessorKey: 'name', sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-2">
          <div>
            <p className="font-medium">{row.name}</p>
            <p className="text-xs text-[var(--color-muted)] capitalize">{row.tier}</p>
          </div>
          {row.isPopular && (
            <Badge variant="warning" className="text-[10px]">
              <Star className="h-3 w-3 mr-0.5" /> Popular
            </Badge>
          )}
        </div>
      ),
    },
    { id: 'price', header: 'Price', accessorKey: 'price', sortable: true,
      cell: (row) => (
        <div>
          <p className="font-medium">{formatCurrency(row.price, row.currency)}</p>
          <p className="text-xs text-[var(--color-muted)] capitalize">/{row.billingCycle}</p>
        </div>
      ),
    },
    { id: 'maxStudents', header: 'Limits', sortable: true,
      cell: (row) => (
        <div className="text-sm">
          <p>{row.maxStudents.toLocaleString()} students</p>
          <p className="text-xs text-[var(--color-muted)]">{row.maxStaff} staff · {row.maxStorage}GB</p>
        </div>
      ),
    },
    { id: 'features', header: 'Features',
      cell: (row) => (
        <span className="text-sm text-[var(--color-muted)]">{row.features.length} features</span>
      ),
    },
    { id: 'isActive', header: 'Status', sortable: true,
      cell: (row) => <ActiveBadge active={row.isActive} />,
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscription Plans"
        description="Define pricing tiers and feature sets for schools."
        actions={
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <Plus className="h-4 w-4 mr-2" />
            Create Plan
          </Button>
        }
      />

      {/* Plan cards preview */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(data?.data ?? []).slice(0, 4).map((plan) => (
          <Card
            key={plan.id}
            className={`relative cursor-pointer transition-all hover:shadow-md ${plan.isPopular ? 'ring-2 ring-[var(--color-primary)]' : ''}`}
            onClick={() => { setEditing(plan); setFormOpen(true) }}
          >
            {plan.isPopular && (
              <div className="absolute -top-2.5 left-1/2 -translate-x-1/2">
                <Badge className="text-[10px]"><Star className="h-3 w-3 mr-0.5" /> Most Popular</Badge>
              </div>
            )}
            <CardContent className="p-5 text-center">
              <p className="text-sm font-medium text-[var(--color-muted)] capitalize">{plan.tier}</p>
              <p className="text-2xl font-bold mt-1">{formatCurrency(plan.price)}</p>
              <p className="text-xs text-[var(--color-muted)] capitalize">per {plan.billingCycle}</p>
              <p className="text-sm font-semibold mt-3">{plan.name}</p>
              <ul className="mt-3 space-y-1 text-left">
                {plan.features.slice(0, 3).map((f) => (
                  <li key={f} className="text-xs text-[var(--color-muted)] flex items-center gap-1.5">
                    <div className="h-1 w-1 rounded-full bg-[var(--color-primary)]" />
                    {f}
                  </li>
                ))}
                {plan.features.length > 3 && (
                  <li className="text-xs text-[var(--color-primary)]">+{plan.features.length - 3} more</li>
                )}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="p-6">
          <DataTable
            data={data?.data ?? []}
            columns={columns}
            isLoading={isLoading}
            isError={isError}
            onRetry={refetch}
            searchPlaceholder="Search plans..."
            searchValue={search}
            onSearch={setSearch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="plans"
            emptyTitle="No plans configured"
            emptyDescription="Create subscription plans for schools to purchase."
            renderMobileCard={(row) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary)]/10">
                      <CreditCard className="h-5 w-5 text-[var(--color-primary)]" />
                    </div>
                    <div>
                      <p className="font-semibold">{row.name}</p>
                      <p className="text-lg font-bold text-[var(--color-secondary)]">{formatCurrency(row.price)}</p>
                    </div>
                  </div>
                  <ActiveBadge active={row.isActive} />
                </div>
                <p className="text-sm text-[var(--color-muted)]">{row.description}</p>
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

      <PlanFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        plan={editing}
        isLoading={create.isPending || update.isPending}
        onSubmit={(formData) => {
          const payload = {
            ...formData,
            slug: slugify(formData.name),
            currency: 'INR',
            features: formData.features.split('\n').map((f) => f.trim()).filter(Boolean),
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
        title="Delete plan?"
        description={`This will permanently delete the "${deleting?.name}" plan.`}
        confirmLabel="Delete"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
