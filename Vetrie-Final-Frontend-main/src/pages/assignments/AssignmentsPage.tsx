import { useState, useCallback, useMemo, useEffect } from 'react'
import { ClipboardList, Plus, Pencil, Trash2, Inbox } from 'lucide-react'
import type { Assignment, AssignmentSubmission, MyAssignmentItem } from '@/features/academics/types/assignment'
import type { TableColumn } from '@/types/common'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useStaff, useClassCatalog, useClassSubjects } from '@/features/school/hooks/useSchool'
import {
  useAssignments,
  useMyAssignments,
  useAssignmentMutations,
} from '@/features/academics/hooks/useAcademics'
import { academicsService } from '@/features/academics/services/academicsService'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { AssignmentFormDialog } from '@/features/academics/components/AssignmentFormDialog'
import { AssignmentStatusBadge, AssignmentTypeBadge } from '@/features/academics/components/StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button, Card, CardContent, DataTable, RowActionsMenu, DropdownMenuItem,
  ConfirmDialog, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Input, Textarea, Badge,
} from '@/components/ui'

export default function AssignmentsPage() {
  const { user } = useAuth()
  const isStudent = user?.role === 'student'
  if (isStudent) return <StudentAssignmentsView />
  return <TeacherAssignmentsView />
}

