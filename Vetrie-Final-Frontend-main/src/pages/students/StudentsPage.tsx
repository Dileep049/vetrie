import { useState, useCallback, useEffect, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Eye, Pencil, UserPlus } from 'lucide-react'
import type {
  RegistrationSourcePayload,
  Student,
  StudentRegistrationPayload,
} from '@/features/school/types/student'
import type { Admission } from '@/features/school/types/admission'
import type { Parent } from '@/features/school/types/parent'
import { canViewStudentSensitive } from '@/features/school/types/student'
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
import {
  schoolService,
  type StudentMatchCheckResult,
} from '@/features/school/services/schoolService'
import { ApiError } from '@/lib/http'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import {
  buildStudentSearchFields,
  buildStudentStatusOptions,
} from '@/constants/searchFieldConfigs'
import { StudentFormDialog, type StudentFormData } from '@/features/school/components/StudentFormDialog'
import {
  toStudentParentInputs,
  type StudentParentDraft,
} from '@/features/school/utils/studentParentUtils'
import { StudentRegistrationChooserDialog } from '@/features/school/components/StudentRegistrationChooserDialog'
import { EnquiryPickerDialog } from '@/features/school/components/EnquiryPickerDialog'
import { AdmissionPickerDialog } from '@/features/school/components/AdmissionPickerDialog'
import { ExistingEnquiryMatchDialog } from '@/features/school/components/ExistingEnquiryMatchDialog'
import { StudentStatusBadge } from '@/features/school/components/StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  AdvancedSearch,
  Button, Card, CardContent, DataTable, exportToCsv, TableRowActions,
  ConfirmDialog, UserAvatar,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

