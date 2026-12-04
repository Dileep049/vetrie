import { useState, useMemo } from 'react'
import { Plus, Pencil, Trash2, CheckCircle, XCircle, Briefcase } from 'lucide-react'
import type { LeaveRequest, JobPosting } from '@/features/operations/types/hrms'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useStaff } from '@/features/school/hooks/useSchool'
import {
  useLeaveRequests, useLeaveMutations,
  useJobPostings, useJobMutations,
} from '@/features/operations/hooks/useOperations'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { LeaveFormDialog } from '@/features/operations/components/LeaveFormDialog'
import { JobFormDialog } from '@/features/operations/components/JobFormDialog'
import { LeaveStatusBadge, LeaveTypeBadge, JobStatusBadge } from '@/features/operations/components/StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button, Card, CardContent, DataTable, RowActionsMenu, DropdownMenuItem,
  ConfirmDialog, Tabs, TabsList, TabsTrigger, TabsContent,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  MobileFilters,
} from '@/components/ui'

export default function HRMSPage() {
  const scope = useTenantScope()
  const { can } = usePermissions()
  const [tab, setTab] = useState('leave')
  const [leaveFilter, setLeaveFilter] = useState('all')
  const [jobFilter, setJobFilter] = useState('all')
  const [leaveFormOpen, setLeaveFormOpen] = useState(false)
  const [jobFormOpen, setJobFormOpen] = useState(false)
  const [editingLeave, setEditingLeave] = useState<LeaveRequest | null>(null)
  const [editingJob, setEditingJob] = useState<JobPosting | null>(null)
  const [deletingLeave, setDeletingLeave] = useState<LeaveRequest | null>(null)
  const [deletingJob, setDeletingJob] = useState<JobPosting | null>(null)

  const { data: leaveData, isLoading: leaveLoading, isError: leaveError, refetch: refetchLeave } = useLeaveRequests({
    ...scope, limit: 20, status: leaveFilter !== 'all' ? leaveFilter : undefined,
  })
  const { data: jobData, isLoading: jobLoading, isError: jobError, refetch: refetchJobs } = useJobPostings({
    ...scope, limit: 20, status: jobFilter !== 'all' ? jobFilter : undefined,
  })
  const { data: staffData } = useStaff({ ...scope, limit: 50, status: 'active' })
  const { create: createLeave, update: updateLeave, remove: removeLeave, action: leaveAction } = useLeaveMutations()
  const { create: createJob, update: updateJob, remove: removeJob } = useJobMutations()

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
    { id: 'type', header: 'Type', cell: (row) => <LeaveTypeBadge type={row.leaveType} /> },
    { id: 'dates', header: 'Dates', cell: (row) => `${formatDate(row.startDate)} – ${formatDate(row.endDate)}` },
    { id: 'days', header: 'Days', accessorKey: 'days' },
    { id: 'status', header: 'Status', cell: (row) => <LeaveStatusBadge status={row.status} /> },
  ]

  const jobColumns: TableColumn<JobPosting>[] = [
    { id: 'title', header: 'Position', accessorKey: 'title', sortable: true },
    { id: 'department', header: 'Department', accessorKey: 'department' },
    { id: 'positions', header: 'Openings', accessorKey: 'positions' },
    { id: 'status', header: 'Status', cell: (row) => <JobStatusBadge status={row.status} /> },
    { id: 'posted', header: 'Posted', cell: (row) => formatDate(row.postedAt) },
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
          <div className="flex flex-wrap justify-between gap-3 items-center">
            <MobileFilters
              title="Leave Filters"
              activeCount={leaveFilter !== 'all' ? 1 : 0}
            >
              <Select value={leaveFilter} onValueChange={setLeaveFilter}>
                <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="pending_manager">Pending manager</SelectItem>
                  <SelectItem value="pending_hr">Pending HR</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </MobileFilters>
            {can('leave.create') && (
              <Button onClick={() => { setEditingLeave(null); setLeaveFormOpen(true) }}>
                <Plus className="h-4 w-4 mr-2" /> Request Leave
              </Button>
            )}
          </div>
          <Card>
            <CardContent className="p-6">
              <DataTable
                data={leaveData?.data ?? []}
                columns={leaveColumns}
                isLoading={leaveLoading}
                isError={leaveError}
                onRetry={refetchLeave}
                exportFilename="leave-requests"
                emptyTitle="No leave requests"
                emptyDescription="Submit a leave request to get started."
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
          <div className="flex flex-wrap justify-between gap-3 items-center">
            <MobileFilters
              title="Job Filters"
              activeCount={jobFilter !== 'all' ? 1 : 0}
            >
              <Select value={jobFilter} onValueChange={setJobFilter}>
                <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="open">Open</SelectItem>
                  <SelectItem value="on_hold">On Hold</SelectItem>
                  <SelectItem value="closed">Closed</SelectItem>
                </SelectContent>
              </Select>
            </MobileFilters>
            {can('recruitment.create') && (
              <Button onClick={() => { setEditingJob(null); setJobFormOpen(true) }}>
                <Plus className="h-4 w-4 mr-2" /> Post Job
              </Button>
            )}
          </div>
          <Card>
            <CardContent className="p-6">
              <DataTable
                data={jobData?.data ?? []}
                columns={jobColumns}
                isLoading={jobLoading}
                isError={jobError}
                onRetry={refetchJobs}
                exportFilename="job-postings"
                emptyTitle="No job postings"
                emptyDescription="Create job postings to attract candidates."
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
