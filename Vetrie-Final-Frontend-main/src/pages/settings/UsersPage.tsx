import { useState, useCallback } from 'react'
import { UserPlus, Pencil, Trash2, Mail, Phone } from 'lucide-react'
import type { ManagedUser } from '@/features/access-control/types'
import type { TableColumn } from '@/types/common'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useUsers, useUserMutations, useAllRoles } from '@/features/access-control/hooks/useAccessControl'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { UserFormDialog } from '@/features/access-control/components/UserFormDialog'
import { RoleBadge } from '@/features/access-control/components/RoleBadge'
import { ActiveBadge } from '@/features/super-admin/components/StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import type { UserRole } from '@/types/auth'
import {
  Button,
  Card,
  CardContent,
  DataTable,
  RowActionsMenu,
  DropdownMenuItem,
  ConfirmDialog,
  Avatar,
  AvatarFallback,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui'

export default function UsersPage() {
  const { user: currentUser } = useAuth()
  const tenantId = currentUser?.tenantId ?? 'tenant-001'
  const actor = currentUser
    ? { id: currentUser.id, name: `${currentUser.firstName} ${currentUser.lastName}` }
    : undefined

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ManagedUser | null>(null)
  const [deleting, setDeleting] = useState<ManagedUser | null>(null)

  const { data, isLoading, isError, refetch } = useUsers({
    page,
    limit: 10,
    search,
    sortBy,
    sortOrder,
    tenantId,
    status: statusFilter !== 'all' ? statusFilter : undefined,
  })
  const { data: roles = [] } = useAllRoles(tenantId)
  const { create, update, remove } = useUserMutations(actor)

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const columns: TableColumn<ManagedUser>[] = [
    {
      id: 'name',
      header: 'User',
      sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <Avatar className="h-8 w-8">
            <AvatarFallback>{row.firstName[0]}{row.lastName[0]}</AvatarFallback>
          </Avatar>
          <div>
            <p className="font-medium">{row.firstName} {row.lastName}</p>
            <p className="text-xs text-[var(--color-muted)]">{row.email}</p>
          </div>
        </div>
      ),
    },
    {
      id: 'roleName',
      header: 'Role',
      sortable: true,
      cell: (row) => <RoleBadge role={row.role as UserRole} label={row.roleName} />,
    },
    {
      id: 'schoolName',
      header: 'School',
      accessorKey: 'schoolName',
    },
    {
      id: 'isActive',
      header: 'Status',
      sortable: true,
      cell: (row) => <ActiveBadge active={row.isActive} />,
    },
    {
      id: 'lastLogin',
      header: 'Last Login',
      sortable: true,
      cell: (row) => row.lastLogin ? formatDate(row.lastLogin) : 'Never',
    },
    {
      id: 'createdAt',
      header: 'Created',
      sortable: true,
      cell: (row) => formatDate(row.createdAt),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Management"
        description="Manage school users, assign roles, and control access."
        actions={
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <UserPlus className="h-4 w-4 mr-2" />
            Add User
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
            searchPlaceholder="Search users..."
            searchValue={search}
            onSearch={setSearch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="users"
            toolbar={
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-36 h-9">
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            }
            emptyTitle="No users found"
            emptyDescription="Add users and assign roles to your school."
            renderMobileCard={(row) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <Avatar>
                      <AvatarFallback>{row.firstName[0]}{row.lastName[0]}</AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="font-semibold">{row.firstName} {row.lastName}</p>
                      <p className="text-xs text-[var(--color-muted)] flex items-center gap-1">
                        <Mail className="h-3 w-3" /> {row.email}
                      </p>
                    </div>
                  </div>
                  <ActiveBadge active={row.isActive} />
                </div>
                <div className="flex items-center justify-between">
                  <RoleBadge role={row.role as UserRole} label={row.roleName} />
                  {row.phone && (
                    <span className="text-xs text-[var(--color-muted)] flex items-center gap-1">
                      <Phone className="h-3 w-3" /> {row.phone}
                    </span>
                  )}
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
                <DropdownMenuItem
                  className="text-[var(--color-danger)]"
                  onClick={() => setDeleting(row)}
                  disabled={row.id === currentUser?.id}
                >
                  <Trash2 className="mr-2 h-4 w-4" /> Delete
                </DropdownMenuItem>
              </RowActionsMenu>
            )}
          />
        </CardContent>
      </Card>

      <UserFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        user={editing}
        roles={roles}
        tenantId={tenantId}
        schoolId={currentUser?.schoolId}
        schoolName={currentUser?.schoolName}
        isLoading={create.isPending || update.isPending}
        onSubmit={(formData) => {
          if (editing) {
            update.mutate({ id: editing.id, data: formData }, { onSuccess: () => setFormOpen(false) })
          } else {
            create.mutate(
              {
                ...formData,
                tenantId,
                schoolId: currentUser?.schoolId,
                schoolName: currentUser?.schoolName,
              },
              { onSuccess: () => setFormOpen(false) },
            )
          }
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title="Delete user?"
        description={`Remove "${deleting?.firstName} ${deleting?.lastName}" from the system?`}
        confirmLabel="Delete"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