function TeacherAssignmentsView() {
  const scope = useTenantScope()
  const { can } = usePermissions()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [sortBy, setSortBy] = useState('dueDate')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Assignment | null>(null)
  const [deleting, setDeleting] = useState<Assignment | null>(null)
  const [inboxTarget, setInboxTarget] = useState<Assignment | null>(null)
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([])
  const [grading, setGrading] = useState<AssignmentSubmission | null>(null)
  const [marks, setMarks] = useState('')
  const [feedback, setFeedback] = useState('')
  const [formClass, setFormClass] = useState('')

  const { data: catalog = [] } = useClassCatalog(scope)
  const classOptions = useMemo(() => [...new Set(catalog.map((c) => c.class))], [catalog])
  const sectionOptions = useMemo(
    () => catalog.filter((c) => c.class === (formClass || classOptions[0])).map((c) => c.section),
    [catalog, formClass, classOptions],
  )
  const { data: subjects = [] } = useClassSubjects({
    ...scope,
    class: formClass || classOptions[0] || undefined,
  })

  const { data, isLoading, isError, refetch } = useAssignments({
    ...scope, page, limit: 10, search, sortBy, sortOrder,
    status: statusFilter !== 'all' ? statusFilter : undefined,
    assignmentType: typeFilter !== 'all' ? typeFilter : undefined,
  })
  const { data: staffData } = useStaff({ ...scope, limit: 50, status: 'active' })
  const { create, update, remove, grade } = useAssignmentMutations()

  const teachers = useMemo(
    () =>
      (staffData?.data ?? [])
        .filter((s) => s.staffCategory !== 'non_academic' && (s.department === 'Academics' || s.designation.toLowerCase().includes('teacher') || s.staffCategory === 'academic'))
        .map((s) => ({ id: s.id, name: `${s.firstName} ${s.lastName ?? ''}`.trim() })),
    [staffData],
  )

  useEffect(() => {
    if (!formClass && classOptions[0]) setFormClass(classOptions[0])
  }, [classOptions, formClass])

  const openInbox = async (row: Assignment) => {
    setInboxTarget(row)
    try {
      const res = await academicsService.getAssignmentSubmissions(row.id)
      setSubmissions(res.submissions)
    } catch {
      setSubmissions([])
    }
  }

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const columns: TableColumn<Assignment>[] = [
    {
      id: 'title', header: 'Assignment', sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)]/10">
            <ClipboardList className="h-4 w-4 text-[var(--color-primary)]" />
          </div>
          <div>
            <p className="font-medium">{row.title}</p>
            <p className="text-xs text-[var(--color-muted)]">{row.subject}</p>
          </div>
        </div>
      ),
    },
    { id: 'assignmentType', header: 'Type', cell: (row) => <AssignmentTypeBadge type={row.assignmentType} /> },
    { id: 'class', header: 'Class', cell: (row) => `${row.class}-${row.section}` },
    { id: 'dueDate', header: 'Due Date', sortable: true, cell: (row) => formatDate(row.dueDate) },
    { id: 'maxMarks', header: 'Marks', accessorKey: 'maxMarks' },
    {
      id: 'submissions', header: 'Submissions',
      cell: (row) => `${row.submissionCount}/${row.totalStudents}`,
    },
    { id: 'status', header: 'Status', cell: (row) => <AssignmentStatusBadge status={row.status} /> },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assignments"
        description="Post class assignments, review submissions, and grade students."
        actions={can('assignment.create') && (
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <Plus className="h-4 w-4 mr-2" /> New Assignment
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
            searchPlaceholder="Search assignments..."
            searchValue={search}
            onSearch={setSearch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="assignments"
            toolbar={
              <div className="flex flex-wrap gap-2">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="closed">Closed</SelectItem>
                    <SelectItem value="graded">Graded</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="project">Project</SelectItem>
                    <SelectItem value="lab">Lab</SelectItem>
                    <SelectItem value="essay">Essay</SelectItem>
                    <SelectItem value="presentation">Presentation</SelectItem>
                    <SelectItem value="group_work">Group Work</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            }
            emptyTitle="No assignments"
            emptyDescription="Create an assignment for a class section."
            renderMobileCard={(row) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{row.title}</p>
                    <p className="text-xs text-[var(--color-muted)]">
                      {row.subject} · Class {row.class}-{row.section}
                    </p>
                  </div>
                  <AssignmentStatusBadge status={row.status} />
                </div>
                <div className="flex flex-wrap gap-3 text-sm text-[var(--color-muted)]">
                  <AssignmentTypeBadge type={row.assignmentType} />
                  <span>Due {formatDate(row.dueDate)}</span>
                  <span>{row.submissionCount}/{row.totalStudents} submitted</span>
                  <span>{row.maxMarks} marks</span>
                </div>
              </div>
            )}
            rowActions={(row) => (
              <RowActionsMenu>
                <DropdownMenuItem onClick={() => void openInbox(row)}>
                  <Inbox className="mr-2 h-4 w-4" /> Submissions
                </DropdownMenuItem>
                {can('assignment.update') && (
                  <DropdownMenuItem onClick={() => { setEditing(row); setFormClass(row.class); setFormOpen(true) }}>
                    <Pencil className="mr-2 h-4 w-4" /> Edit
                  </DropdownMenuItem>
                )}
                {can('assignment.delete') && (
                  <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => setDeleting(row)}>
                    <Trash2 className="mr-2 h-4 w-4" /> Delete
                  </DropdownMenuItem>
                )}
              </RowActionsMenu>
            )}
          />
        </CardContent>
      </Card>

      <AssignmentFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        assignment={editing}
        teachers={teachers}
        classOptions={classOptions}
        sectionOptions={sectionOptions}
        subjects={[...new Set(subjects.map((s) => s.subject))]}
        onClassChange={setFormClass}
        isLoading={create.isPending || update.isPending}
        onSubmit={(formData) => {
          const catalogEntry = catalog.find(
            (c) => c.class === formData.class && c.section === formData.section,
          )
          const payload = {
            ...formData,
            ...scope,
            classId: catalogEntry?.classId,
            sectionId: catalogEntry?.sectionId,
            submissionCount: editing?.submissionCount ?? 0,
            totalStudents: editing?.totalStudents ?? 0,
          }
          if (editing) {
            update.mutate({ id: editing.id, data: payload }, { onSuccess: () => setFormOpen(false) })
          } else {
            create.mutate(payload as Omit<Assignment, 'id' | 'createdAt' | 'updatedAt'>, {
              onSuccess: () => setFormOpen(false),
            })
          }
        }}
      />

      <Dialog open={!!inboxTarget} onOpenChange={(v) => { if (!v) setInboxTarget(null) }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Submissions — {inboxTarget?.title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {submissions.length === 0 && (
              <p className="text-sm text-[var(--color-muted)]">No submissions yet.</p>
            )}
            {submissions.map((s) => (
              <div key={s.id} className="rounded-lg border border-[var(--color-border)] p-3 space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <p className="font-medium">{s.studentName}</p>
                  <Badge variant="outline" className="capitalize">{s.status}</Badge>
                </div>
                {s.content && <p className="text-[var(--color-muted)] whitespace-pre-wrap">{s.content}</p>}
                {s.attachmentUrl && (
                  <a href={s.attachmentUrl} target="_blank" rel="noreferrer" className="text-[var(--color-primary)] underline">
                    Attachment
                  </a>
                )}
                {s.marks != null && <p>Marks: {s.marks}{s.feedback ? ` · ${s.feedback}` : ''}</p>}
                <Button size="sm" variant="outline" onClick={() => {
                  setGrading(s)
                  setMarks(s.marks != null ? String(s.marks) : '')
                  setFeedback(s.feedback || '')
                }}
                >
                  Grade
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!grading} onOpenChange={(v) => { if (!v) setGrading(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Grade {grading?.studentName}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              label={`Marks (max ${inboxTarget?.maxMarks ?? ''})`}
              type="number"
              value={marks}
              onChange={(e) => setMarks(e.target.value)}
            />
            <Textarea label="Feedback" value={feedback} onChange={(e) => setFeedback(e.target.value)} rows={3} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGrading(null)}>Cancel</Button>
            <Button
              disabled={grade.isPending}
              onClick={() => {
                if (!grading) return
                grade.mutate(
                  {
                    submissionId: grading.id,
                    data: {
                      marks: marks === '' ? undefined : Number(marks),
                      feedback,
                      status: 'graded',
                    },
                  },
                  {
                    onSuccess: () => {
                      setGrading(null)
                      if (inboxTarget) void openInbox(inboxTarget)
                    },
                  },
                )
              }}
            >
              Save grade
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title="Delete assignment?"
        description={`Delete "${deleting?.title}"?`}
        confirmLabel="Delete"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}

function StudentAssignmentsView() {
  const { data, isLoading, refetch } = useMyAssignments()
  const { submit } = useAssignmentMutations()
  const [active, setActive] = useState<MyAssignmentItem | null>(null)
  const [content, setContent] = useState('')
  const [attachmentUrl, setAttachmentUrl] = useState('')

  const items = data?.items ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Assignments"
        description={
          data?.student
            ? `${data.student.name} · Class ${data.student.class}-${data.student.section}`
            : 'Submit work and view grades for your class.'
        }
      />

      <Card>
        <CardContent className="p-4 space-y-3">
          {isLoading && <p className="text-sm text-[var(--color-muted)]">Loading…</p>}
          {!isLoading && items.length === 0 && (
            <p className="text-sm text-[var(--color-muted)]">No assignments for your class yet.</p>
          )}
          {items.map((item) => (
            <div key={item.id} className="rounded-lg border border-[var(--color-border)] p-4 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{item.title}</p>
                  <p className="text-xs text-[var(--color-muted)]">
                    {item.subject} · Due {formatDate(item.dueDate)} · Max {item.maxMarks}
                  </p>
                </div>
                <AssignmentStatusBadge status={item.status} />
              </div>
              <p className="text-sm text-[var(--color-muted)]">{item.description}</p>
              {item.mySubmission ? (
                <div className="text-sm rounded-md bg-[var(--color-muted)]/10 p-3 space-y-1">
                  <p className="capitalize font-medium">Status: {item.mySubmission.status}</p>
                  {item.mySubmission.marks != null && <p>Marks: {item.mySubmission.marks}</p>}
                  {item.mySubmission.feedback && <p>Feedback: {item.mySubmission.feedback}</p>}
                </div>
              ) : (
                <Button size="sm" onClick={() => { setActive(item); setContent(''); setAttachmentUrl('') }}>
                  Submit
                </Button>
              )}
              {item.mySubmission && item.mySubmission.status !== 'graded' && item.mySubmission.status !== 'returned' && (
                <Button size="sm" variant="outline" onClick={() => {
                  setActive(item)
                  setContent(item.mySubmission?.content || '')
                  setAttachmentUrl(item.mySubmission?.attachmentUrl || '')
                }}
                >
                  Resubmit
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={!!active} onOpenChange={(v) => { if (!v) setActive(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit — {active?.title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Textarea
              label="Your work"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={5}
            />
            <Input
              label="Attachment URL (optional)"
              value={attachmentUrl}
              onChange={(e) => setAttachmentUrl(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActive(null)}>Cancel</Button>
            <Button
              disabled={submit.isPending || (!content.trim() && !attachmentUrl.trim())}
              onClick={() => {
                if (!active) return
                submit.mutate(
                  { id: active.id, data: { content: content.trim(), attachmentUrl: attachmentUrl.trim() } },
                  { onSuccess: () => { setActive(null); refetch() } },
                )
              }}
            >
              Submit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
