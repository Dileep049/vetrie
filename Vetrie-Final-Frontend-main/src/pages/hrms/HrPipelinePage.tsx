import { useMemo, useState } from 'react'
import { ArrowRight, Briefcase, Eye, Pencil, Trash2, UserPlus } from 'lucide-react'
import type { TableColumn } from '@/types/common'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import {
  useHrRequisitionFilterOptions,
  useHrRequisitionMutations,
  useHrRequisitions,
} from '@/features/hrms/hooks/useHrRequisitions'
import { hrRequisitionService } from '@/features/hrms/services/hrRequisitionService'
import { buildHrSearchFields } from '@/constants/searchFieldConfigs'
import { HrRequisitionFormDialog } from '@/features/hrms/components/HrRequisitionFormDialog'
import { HrStageActionDialog } from '@/features/hrms/components/HrStageActionDialog'
import { HrStatusBadge } from '@/features/hrms/components/HrStatusBadge'
import {
  canRaiseHrRequisition,
  getHrStageActionsForRole,
  HR_ACTION_LABELS,
  HR_PIPELINE,
  HR_PROCESS_ROLES,
  HR_STATUS_LABELS,
  type HrRequisition,
  type HrRequisitionStatus,
  type HrStageAction,
} from '@/features/hrms/types/requisition'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  AdvancedSearch,
  Button, Card, CardContent, ConfirmDialog, DataTable, DropdownMenuItem, exportToCsv, RowActionsMenu,
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui'

const ACTIVE = new Set<HrRequisitionStatus>([
  'hod_raised', 'principal_review', 'hr_initiated', 'job_posted', 'screening',
  'interview', 'final_selection', 'offer_released', 'offer_accepted', 'onboarding',
  'on_hold',
])

const STATUS_OPTIONS = [
  { value: 'active', label: 'In progress' },
  { value: 'all', label: 'All records' },
  ...HR_PIPELINE.map((s) => ({ value: s, label: HR_STATUS_LABELS[s] })),
  { value: 'rejected', label: 'Rejected' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'withdrawn', label: 'Withdrawn' },
]

