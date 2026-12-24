import { useState, useCallback, useMemo } from 'react'
import { BookOpen, Plus, Pencil, Trash2, Clock, Layers, Eye } from 'lucide-react'
import type { LMSCourse } from '@/features/academics/types/lms'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useStaff } from '@/features/school/hooks/useSchool'
import { useCourses, useCourseMutations, useCourseStudents } from '@/features/academics/hooks/useAcademics'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { CourseFormDialog } from '@/features/academics/components/CourseFormDialog'
import { CourseStatusBadge } from '@/features/academics/components/StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Badge,
  Button, Card, CardContent, DataTable, RowActionsMenu, DropdownMenuItem,
  ConfirmDialog, Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

export default function LMSPage() {
  const scope = useTenantScope()
  const { can } = usePermissions()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<LMSCourse | null>(null)
  const [viewing, setViewing] = useState<LMSCourse | null>(null)
  const [deleting, setDeleting] = useState<LMSCourse | null>(null)
  const { data: viewingStudents = [] } = useCourseStudents(viewing?.id)

  const { data, isLoading, isError, refetch } = useCourses({
    ...scope, page, limit: 10, search, sortBy, sortOrder,
    status: statusFilter !== 'all' ? statusFilter : undefined,
  })
  const { data: staffData } = useStaff({ ...scope, limit: 50, status: 'active' })
  const { create, update, remove } = useCourseMutations()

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

  const columns: TableColumn<LMSCourse>[] = [
    {
      id: 'title', header: 'Course', sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)]/10">
            <BookOpen className="h-4 w-4 text-[var(--color-primary)]" />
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
    { id: 'chapters', header: 'Chapters', cell: (row) => (
      <span className="flex items-center gap-1 text-sm">
        <Layers className="h-3.5 w-3.5" />{row.chaptersCount}
      </span>
    )},
    { id: 'duration', header: 'Duration', cell: (row) => (
      <span className="flex items-center gap-1 text-sm">
        <Clock className="h-3.5 w-3.5" />{row.durationMinutes} min
      </span>
    )},
    { id: 'status', header: 'Status', cell: (row) => <CourseStatusBadge status={row.status} /> },
    { id: 'createdAt', header: 'Created', sortable: true, cell: (row) => formatDate(row.createdAt) },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="LMS"
        description="Learning management — courses, chapters, and content."
        actions={can('lms.create') && (
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <Plus className="h-4 w-4 mr-2" /> New Course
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
            searchPlaceholder="Search courses..."
            searchValue={search}
            onSearch={setSearch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="lms-courses"
            toolbar={
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="published">Published</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="archived">Archived</SelectItem>
                </SelectContent>
              </Select>
            }
            emptyTitle="No courses"
            emptyDescription="Create courses for your students."
            renderMobileCard={(row) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary)]/10">
                      <BookOpen className="h-5 w-5 text-[var(--color-primary)]" />
                    </div>
                    <div>
                      <p className="font-semibold">{row.title}</p>
                      <p className="text-xs text-[var(--color-muted)]">Class {row.class}-{row.section}</p>
                    </div>
                  </div>
                  <CourseStatusBadge status={row.status} />
                </div>
                <div className="flex gap-4 text-sm text-[var(--color-muted)]">
                  <span>{row.chaptersCount} chapters</span>
                  <span>{row.durationMinutes} min</span>
                </div>
                {can('lms.update') && (
                  <Button size="sm" variant="outline" className="w-full" onClick={() => { setEditing(row); setFormOpen(true) }}>
                    <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                  </Button>
                )}
              </div>
            )}
            rowActions={(row) => (
              <RowActionsMenu>
                <DropdownMenuItem onClick={() => setViewing(row)}>
                  <Eye className="mr-2 h-4 w-4" /> View Content &amp; Roster
                </DropdownMenuItem>
                {can('lms.update') && (
                  <DropdownMenuItem onClick={() => { setEditing(row); setFormOpen(true) }}>
                    <Pencil className="mr-2 h-4 w-4" /> Edit
                  </DropdownMenuItem>
                )}
                {can('lms.delete') && (
                  <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => setDeleting(row)}>
                    <Trash2 className="mr-2 h-4 w-4" /> Delete
                  </DropdownMenuItem>
                )}
              </RowActionsMenu>
            )}
          />
        </CardContent>
      </Card>

      <CourseFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        course={editing}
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
        title="Delete course?"
        description={`Delete "${deleting?.title}"?`}
        confirmLabel="Delete"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />

      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-2xl max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{viewing?.title}</DialogTitle>
            <DialogDescription>
              {viewing?.subject} · Class {viewing?.class}-{viewing?.section} · Instructor: {viewing?.teacherName}
            </DialogDescription>
          </DialogHeader>
          {viewing && (
            <div className="space-y-4 text-sm">
              <p className="text-[var(--color-muted)]">{viewing.description}</p>
              <div>
                <h4 className="font-semibold mb-1.5">Study Materials ({viewing.materials?.length ?? 0})</h4>
                {(viewing.materials?.length ?? 0) === 0 ? (
                  <p className="text-xs text-[var(--color-muted)]">No materials added yet.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {viewing.materials?.map((m) => (
                      <li key={m.id} className="flex items-center justify-between rounded border border-[var(--color-border)] px-3 py-2 text-xs">
                        <span>{m.title} <Badge variant="secondary" className="ml-1.5 text-[10px]">{m.type}</Badge></span>
                        {m.url && (
                          <a href={m.url} target="_blank" rel="noreferrer" className="text-[var(--color-primary)] underline">
                            Open
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h4 className="font-semibold mb-1.5">Assessments ({viewing.assessments?.length ?? 0})</h4>
                {(viewing.assessments?.length ?? 0) === 0 ? (
                  <p className="text-xs text-[var(--color-muted)]">No assessments attached yet.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {viewing.assessments?.map((a) => (
                      <li key={a.id} className="flex items-center justify-between rounded border border-[var(--color-border)] px-3 py-2 text-xs">
                        <span>{a.title} ({a.type})</span>
                        <span className="text-[var(--color-muted)]">{a.maxMarks ?? 20} marks</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h4 className="font-semibold mb-1.5">Enrolled Students ({viewingStudents.length})</h4>
                {viewingStudents.length === 0 ? (
                  <p className="text-xs text-[var(--color-muted)]">No enrolled students matched yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {viewingStudents.map((s) => (
                      <Badge key={s.id} variant="outline" className="text-xs">
                        {s.name} ({s.admissionNumber || s.studentCode})
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
