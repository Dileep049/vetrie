import { useState, useCallback, useMemo, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  ArrowRight,
  ClipboardList,
  Eye,
  MapPin,
  Pencil,
  Trash2,
  UserPlus,
} from 'lucide-react'
import type { Admission, StageAction } from '@/features/school/types/admission'
import {
  getStageActions,
  normalizeAdmissionStatus,
  STAGE_ACTION_LABELS,
} from '@/features/school/types/admission'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { Link } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import {
  useAdmissions,
  useFamilyDashboard,
  useAdmissionFilterOptions,
  useAdmissionMutations,
} from '@/features/school/hooks/useSchool'
import { schoolService } from '@/features/school/services/schoolService'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { buildAdmissionSearchFields } from '@/constants/searchFieldConfigs'
import { splitApplicantFullName } from '@/features/school/utils/applicantName'
import { AdmissionFormDialog, type EnquiryFormData } from '@/features/school/components/AdmissionFormDialog'
import { StageActionDialog } from '@/features/school/components/StageActionDialog'
import { AdmissionDetailModal } from '@/features/school/components/AdmissionDetailModal'
import { RevertStageDialog } from '@/features/school/components/RevertStageDialog'
import { RegistrationFeeDialog } from '@/features/school/components/RegistrationFeeDialog'
import { ApplicationPreviewDialog } from '@/features/school/components/ApplicationPreviewDialog'
import { DocumentVerificationDialog } from '@/features/school/components/DocumentVerificationDialog'
import { ScheduleAdmissionTestDialog } from '@/features/school/components/ScheduleAdmissionTestDialog'
import { AdmissionStatusBadge } from '@/features/school/components/StatusBadges'
import { WebsiteEnquiryEmbedPanel } from '@/features/school/components/WebsiteEnquiryEmbedPanel'
import { CampusToursPanel } from '@/features/school/components/CampusToursPanel'
import { AssignCampusVisitDialog } from '@/features/school/components/AssignCampusVisitDialog'
import { canAssignCampusTour } from '@/features/school/types/campusTour'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  AdvancedSearch,
  Button, Card, CardContent, DataTable, exportToCsv, RowActionsMenu, DropdownMenuItem,
  ConfirmDialog, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: 'active', label: 'In Progress (until enrolled)' },
  { value: 'all', label: 'All Records' },
  { value: 'enrolled', label: 'Enrolled / Joined' },
  { value: 'enquiry_new', label: 'New Enquiry' },
  { value: 'enquiry_contacted', label: 'Contacted' },
  { value: 'enquiry_interested', label: 'Interested' },
  { value: 'counselling', label: 'Counselling' },
  { value: 'campus_visit', label: 'Campus Visit' },
  { value: 'registration', label: 'Registration Fee' },
  { value: 'application_issued', label: 'Application Issued' },
  { value: 'application_submitted', label: 'Submitted' },
  { value: 'verification', label: 'Verification' },
  { value: 'test_scheduled', label: 'Test Scheduled' },
  { value: 'test_completed', label: 'Test Completed' },
  { value: 'interview_scheduled', label: 'Interview Scheduled' },
  { value: 'interview_completed', label: 'Interview Completed' },
  { value: 'evaluation', label: 'Evaluation' },
  { value: 'offer_sent', label: 'Offer Sent' },
  { value: 'fee_pending', label: 'Fee Payment' },
  { value: 'waitlisted', label: 'Waitlisted' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'closed', label: 'Closed' },
]

const DESTRUCTIVE_ACTIONS = new Set<StageAction>(['reject', 'close'])