export default function StudentsPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const scope = useTenantScope()
  const { user } = useAuth()
  const { can } = usePermissions()
  const [page, setPage] = useState(1)
  const [searchBy, setSearchBy] = useState('all')
  const [searchInput, setSearchInput] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [formOpen, setFormOpen] = useState(false)
  const [chooserOpen, setChooserOpen] = useState(false)
  const [enquiryPickerOpen, setEnquiryPickerOpen] = useState(false)
  const [admissionPickerOpen, setAdmissionPickerOpen] = useState(false)
  const [draftKey, setDraftKey] = useState(0)
  const [initialValues, setInitialValues] = useState<Partial<StudentFormData> | undefined>()
  const [initialParents, setInitialParents] = useState<StudentParentDraft[] | undefined>()
  const [registrationSource, setRegistrationSource] = useState<RegistrationSourcePayload | undefined>()
  const [importedAdmission, setImportedAdmission] = useState<Admission | null>(null)
  const [prefillBanner, setPrefillBanner] = useState<string | null>(null)
  const [checkingMatches, setCheckingMatches] = useState(false)
  const [matchResult, setMatchResult] = useState<StudentMatchCheckResult | null>(null)
  const [pendingDirectPayload, setPendingDirectPayload] = useState<StudentRegistrationPayload | null>(null)
  const [editing, setEditing] = useState<Student | null>(null)
  const [deleting, setDeleting] = useState<Student | null>(null)
  const [forceDeletePrompt, setForceDeletePrompt] = useState<Student | null>(null)

  const openStudent = useCallback((id: string) => {
    navigate(`/students/${id}/profile`)
  }, [navigate])

  const { data: filterOptions } = useStudentFilterOptions(scope)
  const queryParams = {
    ...scope,
    page,
    limit: 10,
    search: appliedSearch || undefined,
    searchBy: appliedSearch ? searchBy : undefined,
    status: statusFilter !== 'all' ? statusFilter : undefined,
    sortBy,
    sortOrder,
  }
  const { data, isLoading, isFetching, isError, refetch } = useStudents(queryParams)
  const { data: parents = [] } = useAllParents(scope)
  const { create, update, remove } = useStudentMutations()

  useEffect(() => {
    const action = searchParams.get('action')
    const linkedParentId = searchParams.get('parentId')
    if (action !== 'new' && !linkedParentId) return
    const matchedParent = linkedParentId ? parents.find((p) => p.id === linkedParentId) : undefined
    if (linkedParentId && !matchedParent && parents.length === 0) return

    setEditing(null)
    setImportedAdmission(null)
    setRegistrationSource({ mode: 'direct' })
    setInitialValues(undefined)
    if (matchedParent) {
      setInitialParents([
        {
          key: `param-${matchedParent.id}`,
          parentId: matchedParent.id,
          existingParent: matchedParent,
          relationship: matchedParent.relation || 'guardian',
          isPrimary: true,
        },
      ])
      setPrefillBanner(`Pre-linked Parent: ${matchedParent.firstName} ${matchedParent.lastName} (${matchedParent.phone})`)
    } else {
      setInitialParents([])
      setPrefillBanner(null)
    }
    setDraftKey((k) => k + 1)
    setFormOpen(true)

    const next = new URLSearchParams(searchParams)
    next.delete('action')
    next.delete('parentId')
    setSearchParams(next, { replace: true })
  }, [searchParams, parents, setSearchParams])

  const statusSelectOptions = useMemo(
    () => buildStudentStatusOptions(filterOptions),
    [filterOptions],
  )

  const studentSearchFields = useMemo(
    () => buildStudentSearchFields(filterOptions),
    [filterOptions],
  )

  const activeFilterCount = (appliedSearch ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0)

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
      exportValue: (row) => `${row.firstName} ${row.lastName} (${row.studentCode || row.admissionNumber})`,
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
    { id: 'class', header: 'Class', sortable: true, exportValue: (row) => `${row.class}-${row.section}`, cell: (row) => `${row.class}-${row.section}` },
    { id: 'parentName', header: 'Parent', accessorKey: 'parentName', sortable: true },
    { id: 'status', header: 'Status', exportValue: (row) => row.status, cell: (row) => <StudentStatusBadge status={row.status} /> },
    { id: 'enrollmentDate', header: 'Enrolled', sortable: true, exportValue: (row) => formatDate(row.enrollmentDate), cell: (row) => formatDate(row.enrollmentDate) },
  ]

  const handleExport = async () => {
    const res = await schoolService.getStudents({ ...queryParams, page: 1, limit: 5000, export: true })
    exportToCsv(res.data, columns, 'students')
  }

  const openFromSource = (adm: Admission, mode: 'enquiry' | 'admission') => {
    const klass = String(adm.allocatedClass || adm.applyingForClass || '1')
    const section = String(adm.allocatedSection || 'A')
    const matchedParent = parents.find(
      (p) =>
        (adm.parentPhone && p.phone.replace(/\D/g, '') === adm.parentPhone.replace(/\D/g, '')) ||
        (adm.parentEmail && p.email.toLowerCase() === adm.parentEmail.toLowerCase()),
    )

    const parentParts = String(adm.parentName || '').trim().split(/\s+/).filter(Boolean)
    const pFirst = parentParts[0] || ''
    const pLast = parentParts.slice(1).join(' ')
    const rawRel = String(adm.parents?.guardianRelationship || '').toLowerCase()
    const relationVal = (['father', 'mother', 'guardian', 'other'].includes(rawRel)
      ? rawRel
      : 'guardian') as Parent['relation']

    const derivedParents: StudentParentDraft[] = matchedParent
      ? [
          {
            key: `existing-${matchedParent.id}`,
            parentId: matchedParent.id,
            existingParent: matchedParent,
            relationship: relationVal,
            isPrimary: true,
          },
        ]
      : adm.parentName && adm.parentPhone
        ? [
            {
              key: `prefill-${adm.id}`,
              relationship: relationVal,
              isPrimary: true,
              newParent: {
                firstName: pFirst || adm.parentName,
                lastName: pLast,
                fullName: adm.parentName,
                phone: adm.parentPhone,
                email: adm.parentEmail || '',
                occupation: adm.parents?.parent1Occupation || '',
                address: adm.currentAddress || adm.address || '',
                city: adm.currentCity || adm.city || '',
                state: adm.state || '',
                pincode: adm.pincode || '',
                emergencyContact: adm.parents?.guardianMobile || adm.parentPhone,
              },
            },
          ]
        : []

    setEditing(null)
    setImportedAdmission(adm)
    setRegistrationSource({
      mode,
      admissionId: adm.id,
      linkedEnquiryId: adm.enquiryId || adm.id,
    })
    setInitialParents(derivedParents)
    setInitialValues({
      firstName: adm.applicantFirstName || '',
      lastName: adm.applicantLastName || '',
      admissionNumber:
        mode === 'admission' && adm.enrollmentNumber
          ? adm.enrollmentNumber
          : `ADM-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
      studentCode:
        mode === 'admission' && adm.enrollmentNumber ? adm.enrollmentNumber : '',
      rollNumber: `${klass}-${section}-${String(Date.now()).slice(-2)}`,
      email:
        typeof adm.applicationFormData?.studentEmail === 'string'
          ? adm.applicationFormData.studentEmail
          : '',
      phone: adm.parentPhone || '',
      dateOfBirth: adm.dateOfBirth ? String(adm.dateOfBirth).split('T')[0] : '',
      gender: (adm.gender as StudentFormData['gender']) || 'male',
      nationality: adm.nationality || '',
      class: klass,
      section,
      academicYear: adm.preferredAcademicYear || '2026-2027',
      address: adm.currentAddress || adm.address || '',
      city: adm.currentCity || adm.city || 'Bangalore',
      state: adm.state || 'Karnataka',
      pincode: adm.pincode || '',
      photographUrl:
        typeof adm.applicationFormData?.photographUrl === 'string'
          ? adm.applicationFormData.photographUrl
          : '',
      aadhaarNumber: adm.aadhaarNumber || '',
      hostelRequired: Boolean(adm.hostelRequired),
      transportRequired: Boolean(adm.transportRequired),
      enrollmentDate: new Date().toISOString().split('T')[0],
    })
    setPrefillBanner(
      mode === 'enquiry'
        ? `Prefilled from Enquiry ${adm.enquiryId || adm.id} — enquiry converts once registration is saved.`
        : `Imported from Admission ${adm.applicationNumber || adm.enrollmentNumber || adm.id} — documents & enquiry history preserved.`,
    )
    setDraftKey((k) => k + 1)
    setFormOpen(true)
  }

  const startDirectRegistration = () => {
    setEditing(null)
    setImportedAdmission(null)
    setRegistrationSource({ mode: 'direct' })
    setInitialValues(undefined)
    setInitialParents([])
    setPrefillBanner('Direct Registration Mode — existing enquiry matches will be checked before saving.')
    setDraftKey((k) => k + 1)
    setFormOpen(true)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Manager"
        description="Centralized student profiles, academics, and timeline."
        actions={can('student.create') && (
          <Button onClick={() => setChooserOpen(true)}>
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
            page={page}
            totalPages={data?.meta.totalPages ?? 1}
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="students"
            onExport={handleExport}
            activeFilterCount={activeFilterCount}
            advancedSearch={
              <AdvancedSearch
                fields={studentSearchFields}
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
                onSearch={() => {
                  setAppliedSearch(searchInput.trim())
                  setPage(1)
                }}
                onReset={handleReset}
                isFetching={isFetching}
              />
            }
            toolbar={
              <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1) }}>
                <SelectTrigger className="w-[140px] h-10 rounded-xl"><SelectValue placeholder="All Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  {statusSelectOptions.map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
            emptyTitle={activeFilterCount > 0 ? 'No matching records found' : 'No students found'}
            emptyDescription={
              activeFilterCount > 0
                ? 'Try changing your search field, resetting filters, or adjusting status criteria.'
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

      <StudentRegistrationChooserDialog
        open={chooserOpen}
        onOpenChange={setChooserOpen}
        onSelectMode={(mode) => {
          if (mode === 'enquiry') setEnquiryPickerOpen(true)
          else if (mode === 'admission') setAdmissionPickerOpen(true)
          else startDirectRegistration()
        }}
      />

      <EnquiryPickerDialog
        open={enquiryPickerOpen}
        onOpenChange={setEnquiryPickerOpen}
        tenantId={scope.tenantId}
        schoolId={scope.schoolId}
        onSelect={(adm) => openFromSource(adm, 'enquiry')}
      />

      <AdmissionPickerDialog
        open={admissionPickerOpen}
        onOpenChange={setAdmissionPickerOpen}
        tenantId={scope.tenantId}
        schoolId={scope.schoolId}
        onSelect={(adm) => openFromSource(adm, 'admission')}
      />

      <StudentFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        student={editing}
        parents={parents}
        tenantId={scope.tenantId}
        schoolId={scope.schoolId}
        canEditSensitive={canSensitive}
        initialValues={initialValues}
        initialParents={initialParents}
        registrationSource={registrationSource}
        prefillBanner={prefillBanner}
        draftKey={draftKey}
        isLoading={create.isPending || update.isPending || checkingMatches}
        onSubmit={async (formData, linkedParents) => {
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
          const primaryDraft = linkedParents.find((p) => p.isPrimary) ?? linkedParents[0]
          const primaryName = primaryDraft?.existingParent
            ? `${primaryDraft.existingParent.firstName ?? ''} ${primaryDraft.existingParent.lastName ?? ''}`.trim()
            : primaryDraft?.newParent?.fullName
          const primaryPhone =
            primaryDraft?.existingParent?.phone || primaryDraft?.newParent?.phone || ''
          const primaryEmail =
            primaryDraft?.existingParent?.email || primaryDraft?.newParent?.email || ''

          const payload: StudentRegistrationPayload = {
            ...formRest,
            ...scope,
            studentCode: formData.studentCode || formData.admissionNumber,
            email: formData.email,
            phone: formData.phone || undefined,
            parentId: primaryDraft?.parentId || formRest.parentId || undefined,
            guardianName: primaryName || formRest.guardianName,
            guardianPhone: primaryPhone || formRest.guardianPhone,
            guardianRelation: primaryDraft?.relationship || formRest.guardianRelation,
            enrollmentDate: new Date(formData.enrollmentDate).toISOString(),
            dateOfBirth: formData.dateOfBirth,
            parents: toStudentParentInputs(linkedParents),
            registrationSource: editing
              ? undefined
              : registrationSource ?? { mode: 'direct' },
            admissionId:
              !editing && importedAdmission ? importedAdmission.id : undefined,
            enquiryId:
              !editing && importedAdmission
                ? importedAdmission.enquiryId || importedAdmission.id
                : undefined,
            applicationNumber:
              !editing && importedAdmission
                ? importedAdmission.applicationNumber
                : undefined,
            ...( !editing && importedAdmission
              ? {
                  country: importedAdmission.country,
                  countryCode: importedAdmission.countryCode,
                  stateCode: importedAdmission.stateCode,
                  cityId: importedAdmission.cityId,
                  academicHistory: importedAdmission.academicHistory,
                }
              : {} ),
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
            return
          }

          if ((registrationSource?.mode ?? 'direct') === 'direct') {
            try {
              setCheckingMatches(true)
              const matches = await schoolService.checkStudentRegistrationMatches({
                ...scope,
                firstName: formData.firstName,
                lastName: formData.lastName,
                dateOfBirth: formData.dateOfBirth,
                admissionNumber: formData.admissionNumber,
                email: formData.email,
                phone: formData.phone,
                parentPhone: primaryPhone,
                parentEmail: primaryEmail,
                parentName: primaryName,
              })
              if (matches.studentMatches.length > 0 || matches.enquiryMatches.length > 0) {
                setPendingDirectPayload(payload)
                setMatchResult(matches)
                return
              }
            } catch {
              // Proceed to backend creation, which also enforces duplicate protection
            } finally {
              setCheckingMatches(false)
            }
          }

          create.mutate(payload, {
            onSuccess: () => setFormOpen(false),
          })
        }}
      />

      <ExistingEnquiryMatchDialog
        open={Boolean(matchResult)}
        onOpenChange={(open) => {
          if (!open) {
            setMatchResult(null)
            setPendingDirectPayload(null)
          }
        }}
        studentMatches={matchResult?.studentMatches ?? []}
        enquiryMatches={matchResult?.enquiryMatches ?? []}
        isSubmitting={create.isPending}
        onLinkEnquiry={(adm) => {
          if (!pendingDirectPayload) return
          create.mutate(
            {
              ...pendingDirectPayload,
              registrationSource: {
                mode: 'enquiry',
                admissionId: adm.id,
                linkedEnquiryId: adm.enquiryId || adm.id,
              },
              admissionId: adm.id,
              enquiryId: adm.enquiryId || adm.id,
            },
            {
              onSuccess: () => {
                setMatchResult(null)
                setPendingDirectPayload(null)
                setFormOpen(false)
              },
            },
          )
        }}
        onContinueAsNew={() => {
          if (!pendingDirectPayload) return
          create.mutate(pendingDirectPayload, {
            onSuccess: () => {
              setMatchResult(null)
              setPendingDirectPayload(null)
              setFormOpen(false)
            },
          })
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title="Remove student?"
        description={`Remove "${deleting?.firstName} ${deleting?.lastName}" from records? Linked parent records prevent accidental deletion unless confirmed.`}
        confirmLabel="Remove"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => setDeleting(null),
            onError: (err) => {
              if (err instanceof ApiError && (err.code === 'LINKED_RECORD_EXISTS' || err.statusCode === 409)) {
                const target = deleting
                setDeleting(null)
                setForceDeletePrompt(target)
              }
            },
          })
        }
      />

      <ConfirmDialog
        open={!!forceDeletePrompt}
        onOpenChange={() => setForceDeletePrompt(null)}
        title="Student has linked parent record(s)"
        description={`"${forceDeletePrompt?.firstName} ${forceDeletePrompt?.lastName}" is currently linked to parent/guardian records. Unlink those relationships and remove the student anyway?`}
        confirmLabel="Unlink & Remove Student"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() =>
          forceDeletePrompt &&
          remove.mutate(
            { id: forceDeletePrompt.id, force: true },
            { onSuccess: () => setForceDeletePrompt(null) },
          )
        }
      />
    </div>
  )
}
