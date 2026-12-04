import { useState, useCallback, useMemo, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ClipboardList, UserPlus, Pencil, Trash2, ArrowRight, Eye, MapPin } from 'lucide-react'
import type { Admission, StageAction } from '@/features/school/types/admission'
import {
  getStageActions,
  normalizeAdmissionStatus,
  STAGE_ACTION_LABELS,
} from '@/features/school/types/admission'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useAdmissions, useAdmissionMutations } from '@/features/school/hooks/useSchool'
import { schoolService } from '@/features/school/services/schoolService'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { AdmissionFormDialog, splitApplicantFullName, type EnquiryFormData } from '@/features/school/components/AdmissionFormDialog'
import { StageActionDialog } from '@/features/school/components/StageActionDialog'
import { AdmissionDetailModal } from '@/features/school/components/AdmissionDetailModal'
import { RevertStageDialog } from '@/features/school/components/RevertStageDialog'
import { AdmissionStatusBadge } from '@/features/school/components/StatusBadges'
import { WebsiteEnquiryEmbedPanel } from '@/features/school/components/WebsiteEnquiryEmbedPanel'
import { CampusToursPanel } from '@/features/school/components/CampusToursPanel'
import { AssignCampusVisitDialog } from '@/features/school/components/AssignCampusVisitDialog'
import { canAssignCampusTour } from '@/features/school/types/campusTour'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button, Card, CardContent, DataTable, RowActionsMenu, DropdownMenuItem,
  ConfirmDialog,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

/** Stages still in CRE funnel (until student has joined / enrolled) */
const ACTIVE_STATUSES = new Set([
  'enquiry_new', 'enquiry_contacted', 'enquiry_interested',
  'counselling', 'campus_visit', 'registration',
  'application_issued', 'application_submitted', 'verification',
  'test_scheduled', 'test_completed',
  'interview_scheduled', 'interview_completed',
  'evaluation', 'offer_sent', 'fee_pending', 'waitlisted',
  'pending', 'under_review', 'approved',
])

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
  const [search, setSearch] = useState('')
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

  const apiStatus =
    statusFilter === 'active' || statusFilter === 'all'
      ? undefined
      : statusFilter

  const { data, isLoading, isError, refetch } = useAdmissions({
    ...scope,
    page,
    limit: statusFilter === 'active' || statusFilter === 'all' ? 50 : 10,
    search,
    sortBy,
    sortOrder,
    status: apiStatus,
  })
  const { create, update, remove, enroll } = useAdmissionMutations(scope)

  const rows = useMemo(() => {
    const list = data?.data ?? []
    if (statusFilter === 'active') {
      return list.filter((row) => ACTIVE_STATUSES.has(normalizeAdmissionStatus(row.status)))
    }
    return list
  }, [data?.data, statusFilter])

  // Keep drawer in sync when record updates
  useEffect(() => {
    if (!viewing || !data?.data) return
    const fresh = data.data.find((r) => r.id === viewing.id)
    if (fresh) setViewing(fresh)
  }, [data?.data, viewing?.id])

  const handleSort = useCallback((col: string) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSortBy(col); setSortOrder('asc') }
  }, [sortBy])

  const openStage = (admission: Admission, action: StageAction) => {
    if (action === 'schedule_campus_visit') {
      setCampusVisitAdmissions([admission])
      return
    }
    setStageTarget(admission)
    setStageAction(action)
  }

  const requestStageAction = (admission: Admission, action: StageAction) => {
    if (action === 'schedule_campus_visit') {
      setCampusVisitAdmissions([admission])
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
    { id: 'applyingForClass', header: 'Class', sortable: true, cell: (row) => row.applyingForClass },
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
      cell: (row) => <AdmissionStatusBadge status={row.status} />,
    },
    {
      id: 'creAssigned', header: 'CRE',
      cell: (row) => row.creAssigned || '—',
    },
    { id: 'createdAt', header: 'Created', sortable: true, cell: (row) => formatDate(row.createdAt) },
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
      previousInstitution: formData.previousInstitution,
      qualification: formData.currentYearGroup,
    },
    status: 'enquiry_new' as const,
    source: formData.source,
    campaignName: formData.campaignName || undefined,
    referralName: formData.referralName || undefined,
    notes: formData.notes || undefined,
    remarks: formData.remarks || undefined,
    creAssigned: creName,
    counsellorAssigned: creName,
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

      <CampusToursPanel refreshKey={tourRefreshKey} />

      <Card>
        <CardContent className="p-6">
          <DataTable
            data={rows}
            columns={columns}
            isLoading={isLoading}
            isError={isError}
            onRetry={refetch}
            searchPlaceholder="Search students / parents / enquiry ID..."
            searchValue={search}
            onSearch={setSearch}
            page={page}
            totalPages={
              statusFilter === 'active' || statusFilter === 'all'
                ? 1
                : (data?.meta.totalPages ?? 1)
            }
            onPageChange={setPage}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            exportFilename="admissions"
            activeFilterCount={statusFilter !== 'active' && statusFilter !== 'all' ? 1 : 0}
            toolbar={
              <Select
                value={statusFilter}
                onValueChange={(v) => { setStatusFilter(v); setPage(1) }}
              >
                <SelectTrigger className="w-56 h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
            emptyTitle="No students in pipeline"
            emptyDescription="Register a new student enquiry. All in-progress applications stay visible here until they join."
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
        onOpenChange={(o) => { if (!o) { setStageAction(null); setStageTarget(null) } }}
        admission={stageTarget}
        action={stageAction}
        defaultCreName={creName}
        isLoading={update.isPending || enroll.isPending}
        onConfirm={handleStageConfirm}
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