export default function HrPipelinePage() {
  const scope = useTenantScope()
  const { user } = useAuth()
  const actorName = user ? `${user.firstName} ${user.lastName}`.trim() : 'User'

  const [page, setPage] = useState(1)
  const [searchBy, setSearchBy] = useState('all')
  const [searchInput, setSearchInput] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('active')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<HrRequisition | null>(null)
  const [deleting, setDeleting] = useState<HrRequisition | null>(null)
  const [viewing, setViewing] = useState<HrRequisition | null>(null)
  const [stageTarget, setStageTarget] = useState<HrRequisition | null>(null)
  const [stageAction, setStageAction] = useState<HrStageAction | null>(null)

  const apiStatus = statusFilter === 'all' ? undefined : statusFilter
  const queryParams = {
    ...scope,
    page,
    limit: 50,
    search: appliedSearch || undefined,
    searchBy: appliedSearch ? searchBy : undefined,
    sortBy: 'updatedAt',
    sortOrder: 'desc' as const,
    status: apiStatus,
  }
  const { data: hrFilterOptions } = useHrRequisitionFilterOptions(scope)
  const { data, isLoading, isFetching, isError, refetch } = useHrRequisitions(queryParams)
  const { create, update, remove, stage } = useHrRequisitionMutations()

  const searchFields = useMemo(
    () =>
      buildHrSearchFields(hrFilterOptions, {
        idValue: 'requisitionNumber',
        idLabel: 'Requisition / Emp. ID',
        idPlaceholder: 'Enter Requisition or Employee ID',
        employeeTypeOptions: [
          { value: 'teaching', label: 'Teaching' },
          { value: 'non_teaching', label: 'Non-Teaching' },
          { value: 'admin', label: 'Administration' },
        ],
        statusOptions: STATUS_OPTIONS.filter((o) => o.value !== 'active' && o.value !== 'all'),
      }),
    [hrFilterOptions],
  )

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
    setStatusFilter('active')
    setPage(1)
  }

  const rows = useMemo(() => {
    const list = data?.data ?? []
    if (statusFilter === 'active') return list.filter((r) => ACTIVE.has(r.status))
    return list
  }, [data?.data, statusFilter])

  const activeFilterCount = (appliedSearch ? 1 : 0) + (statusFilter !== 'active' ? 1 : 0)

  const role = user?.role ?? ''
  const canRaise = canRaiseHrRequisition(role)
  const canProcessHr = (HR_PROCESS_ROLES as readonly string[]).includes(role)
  const stageActionsFor = (row: HrRequisition) => getHrStageActionsForRole(row.status, role, row)

  const columns: TableColumn<HrRequisition>[] = [
    {
      id: 'req', header: 'Requisition',
      exportValue: (row) => `${row.designation} (${row.requisitionNumber} · ${row.department})`,
      cell: (row) => (
        <button type="button" className="text-left" onClick={() => setViewing(row)}>
          <p className="font-medium">{row.designation}</p>
          <p className="text-xs text-[var(--color-muted)]">{row.requisitionNumber} · {row.department}</p>
        </button>
      ),
    },
    { id: 'raised', header: 'Raised by', exportValue: (row) => row.raisedByName, cell: (row) => <span className="text-sm">{row.raisedByName}</span> },
    { id: 'candidate', header: 'Candidate', exportValue: (row) => row.selectedCandidateName || '—', cell: (row) => <span className="text-sm">{row.selectedCandidateName || '—'}</span> },
    { id: 'status', header: 'Stage', exportValue: (row) => row.status, cell: (row) => <HrStatusBadge status={row.status} /> },
    { id: 'updated', header: 'Updated', exportValue: (row) => formatDate(row.updatedAt), cell: (row) => <span className="text-sm text-[var(--color-muted)]">{formatDate(row.updatedAt)}</span> },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="HR Process Flow"
        description="Raise requisition → Principal approves or declines → HR completes hiring through onboarding. Induction, appraisal, lifecycle, and exit are managed in Staff."
        actions={canRaise && (
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <UserPlus className="h-4 w-4 mr-2" /> Raise requisition
          </Button>
        )}
      />

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-2 text-xs text-[var(--color-muted)]">
            {HR_PIPELINE.map((s, i) => (
              <span key={s} className="rounded-full border border-[var(--color-border)] px-2 py-1">
                {i + 1}. {HR_STATUS_LABELS[s].replace(/^\d+\.\s/, '')}
              </span>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <DataTable
            data={rows}
            columns={columns}
            isLoading={isLoading}
            isError={isError}
            onRetry={refetch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            exportFilename="hr-pipeline"
            onExport={async () => {
              const res = await hrRequisitionService.list({ ...queryParams, page: 1, limit: 5000, export: true })
              const exported = statusFilter === 'active' ? res.data.filter((r) => ACTIVE.has(r.status)) : res.data
              exportToCsv(exported, columns, 'hr-pipeline')
            }}
            activeFilterCount={activeFilterCount}
            emptyTitle={activeFilterCount > 0 ? 'No matching records found' : 'No requisitions found'}
            emptyDescription={activeFilterCount > 0 ? 'Try changing your search field or resetting filters.' : 'Raise a staff requisition to start hiring.'}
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
            toolbar={(
              <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1) }}>
                <SelectTrigger className="w-[180px] h-10 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            renderMobileCard={(row) => {
              const action = stageActionsFor(row)[0]
              return (
                <div className="space-y-3">
                  <button type="button" className="flex w-full items-start justify-between text-left" onClick={() => setViewing(row)}>
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary)]/10">
                        <Briefcase className="h-5 w-5 text-[var(--color-primary)]" />
                      </div>
                      <div>
                        <p className="font-semibold">{row.designation}</p>
                        <p className="text-xs text-[var(--color-muted)]">{row.requisitionNumber} · {row.department}</p>
                      </div>
                    </div>
                    <HrStatusBadge status={row.status} />
                  </button>
                  {action && (
                    <Button size="sm" onClick={() => { setStageTarget(row); setStageAction(action) }}>
                      <ArrowRight className="h-3.5 w-3.5 mr-1" /> {HR_ACTION_LABELS[action]}
                    </Button>
                  )}
                </div>
              )
            }}
            rowActions={(row) => {
              const actions = stageActionsFor(row)
              const canEdit = canRaise && row.status === 'hod_raised'
              const canDelete = canProcessHr || (canRaise && row.status === 'hod_raised')
              return (
                <RowActionsMenu>
                  <DropdownMenuItem onClick={() => setViewing(row)}><Eye className="mr-2 h-4 w-4" /> Open</DropdownMenuItem>
                  {actions.map((a) => (
                    <DropdownMenuItem key={a} onClick={() => { setStageTarget(row); setStageAction(a) }}>
                      <ArrowRight className="mr-2 h-4 w-4" /> {HR_ACTION_LABELS[a]}
                    </DropdownMenuItem>
                  ))}
                  {canEdit && (
                    <DropdownMenuItem onClick={() => { setEditing(row); setFormOpen(true) }}>
                      <Pencil className="mr-2 h-4 w-4" /> Edit
                    </DropdownMenuItem>
                  )}
                  {canDelete && (
                    <DropdownMenuItem className="text-red-600" onClick={() => setDeleting(row)}>
                      <Trash2 className="mr-2 h-4 w-4" /> Delete
                    </DropdownMenuItem>
                  )}
                </RowActionsMenu>
              )
            }}
          />
        </CardContent>
      </Card>

      {viewing && (
        <Card>
          <CardContent className="p-6 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">{viewing.designation}</h2>
                <p className="text-sm text-[var(--color-muted)]">{viewing.requisitionNumber} · Raised by {viewing.raisedByName} on {formatDate(viewing.raisedAt)}</p>
              </div>
              <HrStatusBadge status={viewing.status} />
            </div>
            <div className="grid gap-3 sm:grid-cols-3 text-sm">
              <p><span className="text-[var(--color-muted)]">Department:</span> {viewing.department}</p>
              <p><span className="text-[var(--color-muted)]">Positions:</span> {viewing.positions}</p>
              <p><span className="text-[var(--color-muted)]">Type:</span> {viewing.employmentType}</p>
              <p><span className="text-[var(--color-muted)]">Recruiter:</span> {viewing.recruiterName || '—'}</p>
              <p><span className="text-[var(--color-muted)]">Candidate:</span> {viewing.selectedCandidateName || '—'}</p>
              <p><span className="text-[var(--color-muted)]">Employee ID:</span> {viewing.employeeId || '—'}</p>
            </div>
            <p className="text-sm"><span className="text-[var(--color-muted)]">Justification:</span> {viewing.justification}</p>
            {viewing.candidates?.length > 0 && (
              <div>
                <p className="text-sm font-medium mb-1">Candidates</p>
                <ul className="text-sm space-y-1">
                  {viewing.candidates.map((c) => (
                    <li key={c.id}>
                      {c.name} {c.selected ? '(selected)' : ''} {c.interviewScore != null ? `· score ${c.interviewScore}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(viewing.offerLetterSubject || viewing.offerEmailTo) && (
              <div className="rounded-lg border border-[var(--color-border)] p-3 space-y-1 text-sm">
                <p className="font-medium">Offer letter</p>
                {viewing.offerCtc != null && (
                  <p><span className="text-[var(--color-muted)]">CTC:</span> {viewing.offerCtc}</p>
                )}
                {viewing.offerEmailTo && (
                  <p><span className="text-[var(--color-muted)]">Sent to:</span> {viewing.offerEmailTo}</p>
                )}
                <p>
                  <span className="text-[var(--color-muted)]">Email:</span>{' '}
                  {viewing.offerEmailSent
                    ? 'Delivered'
                    : viewing.offerEmailError
                      ? `Failed — ${viewing.offerEmailError}`
                      : 'Not emailed'}
                </p>
                {viewing.offerLetterSubject && (
                  <p><span className="text-[var(--color-muted)]">Subject:</span> {viewing.offerLetterSubject}</p>
                )}
                {viewing.offerResponse === 'accepted' && (
                  <p className="text-emerald-700">Candidate accepted — Onboarding &amp; Joining</p>
                )}
                {viewing.offerResponse === 'declined' && (
                  <p className="text-red-600">
                    Offer cancelled{viewing.offerDeclineReason ? ` — ${viewing.offerDeclineReason}` : ''}
                  </p>
                )}
                {viewing.status === 'offer_accepted' && !viewing.offerResponse && (
                  <p className="text-[var(--color-muted)]">Waiting for the candidate to Accept or Reject in the offer email.</p>
                )}
              </div>
            )}
            <Button variant="outline" size="sm" onClick={() => setViewing(null)}>Close details</Button>
          </CardContent>
        </Card>
      )}

      <HrRequisitionFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        requisition={editing}
        isLoading={create.isPending || update.isPending}
        onSubmit={(data) => {
          if (editing) {
            update.mutate({ id: editing.id, data }, { onSuccess: () => { setFormOpen(false); setEditing(null) } })
          } else {
            create.mutate(
              { ...data, ...scope, raisedByName: actorName, raisedByRole: user?.role },
              { onSuccess: () => setFormOpen(false) },
            )
          }
        }}
      />

      <HrStageActionDialog
        open={Boolean(stageTarget && stageAction)}
        action={stageAction}
        requisition={stageTarget}
        actorName={actorName}
        isLoading={stage.isPending}
        onClose={() => { setStageTarget(null); setStageAction(null) }}
        onConfirm={(payload) => {
          if (!stageTarget || !stageAction) return
          stage.mutate(
            { id: stageTarget.id, action: stageAction, data: payload },
            {
              onSuccess: (saved) => {
                setViewing((v) => (v?.id === saved.id ? saved : v))
                setStageTarget(null)
                setStageAction(null)
              },
            },
          )
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(v) => { if (!v) setDeleting(null) }}
        title="Delete requisition?"
        description="This removes the HR pipeline record. Staff already created will remain."
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
