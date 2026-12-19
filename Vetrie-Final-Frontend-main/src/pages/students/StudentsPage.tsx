import { useState, useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BadgeCheck,
  Calendar,
  Eye,
  FileText,
  GraduationCap,
  Hash,
  Layers,
  Mail,
  Pencil,
  Phone,
  Search,
  ShieldCheck,
  User,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import type { Student } from '@/features/school/types/student'
import { canViewStudentSensitive, STUDENT_STATUS_LABELS } from '@/features/school/types/student'
import type { TableColumn } from '@/types/common'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import {
  useStudents,
  useStudentFilterOptions,
  useStudentMutations,
  useAllParents,
} from '@/features/school/hooks/useSchool'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import {
  AdvancedSearchFilters,
  type SearchFieldConfig,
} from '@/features/school/components/AdvancedSearchFilters'
import { StudentFormDialog } from '@/features/school/components/StudentFormDialog'
import { StudentStatusBadge } from '@/features/school/components/StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button, Card, CardContent, DataTable, TableRowActions,
  ConfirmDialog, UserAvatar,
} from '@/components/ui'

export default function StudentsPage() {
  const navigate = useNavigate()
  const scope = useTenantScope()
  const { user } = useAuth()
  const { can } = usePermissions()
  const [page, setPage] = useState(1)
  const [searchBy, setSearchBy] = useState('all')
  const [searchInput, setSearchInput] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [classFilter, setClassFilter] = useState('all')
  const [sectionFilter, setSectionFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Student | null>(null)
  const [deleting, setDeleting] = useState<Student | null>(null)

  const openStudent = useCallback((id: string) => {
    navigate(`/students/${id}/profile`)
  }, [navigate])

  const { data: filterOptions } = useStudentFilterOptions(scope)
  const { data, isLoading, isFetching, isError, refetch } = useStudents({
    ...scope,
    page,
    limit: 10,
    search: appliedSearch || undefined,
    searchBy: appliedSearch ? searchBy : undefined,
    class: classFilter !== 'all' ? classFilter : undefined,
    section: sectionFilter !== 'all' ? sectionFilter : undefined,
    status: statusFilter !== 'all' ? statusFilter : undefined,
    sortBy,
    sortOrder,
  })
  const { data: parents = [] } = useAllParents(scope)
  const { create, update, remove } = useStudentMutations()

  const statusSelectOptions = useMemo(() => {
    const keys = new Set<string>([
      ...Object.keys(STUDENT_STATUS_LABELS),
      ...(filterOptions?.statuses ?? []),
    ])
    return [...keys].map((s) => ({
      value: s,
      label: STUDENT_STATUS_LABELS[s as keyof typeof STUDENT_STATUS_LABELS] ?? s,
    }))
  }, [filterOptions?.statuses])

  const genderSelectOptions = useMemo(() => {
    const list = filterOptions?.genders?.length ? filterOptions.genders : ['male', 'female', 'other']
    return list.map((g) => ({ value: g, label: g.charAt(0).toUpperCase() + g.slice(1) }))
  }, [filterOptions?.genders])

  const studentSearchFields = useMemo<SearchFieldConfig[]>(
    () => [
      { value: 'all', label: 'All Fields', placeholder: 'Search by name, code, roll no., email, parent...', icon: Search, inputType: 'text' },
      { value: 'studentName', label: 'Student Name', placeholder: 'Enter Student Name', icon: User, inputType: 'text' },
      { value: 'studentCode', label: 'Student ID / Code', placeholder: 'Enter Student ID / Code', icon: BadgeCheck, inputType: 'text' },
      { value: 'admissionNumber', label: 'Admission Number', placeholder: 'Enter Admission Number', icon: FileText, inputType: 'text' },
      { value: 'rollNumber', label: 'Roll Number', placeholder: 'Enter Roll Number', icon: Hash, inputType: 'text' },
      { value: 'class', label: 'Class', placeholder: 'Enter Class (e.g. 10)', icon: GraduationCap, inputType: 'text' },
      { value: 'section', label: 'Section', placeholder: 'Enter Section (e.g. A)', icon: Layers, inputType: 'text' },
      { value: 'parentName', label: 'Parent Name', placeholder: 'Enter Parent Name', icon: Users, inputType: 'text' },
      { value: 'phone', label: 'Mobile Number', placeholder: 'Enter Mobile Number', icon: Phone, inputType: 'tel' },
      { value: 'email', label: 'Email Address', placeholder: 'Enter Email Address', icon: Mail, inputType: 'email' },
      { value: 'gender', label: 'Gender', placeholder: 'Select Gender', icon: UserCheck, inputType: 'select', selectOptions: genderSelectOptions },
      { value: 'enrollmentDate', label: 'Enrollment Date', placeholder: 'Select Enrollment Date', icon: Calendar, inputType: 'date' },
      { value: 'status', label: 'Status', placeholder: 'Select Status', icon: ShieldCheck, inputType: 'select', selectOptions: statusSelectOptions },
    ],
    [genderSelectOptions, statusSelectOptions],
  )

  const availableSections = useMemo(() => {
    if (classFilter !== 'all' && filterOptions?.classSections?.[classFilter]) {
      return filterOptions.classSections[classFilter]
    }
    return filterOptions?.sections ?? []
  }, [classFilter, filterOptions])

  const activeFilterCount =
    (appliedSearch ? 1 : 0) +
    (classFilter !== 'all' ? 1 : 0) +
    (sectionFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0)

  const handleSearchByChange = (nextBy: string) => {
    const prevType = studentSearchFields.find((f) => f.value === searchBy)?.inputType
    const nextType = studentSearchFields.find((f) => f.value === nextBy)?.inputType
    setSearchBy(nextBy)
    if (prevType !== nextType || nextType === 'select') {
      setSearchInput('')
      setAppliedSearch('')
      setPage(1)
    }
  }

  const handleClearFilters = () => {
    setSearchBy('all')
    setSearchInput('')
    setAppliedSearch('')
    setClassFilter('all')
    setSectionFilter('all')
    setStatusFilter('all')
    setPage(1)
  }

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

      <AdvancedSearchFilters
        searchFields={studentSearchFields}
        searchBy={searchBy}
        searchValue={searchInput}
        onSearchByChange={handleSearchByChange}
        onSearchValueChange={(val) => {
          setSearchInput(val)
          const activeType = studentSearchFields.find((f) => f.value === searchBy)?.inputType
          if (activeType === 'select' || activeType === 'date' || val === '') {
            setAppliedSearch(val)
            setPage(1)
          }
        }}
        filters={[
          {
            key: 'class',
            label: 'Class',
            allLabel: 'All Classes',
            value: classFilter,
            options: (filterOptions?.classes ?? []).map((c) => ({ value: c, label: `Class ${c}` })),
            onChange: (nextClass) => {
              setClassFilter(nextClass)
              if (
                nextClass !== 'all' &&
                sectionFilter !== 'all' &&
                !(filterOptions?.classSections?.[nextClass] ?? []).includes(sectionFilter)
              ) {
                setSectionFilter('all')
              }
              setPage(1)
            },
          },
          {
            key: 'section',
            label: 'Section',
            allLabel: 'All Sections',
            value: sectionFilter,
            options: availableSections.map((s) => ({ value: s, label: `Section ${s}` })),
            onChange: (nextSec) => {
              setSectionFilter(nextSec)
              setPage(1)
            },
          },
          {
            key: 'status',
            label: 'Status',
            allLabel: 'All Status',
            value: statusFilter,
            options: statusSelectOptions,
            onChange: (nextStatus) => {
              setStatusFilter(nextStatus)
              setPage(1)
            },
          },
        ]}
        onSubmit={() => {
          setAppliedSearch(searchInput.trim())
          setPage(1)
        }}
        onClear={handleClearFilters}
        isFetching={isFetching}
        totalRecords={data?.meta.total}
        activeFilterCount={activeFilterCount}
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
            exportFilename="students"
            emptyTitle={activeFilterCount > 0 ? 'No matching students found' : 'No students found'}
            emptyDescription={
              activeFilterCount > 0
                ? 'Try changing your search field, clearing filters, or adjusting class/section criteria.'
                : 'Add students or enroll from admissions.'
            }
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
              <TableRowActions
                viewLabel="View student profile"
                editLabel="Edit student"
                deleteLabel="Delete student"
                onView={() => openStudent(row.id)}
                onEdit={can('student.update') ? () => { setEditing(row); setFormOpen(true) } : undefined}
                onDelete={can('student.delete') ? () => setDeleting(row) : undefined}
              />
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
