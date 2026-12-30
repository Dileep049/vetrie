import { useState, useCallback } from 'react'
import { Building2, CheckCircle2, KeyRound, Pencil, Plus, Power, Trash2 } from 'lucide-react'
import type { Tenant, TenantProvisionResult } from '@/features/super-admin/types'
import type { TableColumn } from '@/types/common'
import { useTenants, useTenantMutations } from '@/features/super-admin/hooks/useSuperAdmin'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { TenantFormDialog } from '@/features/super-admin/components/TenantFormDialog'
import { ResetAdminPasswordDialog } from '@/features/super-admin/components/ResetAdminPasswordDialog'
import { ActiveBadge } from '@/features/super-admin/components/StatusBadges'
import { formatDate, formatNumber } from '@/features/super-admin/utils/formatters'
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
  const [resetting, setResetting] = useState<Tenant | null>(null)
  const [lastProvisioned, setLastProvisioned] = useState<TenantProvisionResult | null>(null)

  const { data, isLoading, isError, refetch } = useTenants({ page, limit: 10, search, sortBy, sortOrder })
  const { provision, resetAdminPassword, update, remove } = useTenantMutations()

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const columns: TableColumn<Tenant>[] = [
    {
      id: 'name',
      header: 'Organization & School',
      accessorKey: 'name',
      sortable: true,
      cell: (row) => (
        <div>
          <p className="font-medium text-[#082B4C]">{row.name}</p>
          {row.primarySchoolName && (
            <p className="text-xs text-[var(--color-muted)]">{row.primarySchoolName}</p>
          )}
        </div>
      ),
    },
    {
      id: 'primarySchoolCode',
      header: 'School Code',
      accessorKey: 'primarySchoolCode',
      sortable: true,
      cell: (row) =>
        row.primarySchoolCode ? (
          <span className="inline-flex rounded-lg border border-[#BCE0EC] bg-[#EDF6FA] px-2.5 py-0.5 font-mono text-xs font-bold text-[#082B4C]">
            {row.primarySchoolCode}
          </span>
        ) : (
          <span className="text-xs text-[var(--color-muted)]">—</span>
        ),
    },
    {
      id: 'contactEmail',
      header: 'School Admin',
      accessorKey: 'contactEmail',
      sortable: true,
      cell: (row) => (
        <div>
          {row.adminName && <p className="text-xs font-semibold text-[#082B4C]">{row.adminName}</p>}
          <p className="text-sm">{row.contactEmail}</p>
          {row.contactPhone && <p className="text-xs text-[var(--color-muted)]">{row.contactPhone}</p>}
        </div>
      ),
    },
    {
      id: 'schoolCount',
      header: 'Schools',
      accessorKey: 'schoolCount',
      sortable: true,
      cell: (row) => formatNumber(row.schoolCount),
    },
    {
      id: 'userCount',
      header: 'Users',
      accessorKey: 'userCount',
      cell: (row) => formatNumber(row.userCount ?? 0),
    },
    {
      id: 'isActive',
      header: 'Status',
      sortable: true,
      cell: (row) => <ActiveBadge active={row.isActive} />,
    },
    {
      id: 'createdAt',
      header: 'Created',
      accessorKey: 'createdAt',
      sortable: true,
      cell: (row) => formatDate(row.createdAt),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tenants"
        description="Manage organizations, school accounts, and School Admin invitations."
        actions={
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <Plus className="h-4 w-4 mr-2" />
            Create Tenant
          </Button>
        }
      />

      {lastProvisioned && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex flex-wrap items-center justify-between gap-3 text-emerald-950">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 mt-0.5 shrink-0" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold">
                {lastProvisioned.school.name} ({lastProvisioned.schoolCode}) created successfully
              </p>
              <p className="text-xs">
                School Admin <span className="font-semibold">{lastProvisioned.adminUser.email}</span> can now
                sign in directly with the temporary password on the common login page.
              </p>
            </div>
          </div>
          <Button size="sm" variant="ghost" onClick={() => setLastProvisioned(null)}>
            Dismiss
          </Button>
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
            searchPlaceholder="Search organizations, schools, or school codes..."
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
            emptyDescription="Create your first tenant organization and school account to get started."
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
                  <div>
                    <span className="text-[var(--color-muted)]">Code:</span>{' '}
                    <span className="font-mono font-semibold">{row.primarySchoolCode || '—'}</span>
                  </div>
                  <div><span className="text-[var(--color-muted)]">Schools:</span> {row.schoolCount}</div>
                  <div><span className="text-[var(--color-muted)]">Users:</span> {formatNumber(row.userCount ?? 0)}</div>
                </div>
                <div className="flex gap-2 pt-1">
                  <Button size="sm" variant="outline" className="flex-1" onClick={() => { setEditing(row); setFormOpen(true) }}>
                    <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setResetting(row)}>
                    <KeyRound className="h-3.5 w-3.5 mr-1" /> Reset Password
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
                <DropdownMenuItem onClick={() => setResetting(row)}>
                  <KeyRound className="mr-2 h-4 w-4" /> Reset Admin Password
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => update.mutate({ id: row.id, data: { isActive: !row.isActive } })}
                >
                  <Power className="mr-2 h-4 w-4" /> {row.isActive ? 'Deactivate Account' : 'Activate Account'}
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
        isLoading={provision.isPending || update.isPending}
        onCreateAccount={(payload) => {
          provision.mutate(payload, {
            onSuccess: (res) => {
              setLastProvisioned(res)
              setFormOpen(false)
            },
          })
        }}
        onUpdateTenant={(payload) => {
          if (!editing) return
          update.mutate(
            { id: editing.id, data: payload },
            { onSuccess: () => setFormOpen(false) },
          )
        }}
      />

      <ResetAdminPasswordDialog
        open={Boolean(resetting)}
        onOpenChange={(v) => {
          if (!v) setResetting(null)
        }}
        schoolName={resetting?.primarySchoolName || resetting?.name}
        adminEmail={resetting?.contactEmail}
        isLoading={resetAdminPassword.isPending}
        onConfirm={(payload) => {
          if (!resetting) return
          resetAdminPassword.mutate(
            { tenantId: resetting.id, payload },
            { onSuccess: () => setResetting(null) },
          )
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
