import { useState, useCallback } from 'react'
import { Award, Plus, Send } from 'lucide-react'
import type { ExamResult } from '@/features/academics/types/results'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useStudents } from '@/features/school/hooks/useSchool'
import { useExams, useResults, useResultMutations } from '@/features/academics/hooks/useAcademics'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { ResultFormDialog } from '@/features/academics/components/ResultFormDialog'
import { ResultStatusBadge } from '@/features/academics/components/StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button, Card, CardContent, DataTable, TableRowActions,
  ConfirmDialog, Select, SelectTrigger, SelectValue, SelectContent, SelectItem, Badge,
} from '@/components/ui'

export default function ResultsPage() {
  const scope = useTenantScope()
  const { can } = usePermissions()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ExamResult | null>(null)
  const [deleting, setDeleting] = useState<ExamResult | null>(null)

  const { data, isLoading, isError, refetch } = useResults({
    ...scope, page, limit: 10, search, sortBy, sortOrder,
    status: statusFilter !== 'all' ? statusFilter : undefined,
  })
  const { data: examsData } = useExams({ ...scope, limit: 50 })
  const { data: studentsData } = useStudents({ ...scope, limit: 100, status: 'active' })
  const { create, update, publish, remove } = useResultMutations()

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const columns: TableColumn<ExamResult>[] = [
    {
      id: 'studentName', header: 'Student', sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)]/10">
            <Award className="h-4 w-4 text-[var(--color-primary)]" />
          </div>
          <div>
            <p className="font-medium">{row.studentName}</p>
            <p className="text-xs text-[var(--color-muted)]">{row.rollNumber}</p>
          </div>
        </div>
      ),
    },
    { id: 'examTitle', header: 'Exam', accessorKey: 'examTitle' },
    { id: 'subject', header: 'Subject', accessorKey: 'subject' },
    {
      id: 'marks', header: 'Marks',
      cell: (row) => (
        <span className="font-medium">{row.marksObtained}/{row.maxMarks}</span>
      ),
    },
    {
      id: 'grade', header: 'Grade',
      cell: (row) => <Badge variant="default">{row.grade} ({row.percentage}%)</Badge>,
    },
    { id: 'status', header: 'Status', cell: (row) => <ResultStatusBadge status={row.status} /> },
    {
      id: 'publishedAt', header: 'Published',
      cell: (row) => row.publishedAt ? formatDate(row.publishedAt) : '—',
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Results"
        description="Manage exam results and publish grades to students."
        actions={can('results.create') && (
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <Plus className="h-4 w-4 mr-2" /> Add Result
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
            searchPlaceholder="Search by student or exam..."
            searchValue={search}
            onSearch={setSearch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="exam-results"
            toolbar={
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="published">Published</SelectItem>
                  <SelectItem value="withheld">Withheld</SelectItem>
                </SelectContent>
              </Select>
            }
            emptyTitle="No results yet"
            emptyDescription="Add exam results for students."
            renderMobileCard={(row) => (
              <div className="space-y-2">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-semibold">{row.studentName}</p>
                    <p className="text-xs text-[var(--color-muted)]">{row.examTitle}</p>
                  </div>
                  <ResultStatusBadge status={row.status} />
                </div>
                <div className="flex gap-3 text-sm">
                  <span className="font-medium">{row.marksObtained}/{row.maxMarks}</span>
                  <Badge variant="default">{row.grade}</Badge>
                </div>
              </div>
            )}
            rowActions={(row) => (
              <TableRowActions
                editLabel="Edit result"
                deleteLabel="Delete result"
                onEdit={can('results.update') ? () => { setEditing(row); setFormOpen(true) } : undefined}
                onDelete={can('results.delete') ? () => setDeleting(row) : undefined}
                extra={
                  can('results.update') && row.status === 'draft' ? (
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      title="Publish result"
                      aria-label="Publish result"
                      onClick={() => publish.mutate(row.id)}
                      className="h-8 w-8 rounded-lg text-emerald-600 hover:bg-emerald-50"
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  ) : null
                }
              />
            )}
          />
        </CardContent>
      </Card>

      <ResultFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        result={editing}
        exams={examsData?.data ?? []}
        students={studentsData?.data ?? []}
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
        title="Delete result?"
        description={`Delete result for "${deleting?.studentName}"?`}
        confirmLabel="Delete"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
