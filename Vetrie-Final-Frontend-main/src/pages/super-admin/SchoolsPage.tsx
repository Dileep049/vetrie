import { useState, useCallback } from 'react'
import { KeyRound, School, Plus, Pencil, Power, Trash2, WandSparkles, Settings2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { School as SchoolType } from '@/features/super-admin/types'
import type { TableColumn } from '@/types/common'
import { useSchools, useSchoolMutations, useAllTenants } from '@/features/super-admin/hooks/useSuperAdmin'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { SchoolFormDialog } from '@/features/super-admin/components/SchoolFormDialog'
import { ResetAdminPasswordDialog } from '@/features/super-admin/components/ResetAdminPasswordDialog'
import { SchoolStatusBadge } from '@/features/super-admin/components/StatusBadges'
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
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui'

export default function SchoolsPage() {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<SchoolType | null>(null)
  const [deleting, setDeleting] = useState<SchoolType | null>(null)
  const [resetting, setResetting] = useState<SchoolType | null>(null)

  const { data, isLoading, isError, refetch } = useSchools({
    page, limit: 10, search, sortBy, sortOrder,
    status: statusFilter !== 'all' ? statusFilter : undefined,
  })
  const { data: tenants = [] } = useAllTenants()
  const { create, update, remove, resetAdminPassword } = useSchoolMutations()
  const navigate = useNavigate()
  const scoped = (path: string, row: SchoolType) =>
    navigate(`${path}?schoolId=${encodeURIComponent(row.id)}&tenantId=${encodeURIComponent(row.tenantId)}`)

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const columns: TableColumn<SchoolType>[] = [
    { id: 'name', header: 'School', accessorKey: 'name', sortable: true,
      cell: (row) => (
        <div>
          <p className="font-medium">{row.name}</p>
          <p className="text-xs text-[var(--color-muted)]">{row.code}</p>
        </div>
      ),
    },
    { id: 'tenantName', header: 'Tenant', accessorKey: 'tenantName', sortable: true },
    { id: 'city', header: 'Location', sortable: true,
      cell: (row) => `${row.city}, ${row.state}`,
    },
    { id: 'studentCount', header: 'Students', accessorKey: 'studentCount', sortable: true,
      cell: (row) => formatNumber(row.studentCount),
    },
    { id: 'staffCount', header: 'Staff', accessorKey: 'staffCount', sortable: true,
      cell: (row) => formatNumber(row.staffCount),
    },
    { id: 'userCount', header: 'Users', accessorKey: 'userCount',
      cell: (row) => formatNumber(row.userCount ?? 0),
    },
    { id: 'status', header: 'Status', sortable: true,
      cell: (row) => <SchoolStatusBadge status={row.status} />,
    },
    { id: 'createdAt', header: 'Created', accessorKey: 'createdAt', sortable: true,
      cell: (row) => formatDate(row.createdAt),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Schools"
        description="Manage all schools across tenant organizations."
        actions={
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <Plus className="h-4 w-4 mr-2" />
            Add School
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
            searchPlaceholder="Search schools..."
            searchValue={search}
            onSearch={setSearch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="schools"
            toolbar={
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-36 h-9">
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="suspended">Suspended</SelectItem>
                </SelectContent>
              </Select>
            }
            emptyTitle="No schools found"
            emptyDescription="Add a school to a tenant organization."
            renderMobileCard={(row) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary)]/10">
                      <School className="h-5 w-5 text-[var(--color-primary)]" />
                    </div>
                    <div>
                      <p className="font-semibold">{row.name}</p>
                      <p className="text-xs text-[var(--color-muted)]">{row.tenantName}</p>
                    </div>
                  </div>
                  <SchoolStatusBadge status={row.status} />
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div><span className="text-[var(--color-muted)]">Students:</span> {formatNumber(row.studentCount)}</div>
                  <div><span className="text-[var(--color-muted)]">Staff:</span> {formatNumber(row.staffCount)}</div>
                  <div><span className="text-[var(--color-muted)]">Users:</span> {formatNumber(row.userCount ?? 0)}</div>
                  <div><span className="text-[var(--color-muted)]">City:</span> {row.city}</div>
                </div>
                <div className="flex gap-2 pt-1">
                  <Button size="sm" variant="outline" className="flex-1" onClick={() => { setEditing(row); setFormOpen(true) }}>
                    <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => scoped('/setup', row)}>
                    <WandSparkles className="h-3.5 w-3.5" />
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
                <DropdownMenuItem onClick={() => scoped('/setup', row)}>
                  <WandSparkles className="mr-2 h-4 w-4" /> School setup
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => scoped('/settings/academic', row)}>
                  <Settings2 className="mr-2 h-4 w-4" /> Academic settings
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setResetting(row)}>
                  <KeyRound className="mr-2 h-4 w-4" /> Reset Admin Password
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    update.mutate({
                      id: row.id,
                      data: { status: row.status === 'active' ? 'inactive' : 'active' },
                    })
                  }
                >
                  <Power className="mr-2 h-4 w-4" /> {row.status === 'active' ? 'Deactivate School' : 'Activate School'}
                </DropdownMenuItem>
                <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => setDeleting(row)}>
                  <Trash2 className="mr-2 h-4 w-4" /> Delete
                </DropdownMenuItem>
              </RowActionsMenu>
            )}
          />
        </CardContent>
      </Card>

      <SchoolFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        school={editing}
        tenants={tenants}
        isLoading={create.isPending || update.isPending}
        onSubmit={(formData) => {
          const payload = {
            ...formData,
            slug: slugify(formData.name),
            studentCount: editing?.studentCount ?? 0,
            staffCount: editing?.staffCount ?? 0,
          }
          if (editing) {
            update.mutate({ id: editing.id, data: payload }, { onSuccess: () => setFormOpen(false) })
          } else {
            create.mutate(payload, { onSuccess: () => setFormOpen(false) })
          }
        }}
      />

      <ResetAdminPasswordDialog
        open={Boolean(resetting)}
        onOpenChange={(v) => {
          if (!v) setResetting(null)
        }}
        schoolName={resetting?.name}
        adminEmail={resetting?.email}
        isLoading={resetAdminPassword.isPending}
        onConfirm={(payload) => {
          if (!resetting) return
          resetAdminPassword.mutate(
            { schoolId: resetting.id, payload },
            { onSuccess: () => setResetting(null) },
          )
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title="Delete school?"
        description={`This will permanently delete "${deleting?.name}".`}
        confirmLabel="Delete"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
