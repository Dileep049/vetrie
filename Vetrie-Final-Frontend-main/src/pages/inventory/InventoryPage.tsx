import { useState, useCallback } from 'react'
import { Package, Plus, Pencil, Trash2 } from 'lucide-react'
import type { InventoryItem } from '@/features/operations/types/inventory'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useInventory, useInventoryMutations } from '@/features/operations/hooks/useOperations'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { InventoryFormDialog } from '@/features/operations/components/InventoryFormDialog'
import { StockStatusBadge } from '@/features/operations/components/StatusBadges'
import { formatCurrency, formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button, Card, CardContent, DataTable, RowActionsMenu, DropdownMenuItem,
  ConfirmDialog,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

export default function InventoryPage() {
  const scope = useTenantScope()
  const { can } = usePermissions()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('name')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<InventoryItem | null>(null)
  const [deleting, setDeleting] = useState<InventoryItem | null>(null)

  const { data, isLoading, isError, refetch } = useInventory({
    ...scope, page, limit: 10, search, sortBy, sortOrder,
    category: categoryFilter !== 'all' ? categoryFilter : undefined,
    status: statusFilter !== 'all' ? statusFilter : undefined,
  })
  const { create, update, remove } = useInventoryMutations()

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const lowStockCount = (data?.data ?? []).filter((i) => i.status === 'low_stock' || i.status === 'out_of_stock').length

  const columns: TableColumn<InventoryItem>[] = [
    {
      id: 'name', header: 'Item', sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-500/10">
            <Package className="h-4 w-4 text-orange-500" />
          </div>
          <div>
            <p className="font-medium">{row.name}</p>
            <p className="text-xs text-[var(--color-muted)]">{row.sku}</p>
          </div>
        </div>
      ),
    },
    { id: 'category', header: 'Category', cell: (row) => <span className="capitalize">{row.category}</span> },
    { id: 'quantity', header: 'Qty', accessorKey: 'quantity', sortable: true },
    { id: 'unit', header: 'Unit', accessorKey: 'unit' },
    { id: 'location', header: 'Location', accessorKey: 'location' },
    { id: 'unitCost', header: 'Unit Cost', cell: (row) => formatCurrency(row.unitCost) },
    { id: 'status', header: 'Status', cell: (row) => <StockStatusBadge status={row.status} /> },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory"
        description="Track stock, supplies, and assets."
        actions={can('inventory.create') && (
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <Plus className="h-4 w-4 mr-2" /> Add Item
          </Button>
        )}
      />

      {lowStockCount > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-400">
          {lowStockCount} item(s) need attention — low or out of stock.
        </div>
      )}

      <Card>
        <CardContent className="p-6">
          <DataTable
            data={data?.data ?? []}
            columns={columns}
            isLoading={isLoading}
            isError={isError}
            onRetry={refetch}
            searchPlaceholder="Search inventory..."
            searchValue={search}
            onSearch={setSearch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="inventory"
            toolbar={
              <div className="flex gap-2">
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="w-32 h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    <SelectItem value="stationery">Stationery</SelectItem>
                    <SelectItem value="lab">Lab</SelectItem>
                    <SelectItem value="sports">Sports</SelectItem>
                    <SelectItem value="furniture">Furniture</SelectItem>
                    <SelectItem value="electronics">Electronics</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-32 h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="in_stock">In Stock</SelectItem>
                    <SelectItem value="low_stock">Low Stock</SelectItem>
                    <SelectItem value="out_of_stock">Out of Stock</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            }
            emptyTitle="No inventory items"
            emptyDescription="Add items to track school supplies and assets."
            renderMobileCard={(row) => (
              <div className="space-y-2">
                <div className="flex justify-between">
                  <p className="font-semibold">{row.name}</p>
                  <StockStatusBadge status={row.status} />
                </div>
                <p className="text-sm text-[var(--color-muted)]">
                  {row.quantity} {row.unit} · {formatCurrency(row.unitCost)}/unit
                </p>
                {row.lastRestocked && (
                  <p className="text-xs text-[var(--color-muted)]">Last restocked: {formatDate(row.lastRestocked)}</p>
                )}
                {can('inventory.update') && (
                  <Button size="sm" variant="outline" className="w-full" onClick={() => { setEditing(row); setFormOpen(true) }}>
                    <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                  </Button>
                )}
              </div>
            )}
            rowActions={(row) => (
              <RowActionsMenu>
                {can('inventory.update') && (
                  <DropdownMenuItem onClick={() => { setEditing(row); setFormOpen(true) }}>
                    <Pencil className="mr-2 h-4 w-4" /> Edit
                  </DropdownMenuItem>
                )}
                {can('inventory.delete') && (
                  <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => setDeleting(row)}>
                    <Trash2 className="mr-2 h-4 w-4" /> Delete
                  </DropdownMenuItem>
                )}
              </RowActionsMenu>
            )}
          />
        </CardContent>
      </Card>

      <InventoryFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        item={editing}
        isLoading={create.isPending || update.isPending}
        onSubmit={(formData) => {
          const payload = {
            ...formData, ...scope,
            location: formData.location || undefined,
            supplier: formData.supplier || undefined,
          }
          if (editing) {
            update.mutate({ id: editing.id, data: payload }, { onSuccess: () => setFormOpen(false) })
          } else {
            create.mutate(payload, { onSuccess: () => setFormOpen(false) })
          }
        }}
      />

      <ConfirmDialog open={!!deleting} onOpenChange={() => setDeleting(null)}
        title="Delete item?" description={`Remove "${deleting?.name}" from inventory?`}
        confirmLabel="Delete" variant="destructive" isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
