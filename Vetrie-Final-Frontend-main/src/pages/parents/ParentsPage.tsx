import { useState, useCallback } from 'react'
import { Heart, UserPlus, Pencil, Trash2, Mail, Phone } from 'lucide-react'
import type { Parent } from '@/features/school/types/parent'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useParents, useParentMutations } from '@/features/school/hooks/useSchool'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { ParentFormDialog } from '@/features/school/components/ParentFormDialog'
import { ParentStatusBadge } from '@/features/school/components/StatusBadges'
import {
  Button, Card, CardContent, DataTable, RowActionsMenu, DropdownMenuItem,
  ConfirmDialog, Avatar, AvatarFallback,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

export default function ParentsPage() {
  const scope = useTenantScope()
  const { can } = usePermissions()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Parent | null>(null)
  const [deleting, setDeleting] = useState<Parent | null>(null)

  const { data, isLoading, isError, refetch } = useParents({
    ...scope, page, limit: 10, search, sortBy, sortOrder,
    status: statusFilter !== 'all' ? statusFilter : undefined,
  })
  const { create, update, remove } = useParentMutations()

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const columns: TableColumn<Parent>[] = [
    {
      id: 'name', header: 'Parent / Guardian', sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <Avatar className="h-8 w-8">
            <AvatarFallback>{row.firstName[0]}{row.lastName[0]}</AvatarFallback>
          </Avatar>
          <div>
            <p className="font-medium">{row.firstName} {row.lastName}</p>
            <p className="text-xs text-[var(--color-muted)] capitalize">{row.relation}</p>
          </div>
        </div>
      ),
    },
    { id: 'email', header: 'Email', accessorKey: 'email', sortable: true },
    { id: 'phone', header: 'Phone', accessorKey: 'phone' },
    {
      id: 'children', header: 'Children',
      cell: (row) => row.childrenNames?.length
        ? row.childrenNames.join(', ')
        : <span className="text-[var(--color-muted)]">—</span>,
    },
    { id: 'status', header: 'Status', cell: (row) => <ParentStatusBadge status={row.status} /> },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Parents"
        description="Manage parent and guardian records linked to students."
        actions={can('parent.create') && (
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <UserPlus className="h-4 w-4 mr-2" /> Add Parent
          </Button>
        )}
      />

      <Card>
        <CardContent className="p-6">
          <DataTable
            data={data?.data ?? []}
            columns={columns}
            isLoading={isLoading}
            isError={isError}
            onRetry={refetch}
            searchPlaceholder="Search parents..."
            searchValue={search}
            onSearch={setSearch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="parents"
            toolbar={
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            }
            emptyTitle="No parents found"
            emptyDescription="Add parent records or enroll from admissions."
            renderMobileCard={(row) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-500/10">
                      <Heart className="h-5 w-5 text-pink-500" />
                    </div>
                    <div>
                      <p className="font-semibold">{row.firstName} {row.lastName}</p>
                      <p className="text-xs text-[var(--color-muted)] capitalize">{row.relation}</p>
                    </div>
                  </div>
                  <ParentStatusBadge status={row.status} />
                </div>
                <div className="grid grid-cols-1 gap-1 text-sm text-[var(--color-muted)]">
                  <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{row.email}</span>
                  <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{row.phone}</span>
                </div>
                {row.childrenNames?.length ? (
                  <p className="text-sm">Children: {row.childrenNames.join(', ')}</p>
                ) : null}
                {can('parent.update') && (
                  <Button size="sm" variant="outline" className="w-full" onClick={() => { setEditing(row); setFormOpen(true) }}>
                    <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                  </Button>
                )}
              </div>
            )}
            rowActions={(row) => (
              <RowActionsMenu>
                {can('parent.update') && (
                  <DropdownMenuItem onClick={() => { setEditing(row); setFormOpen(true) }}>
                    <Pencil className="mr-2 h-4 w-4" /> Edit
                  </DropdownMenuItem>
                )}
                {can('parent.delete') && (
                  <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => setDeleting(row)}>
                    <Trash2 className="mr-2 h-4 w-4" /> Delete
                  </DropdownMenuItem>
                )}
              </RowActionsMenu>
            )}
          />
        </CardContent>
      </Card>

      <ParentFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        parent={editing}
        isLoading={create.isPending || update.isPending}
        onSubmit={(formData) => {
          const payload = {
            ...formData,
            ...scope,
            occupation: formData.occupation || undefined,
            childrenIds: editing?.childrenIds ?? [],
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
        title="Remove parent?"
        description={`Remove "${deleting?.firstName} ${deleting?.lastName}"?`}
        confirmLabel="Remove"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
