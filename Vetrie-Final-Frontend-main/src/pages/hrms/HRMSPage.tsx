import { useState, useMemo } from 'react'
import {
  Briefcase,
  Building2,
  Calendar,
  CalendarDays,
  CheckCircle,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react'
import type { LeaveRequest, JobPosting } from '@/features/operations/types/hrms'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useStaff, useStaffFilterOptions } from '@/features/school/hooks/useSchool'
import {
  useLeaveRequests, useLeaveMutations,
  useJobPostings, useJobMutations,
} from '@/features/operations/hooks/useOperations'
import { operationsService } from '@/features/operations/services/operationsService'
import { buildHrSearchFields } from '@/constants/searchFieldConfigs'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { LeaveFormDialog } from '@/features/operations/components/LeaveFormDialog'
import { JobFormDialog } from '@/features/operations/components/JobFormDialog'
import { LeaveStatusBadge, LeaveTypeBadge, JobStatusBadge } from '@/features/operations/components/StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  AdvancedSearch,
  type AdvancedSearchField,
  Button, Card, CardContent, DataTable, exportToCsv, RowActionsMenu, DropdownMenuItem,
  ConfirmDialog, Tabs, TabsList, TabsTrigger, TabsContent,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const LEAVE_STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'pending_manager', label: 'Pending manager' },
  { value: 'pending_hr', label: 'Pending HR' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
]

const JOB_STATUS_OPTIONS = [
  { value: 'open', label: 'Open' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'closed', label: 'Closed' },
]

