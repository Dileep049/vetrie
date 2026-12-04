import { useState, useCallback } from 'react'
import { Building2, Plus, Pencil, Trash2 } from 'lucide-react'
import type { Tenant } from '@/features/super-admin/types'
import type { TableColumn } from '@/types/common'
import { useTenants, useTenantMutations } from '@/features/super-admin/hooks/useSuperAdmin'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { TenantFormDialog } from '@/features/super-admin/components/TenantFormDialog'
import { ActiveBadge } from '@/features/super-admin/components/StatusBadges'
import { formatDate, formatNumber } from '@/features/super-admin/utils/formatters'
import { slugify } from '@/features/super-admin/utils/helpers'
import {
  Button,
  Card,
  CardContent,
  DataTable,
  RowActionsMenu,
  DropdownMenuItem,
  ConfirmDialog,
} from '@/components/ui'

export default function TenantsPage() {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Tenant | null>(null)
  const [deleting, setDeleting] = useState<Tenant | null>(null)

  const { data, isLoading, isError, refetch } = useTenants({ page, limit: 10, search, sortBy, sortOrder })
  const { create, update, remove } = useTenantMutations()

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const columns: TableColumn<Tenant>[] = [
    { id: 'name', header: 'Organization', accessorKey: 'name', sortable: true,
      cell: (row) => (
        <div>
          <p className="font-medium">{row.name}</p>
          <p className="text-xs text-[var(--color-muted)]">{row.slug}</p>
        </div>
      ),
    },
    { id: 'domain', header: 'Domain', accessorKey: 'domain', sortable: true,
      cell: (row) => row.domain ?? '—',
    },
    { id: 'contactEmail', header: 'Contact', accessorKey: 'contactEmail', sortable: true,
      cell: (row) => (
        <div>
          <p className="text-sm">{row.contactEmail}</p>
          {row.contactPhone && <p className="text-xs text-[var(--color-muted)]">{row.contactPhone}</p>}
        </div>
      ),
    },
    { id: 'schoolCount', header: 'Schools', accessorKey: 'schoolCount', sortable: true,
      cell: (row) => formatNumber(row.schoolCount),
    },
    { id: 'isActive', header: 'Status', sortable: true,
      cell: (row) => <ActiveBadge active={row.isActive} />,
    },
    { id: 'createdAt', header: 'Created', accessorKey: 'createdAt', sortable: true,
      cell: (row) => formatDate(row.createdAt),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tenants"
        description="Manage organizations and multi-tenant accounts on the platform."
        actions={
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <Plus className="h-4 w-4 mr-2" />
            Add Tenant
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
            searchPlaceholder="Search tenants..."
            searchValue={search}
            onSearch={setSearch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="tenants"
            emptyTitle="No tenants yet"
            emptyDescription="Create your first tenant organization to get started."
            renderMobileCard={(row) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary)]/10">
                      <Building2 className="h-5 w-5 text-[var(--color-primary)]" />
                    </div>
                    <div>
                      <p className="font-semibold">{row.name}</p>
                      <p className="text-xs text-[var(--color-muted)]">{row.contactEmail}</p>
                    </div>
                  </div>
                  <ActiveBadge active={row.isActive} />
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div><span className="text-[var(--color-muted)]">Schools:</span> {row.schoolCount}</div>
                  <div><span className="text-[var(--color-muted)]">Domain:</span> {row.domain ?? '—'}</div>
                </div>
                <div className="flex gap-2 pt-1">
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

      <TenantFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        tenant={editing}
        isLoading={create.isPending || update.isPending}
        onSubmit={(formData) => {
          const payload = { ...formData, slug: formData.slug || slugify(formData.name) }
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
        title="Delete tenant?"
        description={`This will permanently delete "${deleting?.name}". Tenants with schools cannot be deleted.`}
        confirmLabel="Delete"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
