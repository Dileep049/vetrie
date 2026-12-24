import { useState, useCallback, useMemo } from 'react'
import { ArrowRight, UserPlus, Pencil, Trash2, Mail, Phone, FolderOpen, GraduationCap } from 'lucide-react'
import type { StaffLifecycleAction, StaffMember } from '@/features/school/types/staff'
import {
  getStaffLifecycleActionsForRole,
  getStaffLifecyclePhase,
  STAFF_LIFECYCLE_ACTION_LABELS,
} from '@/features/school/types/staff'
import type { TableColumn } from '@/types/common'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useStaff, useStaffFilterOptions, useStaffMutations } from '@/features/school/hooks/useSchool'
import { schoolService } from '@/features/school/services/schoolService'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { buildHrSearchFields, HR_EMPLOYMENT_STATUS_OPTIONS } from '@/constants/searchFieldConfigs'
import { StaffFormDialog } from '@/features/school/components/StaffFormDialog'
import { StaffLifecycleActionDialog } from '@/features/school/components/StaffLifecycleActionDialog'
import { StaffDocumentsDialog } from '@/features/school/components/StaffDocumentsDialog'
import { StaffAcademicAssignmentsDialog } from '@/features/school/components/StaffAcademicAssignmentsDialog'
import { StaffLifecycleBadge, StaffStatusBadge } from '@/features/school/components/StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  AdvancedSearch,
  Button, Card, CardContent, DataTable, exportToCsv, RowActionsMenu, DropdownMenuItem,
  ConfirmDialog, Avatar, AvatarFallback,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