export default function HRMSPage() {
  const scope = useTenantScope()
  const { can } = usePermissions()
  const [tab, setTab] = useState('leave')
  const [leavePage, setLeavePage] = useState(1)
  const [leaveSearchBy, setLeaveSearchBy] = useState('all')
  const [leaveSearchInput, setLeaveSearchInput] = useState('')
  const [leaveAppliedSearch, setLeaveAppliedSearch] = useState('')
  const [leaveFilter, setLeaveFilter] = useState('all')

  const [jobPage, setJobPage] = useState(1)
  const [jobSearchBy, setJobSearchBy] = useState('all')
  const [jobSearchInput, setJobSearchInput] = useState('')
  const [jobAppliedSearch, setJobAppliedSearch] = useState('')
  const [jobFilter, setJobFilter] = useState('all')

  const [leaveFormOpen, setLeaveFormOpen] = useState(false)
  const [jobFormOpen, setJobFormOpen] = useState(false)
  const [editingLeave, setEditingLeave] = useState<LeaveRequest | null>(null)
  const [editingJob, setEditingJob] = useState<JobPosting | null>(null)
  const [deletingLeave, setDeletingLeave] = useState<LeaveRequest | null>(null)
  const [deletingJob, setDeletingJob] = useState<JobPosting | null>(null)

  const { data: hrFilterOptions } = useStaffFilterOptions(scope)
  const leaveQueryParams = {
    ...scope,
    page: leavePage,
    limit: 10,
    search: leaveAppliedSearch || undefined,
    searchBy: leaveAppliedSearch ? leaveSearchBy : undefined,
    status: leaveFilter !== 'all' ? leaveFilter : undefined,
  }
  const jobQueryParams = {
    ...scope,
    page: jobPage,
    limit: 10,
    search: jobAppliedSearch || undefined,
    searchBy: jobAppliedSearch ? jobSearchBy : undefined,
    status: jobFilter !== 'all' ? jobFilter : undefined,
  }

  const { data: leaveData, isLoading: leaveLoading, isFetching: leaveFetching, isError: leaveError, refetch: refetchLeave } = useLeaveRequests(leaveQueryParams)
  const { data: jobData, isLoading: jobLoading, isFetching: jobFetching, isError: jobError, refetch: refetchJobs } = useJobPostings(jobQueryParams)
  const { data: staffData } = useStaff({ ...scope, limit: 100, status: 'active' })
  const { create: createLeave, update: updateLeave, remove: removeLeave, action: leaveAction } = useLeaveMutations()
  const { create: createJob, update: updateJob, remove: removeJob } = useJobMutations()

  const leaveSearchFields = useMemo(
    () => buildHrSearchFields(hrFilterOptions),
    [hrFilterOptions],
  )

  const jobSearchFields = useMemo<AdvancedSearchField[]>(
    () => [
      { value: 'all', label: 'All Fields', placeholder: 'Search job postings...', icon: Search, inputType: 'text' },
      { value: 'title', label: 'Position Title', placeholder: 'Enter Position Title', icon: Briefcase, inputType: 'text' },
      {
        value: 'department',
        label: 'Department',
        placeholder: 'Select Department',
        icon: Building2,
        inputType: 'select',
        selectOptions: (hrFilterOptions?.departments ?? []).map((d) => ({ value: d, label: d })),
      },
      { value: 'postedAt', label: 'Posted Date', placeholder: 'Select Posted Date', icon: Calendar, inputType: 'date' },
      { value: 'closingDate', label: 'Closing Date', placeholder: 'Select Closing Date', icon: CalendarDays, inputType: 'date' },
      { value: 'status', label: 'Job Status', placeholder: 'Select Job Status', icon: ShieldCheck, inputType: 'select', selectOptions: JOB_STATUS_OPTIONS },
    ],
    [hrFilterOptions?.departments],
  )

  const staff = useMemo(
    () => (staffData?.data ?? []).map((s) => ({ id: s.id, name: `${s.firstName} ${s.lastName}` })),
    [staffData],
  )

  const handleApprove = (leave: LeaveRequest) => {
    leaveAction.mutate({ id: leave.id, leaveAction: 'approve' })
  }

  const handleReject = (leave: LeaveRequest) => {
    leaveAction.mutate({ id: leave.id, leaveAction: 'reject' })
  }

  const leaveColumns: TableColumn<LeaveRequest>[] = [
    { id: 'staff', header: 'Employee', accessorKey: 'staffName', sortable: true },
    { id: 'type', header: 'Type', exportValue: (row) => row.leaveType, cell: (row) => <LeaveTypeBadge type={row.leaveType} /> },
    { id: 'dates', header: 'Dates', exportValue: (row) => `${formatDate(row.startDate)} – ${formatDate(row.endDate)}`, cell: (row) => `${formatDate(row.startDate)} – ${formatDate(row.endDate)}` },
    { id: 'days', header: 'Days', accessorKey: 'days' },
    { id: 'status', header: 'Status', exportValue: (row) => row.status, cell: (row) => <LeaveStatusBadge status={row.status} /> },
  ]

  const jobColumns: TableColumn<JobPosting>[] = [
    { id: 'title', header: 'Position', accessorKey: 'title', sortable: true },
    { id: 'department', header: 'Department', accessorKey: 'department' },
    { id: 'positions', header: 'Openings', accessorKey: 'positions' },
    { id: 'status', header: 'Status', exportValue: (row) => row.status, cell: (row) => <JobStatusBadge status={row.status} /> },
    { id: 'posted', header: 'Posted', exportValue: (row) => formatDate(row.postedAt), cell: (row) => formatDate(row.postedAt) },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="HRMS" description="Leave management and recruitment." />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="leave">Leave Management</TabsTrigger>
          <TabsTrigger value="recruitment">Recruitment</TabsTrigger>
        </TabsList>

        <TabsContent value="leave" className="mt-6 space-y-4">
          {can('leave.create') && (
            <div className="flex justify-end">
              <Button onClick={() => { setEditingLeave(null); setLeaveFormOpen(true) }}>
                <Plus className="h-4 w-4 mr-2" /> Request Leave
              </Button>
            </div>
          )}
          <Card>
            <CardContent className="p-6">
              <DataTable
                data={leaveData?.data ?? []}
                columns={leaveColumns}
                isLoading={leaveLoading}
                isError={leaveError}
                onRetry={refetchLeave}
                page={leavePage}
                totalPages={leaveData?.meta.totalPages ?? 1}
                onPageChange={setLeavePage}
                exportFilename="leave-requests"
                onExport={async () => {
                  const res = await operationsService.getLeaveRequests({ ...leaveQueryParams, page: 1, limit: 5000, export: true })
                  exportToCsv(res.data, leaveColumns, 'leave-requests')
                }}
                activeFilterCount={(leaveAppliedSearch ? 1 : 0) + (leaveFilter !== 'all' ? 1 : 0)}
                advancedSearch={
                  <AdvancedSearch
                    fields={leaveSearchFields}
                    searchBy={leaveSearchBy}
                    searchValue={leaveSearchInput}
                    onSearchByChange={(next) => {
                      setLeaveSearchBy(next)
                      setLeaveSearchInput('')
                      setLeaveAppliedSearch('')
                      setLeavePage(1)
                    }}
                    onSearchValueChange={(val) => {
                      setLeaveSearchInput(val)
                      const activeType = leaveSearchFields.find((f) => f.value === leaveSearchBy)?.inputType
                      if (activeType === 'select' || activeType === 'date' || val === '') {
                        setLeaveAppliedSearch(val)
                        setLeavePage(1)
                      }
                    }}
                    onSearch={() => {
                      setLeaveAppliedSearch(leaveSearchInput.trim())
                      setLeavePage(1)
                    }}
                    onReset={() => {
                      setLeaveSearchBy('all')
                      setLeaveSearchInput('')
                      setLeaveAppliedSearch('')
                      setLeaveFilter('all')
                      setLeavePage(1)
                    }}
                    isFetching={leaveFetching}
                  />
                }
                toolbar={
                  <Select value={leaveFilter} onValueChange={(v) => { setLeaveFilter(v); setLeavePage(1) }}>
                    <SelectTrigger className="w-[155px] h-10 rounded-xl"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      {LEAVE_STATUS_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                }
                emptyTitle={leaveAppliedSearch || leaveFilter !== 'all' ? 'No matching records found' : 'No leave requests'}
                emptyDescription={leaveAppliedSearch || leaveFilter !== 'all' ? 'Try changing your search field or resetting filters.' : 'Submit a leave request to get started.'}
                renderMobileCard={(row) => (
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <p className="font-semibold">{row.staffName}</p>
                      <LeaveStatusBadge status={row.status} />
                    </div>
                    <p className="text-sm text-[var(--color-muted)]">
                      <LeaveTypeBadge type={row.leaveType} /> · {row.days} day(s)
                    </p>
                    {can('leave.approve') && (row.status === 'pending' || row.status === 'pending_manager' || row.status === 'pending_hr') && (
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" className="flex-1" onClick={() => handleApprove(row)}>
                          <CheckCircle className="h-3.5 w-3.5 mr-1" /> Approve
                        </Button>
                        <Button size="sm" variant="outline" className="flex-1 text-[var(--color-danger)]" onClick={() => handleReject(row)}>
                          <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                        </Button>
                      </div>
                    )}
                  </div>
                )}
                rowActions={(row) => (
                  <RowActionsMenu>
                    {can('leave.approve') && (row.status === 'pending' || row.status === 'pending_manager' || row.status === 'pending_hr') && (
                      <>
                        <DropdownMenuItem onClick={() => handleApprove(row)}>
                          <CheckCircle className="mr-2 h-4 w-4" /> Approve
                        </DropdownMenuItem>
                        <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => handleReject(row)}>
                          <XCircle className="mr-2 h-4 w-4" /> Reject
                        </DropdownMenuItem>
                      </>
                    )}
                    {can('leave.update') && (
                      <DropdownMenuItem onClick={() => { setEditingLeave(row); setLeaveFormOpen(true) }}>
                        <Pencil className="mr-2 h-4 w-4" /> Edit
                      </DropdownMenuItem>
                    )}
                    {can('leave.delete') && (
                      <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => setDeletingLeave(row)}>
                        <Trash2 className="mr-2 h-4 w-4" /> Delete
                      </DropdownMenuItem>
                    )}
                  </RowActionsMenu>
                )}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="recruitment" className="mt-6 space-y-4">
          {can('recruitment.create') && (
            <div className="flex justify-end">
              <Button onClick={() => { setEditingJob(null); setJobFormOpen(true) }}>
                <Plus className="h-4 w-4 mr-2" /> Post Job
              </Button>
            </div>
          )}
          <Card>
            <CardContent className="p-6">
              <DataTable
                data={jobData?.data ?? []}
                columns={jobColumns}
                isLoading={jobLoading}
                isError={jobError}
                onRetry={refetchJobs}
                page={jobPage}
                totalPages={jobData?.meta.totalPages ?? 1}
                onPageChange={setJobPage}
                exportFilename="job-postings"
                onExport={async () => {
                  const res = await operationsService.getJobPostings({ ...jobQueryParams, page: 1, limit: 5000, export: true })
                  exportToCsv(res.data, jobColumns, 'job-postings')
                }}
                activeFilterCount={(jobAppliedSearch ? 1 : 0) + (jobFilter !== 'all' ? 1 : 0)}
                advancedSearch={
                  <AdvancedSearch
                    fields={jobSearchFields}
                    searchBy={jobSearchBy}
                    searchValue={jobSearchInput}
                    onSearchByChange={(next) => {
                      setJobSearchBy(next)
                      setJobSearchInput('')
                      setJobAppliedSearch('')
                      setJobPage(1)
                    }}
                    onSearchValueChange={(val) => {
                      setJobSearchInput(val)
                      const activeType = jobSearchFields.find((f) => f.value === jobSearchBy)?.inputType
                      if (activeType === 'select' || activeType === 'date' || val === '') {
                        setJobAppliedSearch(val)
                        setJobPage(1)
                      }
                    }}
                    onSearch={() => {
                      setJobAppliedSearch(jobSearchInput.trim())
                      setJobPage(1)
                    }}
                    onReset={() => {
                      setJobSearchBy('all')
                      setJobSearchInput('')
                      setJobAppliedSearch('')
                      setJobFilter('all')
                      setJobPage(1)
                    }}
                    isFetching={jobFetching}
                  />
                }
                toolbar={
                  <Select value={jobFilter} onValueChange={(v) => { setJobFilter(v); setJobPage(1) }}>
                    <SelectTrigger className="w-[140px] h-10 rounded-xl"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      {JOB_STATUS_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                }
                emptyTitle={jobAppliedSearch || jobFilter !== 'all' ? 'No matching records found' : 'No job postings'}
                emptyDescription={jobAppliedSearch || jobFilter !== 'all' ? 'Try changing your search field or resetting filters.' : 'Create job postings to attract candidates.'}
                renderMobileCard={(row) => (
                  <div className="space-y-2">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary)]/10">
                          <Briefcase className="h-5 w-5 text-[var(--color-primary)]" />
                        </div>
                        <div>
                          <p className="font-semibold">{row.title}</p>
                          <p className="text-xs text-[var(--color-muted)]">{row.department} · {row.positions} opening(s)</p>
                        </div>
                      </div>
                      <JobStatusBadge status={row.status} />
                    </div>
                  </div>
                )}
                rowActions={(row) => (
                  <RowActionsMenu>
                    {can('recruitment.update') && (
                      <DropdownMenuItem onClick={() => { setEditingJob(row); setJobFormOpen(true) }}>
                        <Pencil className="mr-2 h-4 w-4" /> Edit
                      </DropdownMenuItem>
                    )}
                    {can('recruitment.delete') && (
                      <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => setDeletingJob(row)}>
                        <Trash2 className="mr-2 h-4 w-4" /> Delete
                      </DropdownMenuItem>
                    )}
                  </RowActionsMenu>
                )}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <LeaveFormDialog
        open={leaveFormOpen}
        onOpenChange={setLeaveFormOpen}
        leave={editingLeave}
        staff={staff}
        isLoading={createLeave.isPending || updateLeave.isPending}
        onSubmit={(formData) => {
          const payload = { ...formData, ...scope }
          if (editingLeave) {
            updateLeave.mutate({ id: editingLeave.id, data: payload }, { onSuccess: () => setLeaveFormOpen(false) })
          } else {
            createLeave.mutate(payload, { onSuccess: () => setLeaveFormOpen(false) })
          }
        }}
      />

      <JobFormDialog
        open={jobFormOpen}
        onOpenChange={setJobFormOpen}
        job={editingJob}
        isLoading={createJob.isPending || updateJob.isPending}
        onSubmit={(formData) => {
          const payload = {
            ...formData, ...scope,
            postedAt: new Date(formData.postedAt).toISOString(),
            closingDate: formData.closingDate || undefined,
          }
          if (editingJob) {
            updateJob.mutate({ id: editingJob.id, data: payload }, { onSuccess: () => setJobFormOpen(false) })
          } else {
            createJob.mutate(payload, { onSuccess: () => setJobFormOpen(false) })
          }
        }}
      />

      <ConfirmDialog open={!!deletingLeave} onOpenChange={() => setDeletingLeave(null)}
        title="Delete leave request?" description={`Remove leave request for ${deletingLeave?.staffName}?`}
        confirmLabel="Delete" variant="destructive" isLoading={removeLeave.isPending}
        onConfirm={() => deletingLeave && removeLeave.mutate(deletingLeave.id, { onSuccess: () => setDeletingLeave(null) })}
      />
      <ConfirmDialog open={!!deletingJob} onOpenChange={() => setDeletingJob(null)}
        title="Delete job posting?" description={`Remove "${deletingJob?.title}"?`}
        confirmLabel="Delete" variant="destructive" isLoading={removeJob.isPending}
        onConfirm={() => deletingJob && removeJob.mutate(deletingJob.id, { onSuccess: () => setDeletingJob(null) })}
      />
    </div>
  )
}
