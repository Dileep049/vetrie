import { useState, useCallback, useMemo } from 'react'
import { FileText, Plus, Pencil, Trash2, Clock, MapPin } from 'lucide-react'
import type { Exam } from '@/features/academics/types/exams'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useStaff } from '@/features/school/hooks/useSchool'
import { useExams, useExamMutations } from '@/features/academics/hooks/useAcademics'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { ExamFormDialog } from '@/features/academics/components/ExamFormDialog'
import { ExamStatusBadge, ExamTypeBadge } from '@/features/academics/components/StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button, Card, CardContent, DataTable, RowActionsMenu, DropdownMenuItem,
  ConfirmDialog, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

export default function ExamsPage() {
  const scope = useTenantScope()
  const { can } = usePermissions()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [sortBy, setSortBy] = useState('examDate')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Exam | null>(null)
  const [deleting, setDeleting] = useState<Exam | null>(null)

  const { data, isLoading, isError, refetch } = useExams({
    ...scope, page, limit: 10, search, sortBy, sortOrder,
    status: statusFilter !== 'all' ? statusFilter : undefined,
    examType: typeFilter !== 'all' ? typeFilter : undefined,
  })
  const { data: staffData } = useStaff({ ...scope, limit: 50, status: 'active' })
  const { create, update, remove } = useExamMutations()

  const teachers = useMemo(
    () =>
      (staffData?.data ?? [])
        .filter((s) => s.staffCategory !== 'non_academic' && (s.department === 'Academics' || s.designation.toLowerCase().includes('teacher') || s.staffCategory === 'academic'))
        .map((s) => ({ id: s.id, name: `${s.firstName} ${s.lastName ?? ''}`.trim() })),
    [staffData],
  )

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const columns: TableColumn<Exam>[] = [
    {
      id: 'title', header: 'Exam', sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)]/10">
            <FileText className="h-4 w-4 text-[var(--color-primary)]" />
          </div>
          <div>
            <p className="font-medium">{row.title}</p>
            <p className="text-xs text-[var(--color-muted)]">{row.subject}</p>
          </div>
        </div>
      ),
    },
    { id: 'examType', header: 'Type', cell: (row) => <ExamTypeBadge type={row.examType} /> },
    { id: 'class', header: 'Class', cell: (row) => `${row.class}-${row.section}` },
    { id: 'examDate', header: 'Date', sortable: true, cell: (row) => formatDate(row.examDate) },
    {
      id: 'time', header: 'Time',
      cell: (row) => (
        <span className="flex items-center gap-1 text-sm">
          <Clock className="h-3.5 w-3.5" />{row.startTime}–{row.endTime}
        </span>
      ),
    },
    { id: 'maxMarks', header: 'Marks', accessorKey: 'maxMarks' },
    { id: 'status', header: 'Status', cell: (row) => <ExamStatusBadge status={row.status} /> },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Exams"
        description="Schedule and manage examinations across classes."
        actions={can('exams.create') && (
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <Plus className="h-4 w-4 mr-2" /> Schedule Exam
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
            searchPlaceholder="Search exams..."
            searchValue={search}
            onSearch={setSearch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="exams"
            toolbar={
              <div className="flex flex-wrap gap-2">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="scheduled">Scheduled</SelectItem>
                    <SelectItem value="ongoing">Ongoing</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="unit_test">Unit Test</SelectItem>
                    <SelectItem value="mid_term">Mid Term</SelectItem>
                    <SelectItem value="final">Final</SelectItem>
                    <SelectItem value="practical">Practical</SelectItem>
                    <SelectItem value="oral">Oral</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            }
            emptyTitle="No exams scheduled"
            emptyDescription="Schedule your first exam to get started."
            renderMobileCard={(row) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-semibold">{row.title}</p>
                    <p className="text-xs text-[var(--color-muted)]">{row.subject} · Class {row.class}-{row.section}</p>
                  </div>
                  <ExamStatusBadge status={row.status} />
                </div>
                <div className="flex gap-4 text-sm text-[var(--color-muted)]">
                  <span>{formatDate(row.examDate)}</span>
                  <span>{row.startTime}–{row.endTime}</span>
                  {row.room && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{row.room}</span>}
                </div>
              </div>
            )}
            rowActions={(row) => (
              <RowActionsMenu>
                {can('exams.update') && (
                  <DropdownMenuItem onClick={() => { setEditing(row); setFormOpen(true) }}>
                    <Pencil className="mr-2 h-4 w-4" /> Edit
                  </DropdownMenuItem>
                )}
                {can('exams.delete') && (
                  <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => setDeleting(row)}>
                    <Trash2 className="mr-2 h-4 w-4" /> Delete
                  </DropdownMenuItem>
                )}
              </RowActionsMenu>
            )}
          />
        </CardContent>
      </Card>

      <ExamFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        exam={editing}
        teachers={teachers}
        isLoading={create.isPending || update.isPending}
        onSubmit={(formData) => {
          const payload = { ...formData, ...scope }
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
        title="Delete exam?"
        description={`Delete "${deleting?.title}"?`}
        confirmLabel="Delete"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
