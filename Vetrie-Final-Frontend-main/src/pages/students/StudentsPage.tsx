import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, UserPlus, Pencil, Trash2 } from 'lucide-react'
import type { Student } from '@/features/school/types/student'
import { canViewStudentSensitive } from '@/features/school/types/student'
import type { TableColumn } from '@/types/common'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useStudents, useStudentMutations, useAllParents } from '@/features/school/hooks/useSchool'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { StudentFormDialog } from '@/features/school/components/StudentFormDialog'
import { StudentStatusBadge } from '@/features/school/components/StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button, Card, CardContent, DataTable, RowActionsMenu, DropdownMenuItem,
  ConfirmDialog, UserAvatar,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

export default function StudentsPage() {
  const navigate = useNavigate()
  const scope = useTenantScope()
  const { user } = useAuth()
  const { can } = usePermissions()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Student | null>(null)
  const [deleting, setDeleting] = useState<Student | null>(null)

  const openStudent = useCallback((id: string) => {
    navigate(`/students/${id}/profile`)
  }, [navigate])

  const { data, isLoading, isError, refetch } = useStudents({
    ...scope, page, limit: 10, search, sortBy, sortOrder,
    status: statusFilter !== 'all' ? statusFilter : undefined,
  })
  const { data: parents = [] } = useAllParents(scope)
  const { create, update, remove } = useStudentMutations()

  const canSensitive = canViewStudentSensitive(user?.role, can('student.manage'))

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const columns: TableColumn<Student>[] = [
    {
      id: 'name', header: 'Student', sortable: true,
      cell: (row) => (
        <button type="button" className="flex items-center gap-3 text-left" onClick={() => openStudent(row.id)}>
          <UserAvatar
            avatarUrl={row.avatarUrl || row.photographUrl}
            firstName={row.firstName}
            lastName={row.lastName}
            size="sm"
          />
          <div>
            <p className="font-medium">{row.firstName} {row.lastName}</p>
            <p className="text-xs text-[var(--color-muted)]">{row.studentCode || row.admissionNumber}</p>
          </div>
        </button>
      ),
    },
    { id: 'rollNumber', header: 'Roll No.', accessorKey: 'rollNumber', sortable: true },
    { id: 'class', header: 'Class', sortable: true, cell: (row) => `${row.class}-${row.section}` },
    { id: 'parentName', header: 'Parent', accessorKey: 'parentName', sortable: true },
    { id: 'status', header: 'Status', cell: (row) => <StudentStatusBadge status={row.status} /> },
    { id: 'enrollmentDate', header: 'Enrolled', sortable: true, cell: (row) => formatDate(row.enrollmentDate) },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Manager"
        description="Centralized student profiles, academics, and timeline."
        actions={can('student.create') && (
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <UserPlus className="h-4 w-4 mr-2" /> Add Student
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
            searchPlaceholder="Search students..."
            searchValue={search}
            onSearch={setSearch}
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="students"
            toolbar={
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="graduated">Graduated</SelectItem>
                  <SelectItem value="transferred">Transferred</SelectItem>
                  <SelectItem value="withdrawn">Withdrawn</SelectItem>
                  <SelectItem value="dropped_out">Dropped Out</SelectItem>
                </SelectContent>
              </Select>
            }
            emptyTitle="No students found"
            emptyDescription="Add students or enroll from admissions."
            renderMobileCard={(row) => (
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <button type="button" className="flex items-center gap-3 text-left" onClick={() => openStudent(row.id)}>
                    <UserAvatar
                      avatarUrl={row.avatarUrl || row.photographUrl}
                      firstName={row.firstName}
                      lastName={row.lastName}
                      size="md"
                    />
                    <div>
                      <p className="font-semibold">{row.firstName} {row.lastName}</p>
                      <p className="text-xs text-[var(--color-muted)]">Class {row.class}-{row.section} · {row.rollNumber}</p>
                    </div>
                  </button>
                  <StudentStatusBadge status={row.status} />
                </div>
                <div className="text-sm text-[var(--color-muted)]">Parent: {row.parentName ?? '—'}</div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="flex-1" onClick={() => openStudent(row.id)}>
                    <Eye className="h-3.5 w-3.5 mr-1" /> Profile
                  </Button>
                  {can('student.update') && (
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => { setEditing(row); setFormOpen(true) }}>
                      <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                    </Button>
                  )}
                </div>
              </div>
            )}
            rowActions={(row) => (
              <RowActionsMenu>
                <DropdownMenuItem onClick={() => openStudent(row.id)}>
                  <Eye className="mr-2 h-4 w-4" /> View profile
                </DropdownMenuItem>
                {can('student.update') && (
                  <DropdownMenuItem onClick={() => { setEditing(row); setFormOpen(true) }}>
                    <Pencil className="mr-2 h-4 w-4" /> Edit
                  </DropdownMenuItem>
                )}
                {can('student.delete') && (
                  <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => setDeleting(row)}>
                    <Trash2 className="mr-2 h-4 w-4" /> Delete
                  </DropdownMenuItem>
                )}
              </RowActionsMenu>
            )}
          />
        </CardContent>
      </Card>

      <StudentFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        student={editing}
        parents={parents}
        tenantId={scope.tenantId}
        schoolId={scope.schoolId}
        canEditSensitive={canSensitive}
        isLoading={create.isPending || update.isPending}
        onSubmit={(formData) => {
          const {
            subjects: _subjects,
            batch: _batch,
            classTeacherId: _classTeacherId,
            classTeacherName: _classTeacherName,
            bloodGroup: _bloodGroup,
            allergies: _allergies,
            medications: _medications,
            medicalNotes: _medicalNotes,
            specialNeeds: _specialNeeds,
            ...formRest
          } = formData
          const selectedParent = parents.find((p) => p.id === formRest.parentId)
          const payload: Partial<Student> = {
            ...formRest,
            ...scope,
            studentCode: formData.studentCode || formData.admissionNumber,
            email: formData.email,
            phone: formData.phone || undefined,
            parentId: formData.parentId || undefined,
            parentName: selectedParent
              ? `${selectedParent.firstName} ${selectedParent.lastName}`
              : editing?.parentName,
            enrollmentDate: new Date(formData.enrollmentDate).toISOString(),
            dateOfBirth: formData.dateOfBirth,
            emergencyContacts: formData.emergencyContacts
              ?.filter((contact) => contact.name?.trim() && contact.phone?.trim())
              .map((contact) => ({
                name: contact.name!.trim(),
                phone: contact.phone!.trim(),
                relation: contact.relation?.trim() || undefined,
                email: contact.email?.trim() || undefined,
              })),
          }
          if (!canSensitive) {
            delete (payload as { biometricRef?: string }).biometricRef
            delete (payload as { aadhaarNumber?: string }).aadhaarNumber
          }
          if (editing) {
            update.mutate({ id: editing.id, data: payload }, { onSuccess: () => setFormOpen(false) })
          } else {
            create.mutate(payload as Omit<Student, 'id' | 'createdAt' | 'updatedAt' | 'parentName'>, {
              onSuccess: () => setFormOpen(false),
            })
          }
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title="Remove student?"
        description={`Remove "${deleting?.firstName} ${deleting?.lastName}" from records?`}
        confirmLabel="Remove"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
