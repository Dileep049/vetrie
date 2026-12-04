import { useState, useCallback } from 'react'
import { ShieldPlus, Pencil, Trash2, Shield } from 'lucide-react'
import type { Role } from '@/types/auth'
import type { TableColumn } from '@/types/common'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useRoles, useRoleMutations } from '@/features/access-control/hooks/useAccessControl'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { RoleFormDialog } from '@/features/access-control/components/RoleFormDialog'
import { RoleBadge, SystemBadge } from '@/features/access-control/components/RoleBadge'
import { PermissionMatrixSummary } from '@/features/access-control/components/PermissionMatrix'
import { countPermissions } from '@/features/access-control/utils/permissionUtils'
import {
  Button,
  Card,
  CardContent,
  DataTable,
  RowActionsMenu,
  DropdownMenuItem,
  ConfirmDialog,
} from '@/components/ui'
import type { UserRole } from '@/types/auth'

export default function RolesPage() {
  const { user: currentUser } = useAuth()
  const tenantId = currentUser?.tenantId ?? 'tenant-001'
  const actor = currentUser
    ? { id: currentUser.id, name: `${currentUser.firstName} ${currentUser.lastName}` }
    : undefined

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState('name')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Role | null>(null)
  const [deleting, setDeleting] = useState<Role | null>(null)

  const { data, isLoading, isError, refetch } = useRoles({ page, limit: 10, search, sortBy, sortOrder, tenantId })
  const { create, update, remove } = useRoleMutations(actor)

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const columns: TableColumn<Role>[] = [
    {
      id: 'name',
      header: 'Role',
      accessorKey: 'name',
      sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-2">
          <div>
            <div className="flex items-center gap-2">
              <p className="font-medium">{row.name}</p>
              <SystemBadge isSystem={row.isSystem} />
            </div>
            <p className="text-xs text-[var(--color-muted)]">{row.description}</p>
          </div>
        </div>
      ),
    },
    {
      id: 'slug',
      header: 'Type',
      sortable: true,
      cell: (row) => <RoleBadge role={row.slug as UserRole} />,
    },
    {
      id: 'permissions',
      header: 'Permissions',
      cell: (row) => (
        <div>
          <p className="text-sm font-medium">{countPermissions(row.permissions)} enabled</p>
          <PermissionMatrixSummary permissions={row.permissions} />
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles"
        description="Define roles and assign granular permissions dynamically."
        actions={
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <ShieldPlus className="h-4 w-4 mr-2" />
            Create Role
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
            searchPlaceholder="Search roles..."
            searchValue={search}
            onSearch={setSearch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="roles"
            emptyTitle="No roles configured"
            emptyDescription="Create custom roles with specific permissions."
            renderMobileCard={(row) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary)]/10">
                      <Shield className="h-5 w-5 text-[var(--color-primary)]" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-semibold">{row.name}</p>
                        <SystemBadge isSystem={row.isSystem} />
                      </div>
                      <RoleBadge role={row.slug as UserRole} />
                    </div>
                  </div>
                </div>
                <p className="text-sm text-[var(--color-muted)]">{row.description}</p>
                <PermissionMatrixSummary permissions={row.permissions} />
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="flex-1" onClick={() => { setEditing(row); setFormOpen(true) }}>
                    <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                  </Button>
                  {!row.isSystem && (
                    <Button size="sm" variant="outline" className="text-[var(--color-danger)]" onClick={() => setDeleting(row)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            )}
            rowActions={(row) => (
              <RowActionsMenu>
                <DropdownMenuItem onClick={() => { setEditing(row); setFormOpen(true) }}>
                  <Pencil className="mr-2 h-4 w-4" /> Edit
                </DropdownMenuItem>
                {!row.isSystem && (
                  <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => setDeleting(row)}>
                    <Trash2 className="mr-2 h-4 w-4" /> Delete
                  </DropdownMenuItem>
                )}
              </RowActionsMenu>
            )}
          />
        </CardContent>
      </Card>

      <RoleFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        role={editing}
        tenantId={tenantId}
        isLoading={create.isPending || update.isPending}
        onSubmit={(formData) => {
          const payload = { ...formData, isSystem: false, tenantId }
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
        title="Delete role?"
        description={`Remove the "${deleting?.name}" role? Users must be reassigned first.`}
        confirmLabel="Delete"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
