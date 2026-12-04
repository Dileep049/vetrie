import { useState, useCallback, useMemo } from 'react'
import { BookMarked, Plus, Pencil, Trash2, Calendar } from 'lucide-react'
import type { Homework } from '@/features/academics/types/homework'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useStaff } from '@/features/school/hooks/useSchool'
import { useHomework, useHomeworkMutations } from '@/features/academics/hooks/useAcademics'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { HomeworkFormDialog } from '@/features/academics/components/HomeworkFormDialog'
import { HomeworkStatusBadge } from '@/features/academics/components/StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button, Card, CardContent, DataTable, RowActionsMenu, DropdownMenuItem,
  ConfirmDialog, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

export default function HomeworkPage() {
  const scope = useTenantScope()
  const { can } = usePermissions()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('dueDate')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Homework | null>(null)
  const [deleting, setDeleting] = useState<Homework | null>(null)

  const { data, isLoading, isError, refetch } = useHomework({
    ...scope, page, limit: 10, search, sortBy, sortOrder,
    status: statusFilter !== 'all' ? statusFilter : undefined,
  })
  const { data: staffData } = useStaff({ ...scope, limit: 50, status: 'active' })
  const { create, update, remove } = useHomeworkMutations()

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

  const columns: TableColumn<Homework>[] = [
    {
      id: 'title', header: 'Homework', sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)]/10">
            <BookMarked className="h-4 w-4 text-[var(--color-primary)]" />
          </div>
          <div>
            <p className="font-medium">{row.title}</p>
            <p className="text-xs text-[var(--color-muted)]">{row.subject}</p>
          </div>
        </div>
      ),
    },
    { id: 'class', header: 'Class', cell: (row) => `${row.class}-${row.section}` },
    { id: 'teacherName', header: 'Teacher', accessorKey: 'teacherName' },
    { id: 'dueDate', header: 'Due Date', sortable: true, cell: (row) => formatDate(row.dueDate) },
    {
      id: 'submissions', header: 'Submissions',
      cell: (row) => `${row.submissionCount}/${row.totalStudents}`,
    },
    { id: 'status', header: 'Status', cell: (row) => <HomeworkStatusBadge status={row.status} /> },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Homework"
        description="Assign and track daily homework across classes."
        actions={can('homework.create') && (
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <Plus className="h-4 w-4 mr-2" /> Assign Homework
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
            searchPlaceholder="Search homework..."
            searchValue={search}
            onSearch={setSearch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="homework"
            toolbar={
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="assigned">Assigned</SelectItem>
                  <SelectItem value="submitted">Submitted</SelectItem>
                  <SelectItem value="graded">Graded</SelectItem>
                  <SelectItem value="overdue">Overdue</SelectItem>
                </SelectContent>
              </Select>
            }
            emptyTitle="No homework assigned"
            emptyDescription="Create homework assignments for your classes."
            renderMobileCard={(row) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-semibold">{row.title}</p>
                    <p className="text-xs text-[var(--color-muted)]">{row.subject} · Class {row.class}-{row.section}</p>
                  </div>
                  <HomeworkStatusBadge status={row.status} />
                </div>
                <div className="flex gap-4 text-sm text-[var(--color-muted)]">
                  <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />Due {formatDate(row.dueDate)}</span>
                  <span>{row.submissionCount}/{row.totalStudents} submitted</span>
                </div>
              </div>
            )}
            rowActions={(row) => (
              <RowActionsMenu>
                {can('homework.update') && (
                  <DropdownMenuItem onClick={() => { setEditing(row); setFormOpen(true) }}>
                    <Pencil className="mr-2 h-4 w-4" /> Edit
                  </DropdownMenuItem>
                )}
                {can('homework.delete') && (
                  <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => setDeleting(row)}>
                    <Trash2 className="mr-2 h-4 w-4" /> Delete
                  </DropdownMenuItem>
                )}
              </RowActionsMenu>
            )}
          />
        </CardContent>
      </Card>

      <HomeworkFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        homework={editing}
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
        title="Delete homework?"
        description={`Delete "${deleting?.title}"?`}
        confirmLabel="Delete"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