export default function StaffPage() {
  const scope = useTenantScope()
  const { user } = useAuth()
  const { can } = usePermissions()
  const actorName = user ? `${user.firstName} ${user.lastName}`.trim() : 'User'
  const role = user?.role ?? ''

  const [page, setPage] = useState(1)
  const [searchBy, setSearchBy] = useState('all')
  const [searchInput, setSearchInput] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<StaffMember | null>(null)
  const [deleting, setDeleting] = useState<StaffMember | null>(null)
  const [lifecycleTarget, setLifecycleTarget] = useState<StaffMember | null>(null)
  const [lifecycleAction, setLifecycleAction] = useState<StaffLifecycleAction | null>(null)
  const [docsTarget, setDocsTarget] = useState<StaffMember | null>(null)
  const [assignmentsTarget, setAssignmentsTarget] = useState<StaffMember | null>(null)

  const { data: hrFilterOptions } = useStaffFilterOptions(scope)
  const queryParams = {
    ...scope,
    page,
    limit: 10,
    search: appliedSearch || undefined,
    searchBy: appliedSearch ? searchBy : undefined,
    sortBy,
    sortOrder,
    status: statusFilter !== 'all' ? statusFilter : undefined,
  }
  const { data, isLoading, isFetching, isError, refetch } = useStaff(queryParams)
  const { create, update, remove, lifecycle } = useStaffMutations()

  const searchFields = useMemo(() => buildHrSearchFields(hrFilterOptions), [hrFilterOptions])
  const activeFilterCount = (appliedSearch ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0)

  const handleSearchByChange = (nextBy: string) => {
    setSearchBy(nextBy)
    setSearchInput('')
    setAppliedSearch('')
    setPage(1)
  }

  const handleReset = () => {
    setSearchBy('all')
    setSearchInput('')
    setAppliedSearch('')
    setStatusFilter('all')
    setPage(1)
  }

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const lifecycleActionsFor = (row: StaffMember) => getStaffLifecycleActionsForRole(row, role)

  const columns: TableColumn<StaffMember>[] = [
    {
      id: 'name', header: 'Employee', sortable: true,
      exportValue: (row) => `${row.firstName} ${row.lastName ?? ''} (${row.employeeId})`.trim(),
      cell: (row) => (
        <div className="flex items-center gap-3">
          <Avatar className="h-8 w-8">
            <AvatarFallback>{row.firstName[0]}{row.lastName?.[0] ?? ''}</AvatarFallback>
          </Avatar>
          <div>
            <p className="font-medium">{`${row.firstName} ${row.lastName ?? ''}`.trim()}</p>
            <p className="text-xs text-[var(--color-muted)]">{row.employeeId}</p>
          </div>
        </div>
      ),
    },
    { id: 'department', header: 'Department', accessorKey: 'department', sortable: true },
    {
      id: 'designation',
      header: 'Designation & Academic Roles',
      exportValue: (row) => row.designation,
      cell: (row) => (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span>{row.designation}</span>
            {row.staffCategory === 'academic' && (
              <span className="inline-flex items-center rounded-full bg-[var(--color-primary)]/15 px-2 py-0.5 text-[11px] font-medium text-[var(--color-secondary)]">
                Teaching Staff
              </span>
            )}
            {row.systemRole && (
              <span className="inline-flex items-center rounded-full bg-slate-500/10 px-2 py-0.5 text-[11px] font-medium text-[var(--color-muted)]">
                {row.systemRole}
              </span>
            )}
          </div>
          {row.designationCategory && (
            <p className="text-[11px] text-[var(--color-muted)]">{row.designationCategory}</p>
          )}
          {row.academicRoles && row.academicRoles.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {row.academicRoles.map((r) => (
                <span
                  key={r}
                  className="inline-flex items-center rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-1.5 py-0.5 text-[11px] text-[var(--color-muted)]"
                >
                  {r}
                </span>
              ))}
            </div>
          )}
        </div>
      ),
    },
    { id: 'email', header: 'Contact', exportValue: (row) => `${row.email} / ${row.phone}`, cell: (row) => (
      <div className="text-sm">
        <p>{row.email}</p>
        <p className="text-xs text-[var(--color-muted)]">{row.phone}</p>
      </div>
    )},
    { id: 'status', header: 'Status', exportValue: (row) => row.status, cell: (row) => <StaffStatusBadge status={row.status} /> },
    {
      id: 'lifecycle',
      header: 'Lifecycle',
      exportValue: (row) => getStaffLifecyclePhase(row),
      cell: (row) => <StaffLifecycleBadge phase={getStaffLifecyclePhase(row)} />,
    },
    {
      id: 'appraisal',
      header: 'Latest rating',
      exportValue: (row) => (row.appraisalRating ? `${row.appraisalRating}${row.appraisalBand ? ` · ${row.appraisalBand}` : ''}` : '—'),
      cell: (row) => (
        <span className="text-sm">
          {row.appraisalRating
            ? `${row.appraisalRating}${row.appraisalBand ? ` · ${row.appraisalBand}` : ''}`
            : '—'}
        </span>
      ),
    },
    { id: 'joiningDate', header: 'Joined', sortable: true, exportValue: (row) => formatDate(row.joiningDate), cell: (row) => formatDate(row.joiningDate) },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff"
        description="Manage employees, induction, appraisal, lifecycle, and the 10-stage exit process."
        actions={can('staff.create') && (
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <UserPlus className="h-4 w-4 mr-2" /> Add Staff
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
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="staff"
            onExport={async () => {
              const res = await schoolService.getStaff({ ...queryParams, page: 1, limit: 5000, export: true })
              exportToCsv(res.data, columns, 'staff')
            }}
            activeFilterCount={activeFilterCount}
            advancedSearch={
              <AdvancedSearch
                fields={searchFields}
                searchBy={searchBy}
                searchValue={searchInput}
                onSearchByChange={handleSearchByChange}
                onSearchValueChange={(val) => {
                  setSearchInput(val)
                  const activeType = searchFields.find((f) => f.value === searchBy)?.inputType
                  if (activeType === 'select' || activeType === 'date' || val === '') {
                    setAppliedSearch(val)
                    setPage(1)
                  }
                }}
                onSearch={() => {
                  setAppliedSearch(searchInput.trim())
                  setPage(1)
                }}
                onReset={handleReset}
                isFetching={isFetching}
              />
            }
            toolbar={
              <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1) }}>
                <SelectTrigger className="w-[140px] h-10 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  {HR_EMPLOYMENT_STATUS_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
            emptyTitle={activeFilterCount > 0 ? 'No matching records found' : 'No staff members'}
            emptyDescription={activeFilterCount > 0 ? 'Try changing your search field or resetting filters.' : 'Add employees to your school directory.'}
            renderMobileCard={(row) => {
              const actions = lifecycleActionsFor(row)
              return (
                <div className="space-y-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <Avatar><AvatarFallback>{row.firstName[0]}{row.lastName?.[0] ?? ''}</AvatarFallback></Avatar>
                      <div>
                        <p className="font-semibold">{`${row.firstName} ${row.lastName ?? ''}`.trim()}</p>
                        <p className="text-xs text-[var(--color-muted)]">{row.designation}</p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <StaffStatusBadge status={row.status} />
                      <StaffLifecycleBadge phase={getStaffLifecyclePhase(row)} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <span className="text-[var(--color-muted)] flex items-center gap-1"><Mail className="h-3 w-3" />{row.email}</span>
                    <span className="text-[var(--color-muted)] flex items-center gap-1"><Phone className="h-3 w-3" />{row.phone}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {can('staff.update') && (
                      <Button size="sm" variant="outline" className="flex-1" onClick={() => { setEditing(row); setFormOpen(true) }}>
                        <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                      </Button>
                    )}
                    {can('staff.update') && (
                      <Button size="sm" variant="outline" className="flex-1" onClick={() => setDocsTarget(row)}>
                        <FolderOpen className="h-3.5 w-3.5 mr-1" /> Docs
                      </Button>
                    )}
                    {can('staff.update') && (
                      <Button size="sm" variant="outline" className="flex-1" onClick={() => setAssignmentsTarget(row)}>
                        <GraduationCap className="h-3.5 w-3.5 mr-1" /> Assignments
                      </Button>
                    )}
                    {actions[0] && (
                      <Button
                        size="sm"
                        className="flex-1"
                        onClick={() => { setLifecycleTarget(row); setLifecycleAction(actions[0]) }}
                      >
                        <ArrowRight className="h-3.5 w-3.5 mr-1" /> {STAFF_LIFECYCLE_ACTION_LABELS[actions[0]]}
                      </Button>
                    )}
                  </div>
                </div>
              )
            }}
            rowActions={(row) => {
              const actions = lifecycleActionsFor(row)
              return (
                <RowActionsMenu>
                  {actions.map((a) => (
                    <DropdownMenuItem key={a} onClick={() => { setLifecycleTarget(row); setLifecycleAction(a) }}>
                      <ArrowRight className="mr-2 h-4 w-4" /> {STAFF_LIFECYCLE_ACTION_LABELS[a]}
                    </DropdownMenuItem>
                  ))}
                  {can('staff.update') && (
                    <DropdownMenuItem onClick={() => { setEditing(row); setFormOpen(true) }}>
                      <Pencil className="mr-2 h-4 w-4" /> Edit
                    </DropdownMenuItem>
                  )}
                  {can('staff.update') && (
                    <DropdownMenuItem onClick={() => setDocsTarget(row)}>
                      <FolderOpen className="mr-2 h-4 w-4" /> HR documents
                    </DropdownMenuItem>
                  )}
                  {can('staff.update') && (
                    <DropdownMenuItem onClick={() => setAssignmentsTarget(row)}>
                      <GraduationCap className="mr-2 h-4 w-4" /> Academic Assignments
                    </DropdownMenuItem>
                  )}
                  {can('staff.delete') && (
                    <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => setDeleting(row)}>
                      <Trash2 className="mr-2 h-4 w-4" /> Delete
                    </DropdownMenuItem>
                  )}
                </RowActionsMenu>
              )
            }}
          />
        </CardContent>
      </Card>

      <StaffFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        staff={editing}
        onOpenAcademicAssignments={(member) => setAssignmentsTarget(member)}
        isLoading={create.isPending || update.isPending}
        onSubmit={(formData) => {
          const payload = {
            ...formData,
            ...scope,
            qualification: formData.qualification || undefined,
            joiningDate: new Date(formData.joiningDate).toISOString(),
          }
          if (editing) {
            update.mutate({ id: editing.id, data: payload }, { onSuccess: () => setFormOpen(false) })
          } else {
            create.mutate(
              { ...payload, lifecyclePhase: 'lifecycle' } as Omit<StaffMember, 'id' | 'createdAt' | 'updatedAt'>,
              { onSuccess: () => setFormOpen(false) },
            )
          }
        }}
      />

      <StaffLifecycleActionDialog
        open={!!lifecycleTarget && !!lifecycleAction}
        action={lifecycleAction}
        staff={lifecycleTarget}
        actorName={actorName}
        isLoading={lifecycle.isPending}
        onClose={() => { setLifecycleTarget(null); setLifecycleAction(null) }}
        onConfirm={(data) => {
          if (!lifecycleTarget || !lifecycleAction) return
          lifecycle.mutate(
            { id: lifecycleTarget.id, action: lifecycleAction, data },
            { onSuccess: () => { setLifecycleTarget(null); setLifecycleAction(null) } },
          )
        }}
      />

      <StaffDocumentsDialog
        open={!!docsTarget}
        staff={docsTarget}
        onClose={() => setDocsTarget(null)}
        onSaved={() => { setDocsTarget(null); refetch() }}
      />

      <StaffAcademicAssignmentsDialog
        open={!!assignmentsTarget}
        staff={assignmentsTarget}
        onClose={() => setAssignmentsTarget(null)}
        onSaved={() => { setAssignmentsTarget(null); refetch() }}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title="Remove staff member?"
        description={`Remove "${`${deleting?.firstName ?? ''} ${deleting?.lastName ?? ''}`.trim()}"?`}
        confirmLabel="Remove"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