export default function AdmissionsPage() {
  const navigate = useNavigate()
  const scope = useTenantScope()
  const { can } = usePermissions()
  const { user } = useAuth()
  const creName = user ? `${user.firstName} ${user.lastName}`.trim() : 'CRE'

  const [page, setPage] = useState(1)
  const [searchBy, setSearchBy] = useState('all')
  const [searchInput, setSearchInput] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('active')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Admission | null>(null)
  const [deleting, setDeleting] = useState<Admission | null>(null)
  const [viewing, setViewing] = useState<Admission | null>(null)
  const [stageTarget, setStageTarget] = useState<Admission | null>(null)
  const [stageAction, setStageAction] = useState<StageAction | null>(null)
  const [pendingStageAction, setPendingStageAction] = useState<{
    admission: Admission
    action: StageAction
  } | null>(null)
  const [revertAdmission, setRevertAdmission] = useState<Admission | null>(null)
  const [campusVisitAdmissions, setCampusVisitAdmissions] = useState<Admission[]>([])
  const [tourRefreshKey, setTourRefreshKey] = useState(0)
  const [regFeeTarget, setRegFeeTarget] = useState<Admission | null>(null)
  const [previewTarget, setPreviewTarget] = useState<Admission | null>(null)
  const [verifyTarget, setVerifyTarget] = useState<Admission | null>(null)
  const [testTarget, setTestTarget] = useState<{ admission: Admission; mode: 'schedule' | 'reschedule' } | null>(null)
  const [stageBusy, setStageBusy] = useState(false)

  const { data: admissionFilterOptions } = useAdmissionFilterOptions(scope)
  const effectiveStatusFilter =
    searchBy === 'status' && appliedSearch && statusFilter === 'active' ? 'all' : statusFilter
  const queryParams = {
    ...scope,
    page,
    limit: 10,
    search: appliedSearch || undefined,
    searchBy: appliedSearch ? searchBy : undefined,
    status: effectiveStatusFilter !== 'all' ? effectiveStatusFilter : undefined,
    sortBy,
    sortOrder,
  }
  const { data, isLoading, isFetching, isError, refetch } = useAdmissions(queryParams)
  const { create, update, remove, enroll } = useAdmissionMutations(scope)

  const { data: familyStatsData } = useFamilyDashboard({ ...scope, limit: 1 })
  const rows = useMemo(() => data?.data ?? [], [data?.data])

  const admissionSearchFields = useMemo(
    () =>
      buildAdmissionSearchFields(
        admissionFilterOptions,
        STATUS_OPTIONS.filter((o) => o.value !== 'all' && o.value !== 'active'),
      ),
    [admissionFilterOptions],
  )

  const activeFilterCount = (appliedSearch ? 1 : 0) + (statusFilter !== 'active' ? 1 : 0)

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
    setStatusFilter('active')
    setPage(1)
  }

  // Keep drawer in sync when record updates
  const viewingId = viewing?.id
  useEffect(() => {
    if (!viewingId || !data?.data) return
    const fresh = data.data.find((r) => r.id === viewingId)
    if (fresh) setViewing(fresh)
  }, [data?.data, viewingId])

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const openStage = (admission: Admission, action: StageAction) => {
    if (action === 'schedule_campus_visit') {
      setCampusVisitAdmissions([admission])
      return
    }
    if (action === 'record_registration_fee' || action === 'confirm_registration_fee') {
      setRegFeeTarget(admission)
      return
    }
    if (action === 'send_application_link') {
      setPreviewTarget(admission)
      return
    }
    if (action === 'verify_data') {
      setVerifyTarget(admission)
      return
    }
    if (action === 'schedule_test') {
      setTestTarget({ admission, mode: 'schedule' })
      return
    }
    if (action === 'reschedule_test') {
      setTestTarget({ admission, mode: 'reschedule' })
      return
    }
    setStageTarget(admission)
    setStageAction(action)
  }

  const requestStageAction = (admission: Admission, action: StageAction) => {
    if (
      action === 'schedule_campus_visit' ||
      action === 'record_registration_fee' ||
      action === 'confirm_registration_fee' ||
      action === 'send_application_link' ||
      action === 'verify_data' ||
      action === 'schedule_test' ||
      action === 'reschedule_test'
    ) {
      openStage(admission, action)
      return
    }
    setPendingStageAction({ admission, action })
  }

  const confirmStageAction = () => {
    if (!pendingStageAction) return
    openStage(pendingStageAction.admission, pendingStageAction.action)
    setPendingStageAction(null)
  }

  const primaryAction = (row: Admission): StageAction | null => getStageActions(row.status)[0] ?? null

  const columns: TableColumn<Admission>[] = [
    {
      id: 'applicant', header: 'Student', sortable: true,
      exportValue: (row) => `${row.applicantFirstName} ${row.applicantLastName} (${row.applicationNumber || row.enquiryId})`,
      cell: (row) => (
        <button
          type="button"
          className="text-left hover:underline"
          onClick={() => setViewing(row)}
        >
          <p className="font-medium text-[var(--color-primary)]">
            {row.applicantFirstName} {row.applicantLastName}
          </p>
          <p className="text-xs text-[var(--color-muted)]">
            {row.applicationNumber || row.enquiryId}
          </p>
        </button>
      ),
    },
    { id: 'applyingForClass', header: 'Class', sortable: true, exportValue: (row) => row.applyingForClass, cell: (row) => row.applyingForClass },
    { id: 'parentName', header: 'Parent', accessorKey: 'parentName', sortable: true },
    { id: 'source', header: 'Source', accessorKey: 'source', cell: (row) => (
      <span className={`capitalize inline-flex items-center rounded-full px-2 py-0.5 text-xs ${
        row.source === 'website'
          ? 'bg-teal-50 text-teal-800'
          : 'bg-slate-100 text-slate-700'
      }`}>
        {String(row.source).replace(/_/g, ' ')}
      </span>
    )},
    {
      id: 'status', header: 'Application Status',
      exportValue: (row) => row.status,
      cell: (row) => <AdmissionStatusBadge status={row.status} />,
    },
    {
      id: 'creAssigned', header: 'CRE',
      exportValue: (row) => row.creAssigned || '—',
      cell: (row) => row.creAssigned || '—',
    },
    { id: 'createdAt', header: 'Created', sortable: true, exportValue: (row) => formatDate(row.createdAt), cell: (row) => formatDate(row.createdAt) },
  ]

  const buildCreatePayload = (formData: EnquiryFormData) => ({
    enquiryId: formData.enquiryId,
    ...splitApplicantFullName(formData.applicantFullName),
    dateOfBirth: new Date(formData.dateOfBirth).toISOString(),
    gender: formData.gender,
    applyingForClass: formData.applyingForClass,
    preferredAcademicYear: formData.preferredAcademicYear || undefined,
    currentCity: formData.currentCity || undefined,
    state: formData.state || undefined,
    country: formData.country || undefined,
    countryCode: formData.countryCode || undefined,
    stateCode: formData.stateCode || undefined,
    cityId: formData.cityId || undefined,
    parentName: formData.parentName,
    parentEmail: formData.parentEmail,
    parentPhone: formData.parentPhone,
    parents: {
      parent1Name: formData.parentName,
      parent1Mobile: formData.parentPhone,
      parent1Email: formData.parentEmail,
      parent1Qualification: formData.parent1Qualification,
      parent1Occupation: formData.parent1Occupation,
      parent2Name: formData.parent2Name,
      parent2Mobile: formData.parent2Mobile,
      parent2Email: formData.parent2Email,
      parent2Qualification: formData.parent2Qualification,
      parent2Occupation: formData.parent2Occupation,
    },
    academicHistory: {
      ...(editing?.academicHistory ?? {}),
      previousSchoolId: formData.previousSchoolId || undefined,
      previousInstitution: formData.notPreviouslyEnrolled
        ? 'Not Previously Enrolled'
        : formData.previousInstitution || undefined,
      previousSchoolLocality: formData.previousSchoolLocality || undefined,
      previousBoard:
        formData.previousBoard === 'Other' && formData.previousBoardOther?.trim()
          ? formData.previousBoardOther.trim()
          : formData.previousBoard || undefined,
      previousBoardOther:
        formData.previousBoard === 'Other'
          ? formData.previousBoardOther?.trim() || undefined
          : undefined,
      notPreviouslyEnrolled: Boolean(formData.notPreviouslyEnrolled),
      previousClassCompleted: formData.notPreviouslyEnrolled
        ? undefined
        : formData.previousClassCompleted?.trim() || undefined,
    },
    status: 'enquiry_new' as const,
    source: formData.source,
    campaignName: formData.campaignName || undefined,
    referralName: formData.referralName || undefined,
    notes: formData.notes || undefined,
    remarks: formData.remarks || undefined,
    creAssigned: editing?.creAssigned || creName,
    counsellorAssigned: editing?.counsellorAssigned || creName,
    ...scope,
  })

  const handleStageConfirm = (patch: Partial<Admission>) => {
    if (!stageTarget || !stageAction) return

    const withCre: Partial<Admission> = {
      ...patch,
      creAssigned: patch.creAssigned || stageTarget.creAssigned || creName,
    }

    const applyLocal = (saved?: Admission) => {
      const next = saved ?? ({ ...stageTarget, ...withCre } as Admission)
      if (viewing?.id === stageTarget.id) setViewing(next)
      setStageTarget(null)
      setStageAction(null)
    }

    if (stageAction === 'confirm_fee' && withCre.feePaymentStatus === 'paid') {
      update.mutate(
        { id: stageTarget.id, data: withCre },
        {
          onSuccess: (saved) => {
            enroll.mutate(
              {
                id: stageTarget.id,
                options: {
                  allocatedClass: withCre.allocatedClass,
                  allocatedSection: withCre.allocatedSection,
                  enrollmentDate: withCre.enrollmentDate,
                },
              },
              {
                onSuccess: (result) => {
                  const enrolledId = result.student.id
                  applyLocal({
                    ...saved,
                    ...withCre,
                    status: 'enrolled',
                    enrolledStudentId: enrolledId,
                  })
                  toast.success('Student enrolled — opening enrollment hub')
                  navigate(`/students/${enrolledId}/enrollment`)
                },
                onError: () => applyLocal(saved),
              },
            )
          },
        },
      )
      return
    }

    if (stageAction === 'record_registration_fee') {
      void schoolService
        .recordRegistrationFee(stageTarget.id, {
          amount: Number(withCre.registrationFeeAmount ?? 0),
          paymentDate: withCre.registrationFeeDate,
          paymentType: withCre.registrationFeeMode,
          reference: withCre.registrationFeeReference,
        })
        .then((saved) => {
          toast.success('Registration fee recorded')
          applyLocal(saved)
          void refetch()
        })
        .catch((err: Error) => toast.error(err.message))
      return
    }

    if (stageAction === 'confirm_registration_fee') {
      const sendEmail = withCre.applicationIssuedVia === 'email'
      void schoolService
        .confirmRegistrationFee(stageTarget.id, {
          amount: Number(withCre.registrationFeeAmount ?? stageTarget.registrationFeeAmount ?? 0),
          paymentDate: withCre.registrationFeeDate,
          paymentType: withCre.registrationFeeMode,
          reference: withCre.registrationFeeReference,
          issueVia: withCre.applicationIssuedVia,
          sendEmail,
        })
        .then(async (result) => {
          if (result.emailSent) toast.success('Fee confirmed and application link emailed')
          else if (result.emailError) toast.error(`Fee confirmed, but email failed: ${result.emailError}`)
          else {
            toast.success('Registration fee confirmed')
            if (result.applicationLink) {
              try {
                await navigator.clipboard.writeText(result.applicationLink)
                toast.success('Application link copied')
              } catch {
                /* ignore */
              }
            }
          }
          applyLocal(result.admission)
          void refetch()
        })
        .catch((err: Error) => toast.error(err.message))
      return
    }

    if (stageAction === 'send_application_link') {
      void schoolService
        .sendApplicationLink(stageTarget.id)
        .then(async (result) => {
          toast.success('Application link emailed')
          if (result.applicationLink) {
            try {
              await navigator.clipboard.writeText(result.applicationLink)
            } catch {
              /* ignore */
            }
          }
          applyLocal(result.admission)
          void refetch()
        })
        .catch((err: Error) => toast.error(err.message))
      return
    }

    if (stageAction === 'cancel_test') {
      const reason = String(withCre.remarks || '').trim()
      if (!reason) {
        toast.error('Cancellation reason is required')
        return
      }
      setStageBusy(true)
      void schoolService
        .cancelAdmissionTest(stageTarget.id, { reason })
        .then((result) => {
          toast.success('Admission test cancelled')
          applyLocal(result.admission)
          void refetch()
        })
        .catch((err: Error) => toast.error(err.message))
        .finally(() => setStageBusy(false))
      return
    }

    if (stageAction === 'record_test_scores') {
      setStageBusy(true)
      void schoolService
        .publishTestResults(stageTarget.id, {
          attendanceStatus: withCre.test?.attendanceStatus,
          totalScore: withCre.test?.totalScore,
          percentage: withCre.test?.percentage,
          resultStatus: withCre.test?.resultStatus,
          test: withCre.test,
        })
        .then((result) => {
          toast.success('Admission test results published')
          applyLocal(result.admission)
          void refetch()
        })
        .catch((err: Error) => toast.error(err.message))
        .finally(() => setStageBusy(false))
      return
    }

    update.mutate(
      { id: stageTarget.id, data: withCre },
      { onSuccess: (saved) => applyLocal(saved) },
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admissions"
        description="CRE workspace — track every student from enquiry through enrollment. Open a student to see status and move to the next stage."
        actions={can('admissions.create') && (
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <UserPlus className="h-4 w-4 mr-2" /> New Enquiry
          </Button>
        )}
      />

      <WebsiteEnquiryEmbedPanel />

      {familyStatsData?.summary && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#CBE0EE] bg-gradient-to-r from-[#F4FAFF] to-white px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-semibold text-[#082B4C]">
              Confirmed Unique Families: <strong className="text-[#008C95]">{familyStatsData.summary.totalUniqueFamilies}</strong>
            </span>
            <span className="text-[#52677D]">
              Pipeline Families: <strong>{familyStatsData.summary.pipelineFamilies}</strong>
            </span>
            <span className="text-[#52677D]">
              Multi-Child Families: <strong>{familyStatsData.summary.multiChildFamilies}</strong>
            </span>
          </div>
          <Link
            to="/parents?tab=families"
            className="font-semibold text-[#008C95] hover:underline"
          >
            Open Family Directory →
          </Link>
        </div>
      )}

      <CampusToursPanel refreshKey={tourRefreshKey} />

      <Card>
        <CardContent className="p-6">
          <DataTable
            data={rows}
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
            exportFilename="admissions"
            onExport={async () => {
              const res = await schoolService.getAdmissions({ ...queryParams, page: 1, limit: 5000, export: true })
              exportToCsv(res.data, columns, 'admissions')
            }}
            activeFilterCount={activeFilterCount}
            advancedSearch={
              <AdvancedSearch
                fields={admissionSearchFields}
                searchBy={searchBy}
                searchValue={searchInput}
                onSearchByChange={handleSearchByChange}
                onSearchValueChange={(val) => {
                  setSearchInput(val)
                  const activeType = admissionSearchFields.find((f) => f.value === searchBy)?.inputType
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
                <SelectTrigger className="w-[180px] h-10 rounded-xl"><SelectValue placeholder="All Status" /></SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
            emptyTitle={activeFilterCount > 0 ? 'No matching records found' : 'No students in pipeline'}
            emptyDescription={
              activeFilterCount > 0
                ? 'Try changing your search field, resetting filters, or switching admission status.'
                : 'Register a new student enquiry. All in-progress applications stay visible here until they join.'
            }
            selectable={can('admissions.update')}
            renderBulkActions={({ selectedIds, clearSelection }) => {
              const selectedRows = rows.filter(
                (r) => selectedIds.includes(r.id) && canAssignCampusTour(normalizeAdmissionStatus(r.status)),
              )
              if (selectedRows.length === 0) return null
              return (
                <Button
                  size="sm"
                  onClick={() => {
                    setCampusVisitAdmissions(selectedRows)
                    clearSelection()
                  }}
                >
                  <MapPin className="h-4 w-4 mr-1" />
                  Campus Visit ({selectedRows.length})
                </Button>
              )
            }}
            renderMobileCard={(row) => {
              const action = primaryAction(row)
              return (
                <div className="space-y-3">
                  <button type="button" className="flex w-full items-start justify-between text-left" onClick={() => setViewing(row)}>
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary)]/10">
                        <ClipboardList className="h-5 w-5 text-[var(--color-primary)]" />
                      </div>
                      <div>
                        <p className="font-semibold text-[var(--color-primary)]">
                          {row.applicantFirstName} {row.applicantLastName}
                        </p>
                        <p className="text-xs text-[var(--color-muted)]">
                          Class {row.applyingForClass} · {row.applicationNumber || row.enquiryId}
                        </p>
                      </div>
                    </div>
                    <AdmissionStatusBadge status={row.status} />
                  </button>
                  <p className="text-sm text-[var(--color-muted)]">Parent: {row.parentName}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => setViewing(row)}>
                      <Eye className="h-3.5 w-3.5 mr-1" /> Open
                    </Button>
                    {can('admissions.update') && action && (
                      <Button size="sm" onClick={() => requestStageAction(row, action)}>
                        <ArrowRight className="h-3.5 w-3.5 mr-1" />
                        {STAGE_ACTION_LABELS[action]}
                      </Button>
                    )}
                  </div>
                </div>
              )
            }}
            rowActions={(row) => {
              const actions = getStageActions(row.status)
              return (
                <RowActionsMenu>
                  <DropdownMenuItem onClick={() => setViewing(row)}>
                    <Eye className="mr-2 h-4 w-4" /> Open Student
                  </DropdownMenuItem>
                  {can('admissions.update') && canAssignCampusTour(normalizeAdmissionStatus(row.status)) && (
                    <DropdownMenuItem onClick={() => setCampusVisitAdmissions([row])}>
                      <MapPin className="mr-2 h-4 w-4" /> Campus Visit
                    </DropdownMenuItem>
                  )}
                  {can('admissions.update') && actions.filter((a) => a !== 'schedule_campus_visit').map((a) => (
                    <DropdownMenuItem
                      key={a}
                      className={a === 'reject' || a === 'close' ? 'text-[var(--color-danger)]' : undefined}
                      onClick={() => requestStageAction(row, a)}
                    >
                      {STAGE_ACTION_LABELS[a]}
                    </DropdownMenuItem>
                  ))}
                  {can('admissions.update') && (
                    <DropdownMenuItem onClick={() => { setEditing(row); setFormOpen(true) }}>
                      <Pencil className="mr-2 h-4 w-4" /> Edit Details
                    </DropdownMenuItem>
                  )}
                  {can('admissions.delete') && (
                    <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => setDeleting(row)}>
                      <Trash2 className="mr-2 h-4 w-4" /> Delete
                    </DropdownMenuItem>
                  )}
                </RowActionsMenu>
              )
            }}
          />
        </CardContent>
      </Card>

      <AdmissionDetailModal
        admission={viewing}
        open={!!viewing}
        onClose={() => setViewing(null)}
        canUpdate={can('admissions.update')}
        onEdit={(adm) => {
          setViewing(null)
          setEditing(adm)
          setFormOpen(true)
        }}
        onStageAction={(adm, action) => {
          requestStageAction(adm, action)
        }}
        onRevertStage={(adm) => setRevertAdmission(adm)}
      />

      <AdmissionFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        admission={editing}
        tenantId={scope.tenantId}
        schoolId={scope.schoolId}
        isLoading={create.isPending || update.isPending}
        onSubmit={(formData) => {
          if (editing) {
            update.mutate(
              {
                id: editing.id,
                data: {
                  ...buildCreatePayload(formData),
                  status: normalizeAdmissionStatus(editing.status),
                  creAssigned: editing.creAssigned || creName,
                },
              },
              { onSuccess: () => setFormOpen(false) },
            )
          } else {
            create.mutate(buildCreatePayload(formData) as Omit<Admission, 'id' | 'createdAt' | 'updatedAt'>, {
              onSuccess: () => setFormOpen(false),
            })
          }
        }}
      />

      <StageActionDialog
        open={!!stageAction && !!stageTarget}
        onOpenChange={(o) => { if (!o && !stageBusy) { setStageAction(null); setStageTarget(null) } }}
        admission={stageTarget}
        action={stageAction}
        defaultCreName={creName}
        isLoading={update.isPending || enroll.isPending || stageBusy}
        onConfirm={handleStageConfirm}
      />

      <RegistrationFeeDialog
        open={!!regFeeTarget}
        onOpenChange={(open) => { if (!open) setRegFeeTarget(null) }}
        admission={regFeeTarget}
        onSaved={(updated) => {
          if (viewing?.id === updated.id) setViewing(updated)
          void refetch()
        }}
      />

      <ApplicationPreviewDialog
        open={!!previewTarget}
        onOpenChange={(open) => { if (!open) setPreviewTarget(null) }}
        admission={previewTarget}
        onSent={(updated) => {
          if (viewing?.id === updated.id) setViewing(updated)
          void refetch()
        }}
      />

      <DocumentVerificationDialog
        open={!!verifyTarget}
        onOpenChange={(open) => { if (!open) setVerifyTarget(null) }}
        admission={verifyTarget}
        onVerified={(updated) => {
          if (viewing?.id === updated.id) setViewing(updated)
          void refetch()
        }}
      />

      <ScheduleAdmissionTestDialog
        open={!!testTarget}
        onOpenChange={(open) => { if (!open) setTestTarget(null) }}
        admission={testTarget?.admission ?? null}
        mode={testTarget?.mode ?? 'schedule'}
        onScheduled={(updated) => {
          if (viewing?.id === updated.id) setViewing(updated)
          void refetch()
        }}
        onScheduleInterviewFallback={() => {
          if (!testTarget) return
          setStageTarget(testTarget.admission)
          setStageAction('skip_test_to_interview')
        }}
      />

      <RevertStageDialog
        open={!!revertAdmission}
        onOpenChange={(open) => { if (!open) setRevertAdmission(null) }}
        admission={revertAdmission}
        isLoading={update.isPending}
        onConfirm={(patch) => {
          if (!revertAdmission) return
          update.mutate(
            { id: revertAdmission.id, data: patch },
            {
              onSuccess: (saved) => {
                if (viewing?.id === revertAdmission.id) setViewing(saved)
                setRevertAdmission(null)
              },
            },
          )
        }}
      />

      <ConfirmDialog
        open={!!pendingStageAction}
        onOpenChange={(open) => { if (!open) setPendingStageAction(null) }}
        title="Confirm stage action"
        description={
          pendingStageAction
            ? `Proceed with "${STAGE_ACTION_LABELS[pendingStageAction.action]}" for ${pendingStageAction.admission.applicantFirstName} ${pendingStageAction.admission.applicantLastName}?`
            : undefined
        }
        confirmLabel="Continue"
        variant={
          pendingStageAction && DESTRUCTIVE_ACTIONS.has(pendingStageAction.action)
            ? 'destructive'
            : 'default'
        }
        onConfirm={confirmStageAction}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title="Delete enquiry?"
        description={`Delete record for "${deleting?.applicantFirstName} ${deleting?.applicantLastName}"?`}
        confirmLabel="Delete"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />

      <AssignCampusVisitDialog
        open={campusVisitAdmissions.length > 0}
        onOpenChange={(open) => { if (!open) setCampusVisitAdmissions([]) }}
        admissions={campusVisitAdmissions}
        onDone={() => {
          setCampusVisitAdmissions([])
          setTourRefreshKey((k) => k + 1)
          void refetch()
        }}
      />
    </div>
  )
}
