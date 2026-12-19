import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ArrowRight, Eye, FileText, Mail, Pencil, RefreshCw, Save, Scale } from 'lucide-react'
import type { TableColumn } from '@/types/common'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import {
  schoolService,
  type ApplicationFormField,
  type MeritCriteria,
} from '@/features/school/services/schoolService'
import type { Admission, StageAction } from '@/features/school/types/admission'
import {
  ADMISSION_STATUS_LABELS,
  getStageActions,
  normalizeAdmissionStatus,
  STAGE_ACTION_LABELS,
} from '@/features/school/types/admission'
import { AdmissionStatusBadge } from '@/features/school/components/StatusBadges'
import { ApplicationSubmissionDialog } from '@/features/school/components/ApplicationSubmissionDialog'
import { StageActionDialog } from '@/features/school/components/StageActionDialog'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  ConfirmDialog,
  DataTable,
  Input,
  RowActionsMenu,
  DropdownMenuItem,
} from '@/components/ui'

const DEFAULT_MERIT: MeritCriteria = {
  academicWeight: 40,
  testWeight: 30,
  interviewWeight: 20,
  extracurricularWeight: 10,
}

function canSendApplicationLink(row: Admission) {
  if (!row.parentEmail?.trim()) return false
  if (row.registrationFeeConfirmed) return true
  return Number(row.registrationFeeAmount ?? 0) > 0
}

function sendLinkLabel(row: Admission, sending: boolean) {
  if (sending) return 'Sending…'
  if (row.applicationLinkSentAt) return 'Send link again'
  return 'Send application link'
}

function primaryStageAction(row: Admission): StageAction | null {
  const actions = getStageActions(row.status).filter(
    (a) => a !== 'send_application_link' && a !== 'reject' && a !== 'close' && a !== 'waitlist',
  )
  return actions[0] ?? null
}

function nextStepLabel(row: Admission): string {
  const status = normalizeAdmissionStatus(row.status)
  if (status === 'enrolled') return 'Enrolled'
  const action = primaryStageAction(row)
  if (action) return STAGE_ACTION_LABELS[action]
  const fallback = getStageActions(row.status)[0]
  return fallback ? STAGE_ACTION_LABELS[fallback] : '—'
}

export default function ApplicationsPage() {
  const navigate = useNavigate()
  const scope = useTenantScope()
  const { user } = useAuth()
  const creName = user ? `${user.firstName} ${user.lastName}`.trim() : 'CRE'

  const [apps, setApps] = useState<Admission[]>([])
  const [fields, setFields] = useState<ApplicationFormField[]>([])
  const [merit, setMerit] = useState<MeritCriteria>(DEFAULT_MERIT)
  const [loading, setLoading] = useState(true)
  const [savingFields, setSavingFields] = useState(false)
  const [savingMerit, setSavingMerit] = useState(false)
  const [sendingIds, setSendingIds] = useState<Set<string>>(new Set())
  const [bulkSending, setBulkSending] = useState(false)
  const [bulkConfirm, setBulkConfirm] = useState<Admission[] | null>(null)
  const [submissionTarget, setSubmissionTarget] = useState<Admission | null>(null)
  const [submissionMode, setSubmissionMode] = useState<'view' | 'edit'>('view')
  const [stageTarget, setStageTarget] = useState<Admission | null>(null)
  const [stageAction, setStageAction] = useState<StageAction | null>(null)
  const [stageLoading, setStageLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')

  const openSubmission = (row: Admission, mode: 'view' | 'edit') => {
    setSubmissionTarget(row)
    setSubmissionMode(mode)
  }

  const requestStageAction = (row: Admission, action: StageAction) => {
    setStageTarget(row)
    setStageAction(action)
  }

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [list, config, meritConfig] = await Promise.all([
        schoolService.getApplications({ tenantId: scope.tenantId, schoolId: scope.schoolId, limit: 200 }),
        schoolService.getApplicationFormConfig(scope.tenantId, scope.schoolId),
        schoolService.getMeritConfig(scope.tenantId, scope.schoolId),
      ])
      setApps(list.data ?? [])
      setFields([...(config.fields ?? [])].sort((a, b) => a.order - b.order))
      setMerit(meritConfig ?? DEFAULT_MERIT)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load applications')
    } finally {
      setLoading(false)
    }
  }, [scope.tenantId, scope.schoolId])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return apps
    return apps.filter((row) => {
      const hay = [
        row.applicationNumber,
        row.applicantFirstName,
        row.applicantLastName,
        row.parentEmail,
        row.parentPhone,
        row.status,
        row.enrollmentNumber,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [apps, search])

  const pageSize = 10
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize)

  const updateField = (key: string, patch: Partial<ApplicationFormField>) => {
    setFields((prev) => prev.map((f) => (f.key === key ? { ...f, ...patch } : f)))
  }

  const saveFields = async () => {
    setSavingFields(true)
    try {
      const saved = await schoolService.updateApplicationFormConfig(fields, scope.tenantId, scope.schoolId)
      setFields([...(saved.fields ?? [])].sort((a, b) => a.order - b.order))
      toast.success('Application form fields updated')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSavingFields(false)
    }
  }

  const saveMerit = async () => {
    const total = merit.academicWeight + merit.testWeight + merit.interviewWeight + merit.extracurricularWeight
    if (Math.abs(total - 100) > 0.01) {
      toast.error('Merit weights must add up to 100')
      return
    }
    setSavingMerit(true)
    try {
      const saved = await schoolService.updateMeritConfig(merit, scope.tenantId, scope.schoolId)
      setMerit(saved)
      toast.success('Merit criteria saved')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save merit criteria')
    } finally {
      setSavingMerit(false)
    }
  }

  const resendLink = async (row: Admission) => {
    if (!canSendApplicationLink(row) || sendingIds.has(row.id)) return
    setSendingIds((prev) => new Set(prev).add(row.id))
    try {
      const result = await schoolService.sendApplicationLink(row.id)
      toast.success(
        result.emailSent
          ? row.applicationLinkSentAt
            ? 'Application link sent again'
            : 'Application link sent'
          : 'Link ready',
      )
      if (result.applicationLink) {
        await navigator.clipboard.writeText(result.applicationLink).catch(() => undefined)
      }
      void load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send link')
    } finally {
      setSendingIds((prev) => {
        const next = new Set(prev)
        next.delete(row.id)
        return next
      })
    }
  }

  const resendLinksBulk = async (rows: Admission[]) => {
    if (rows.length === 0 || bulkSending) return
    setBulkSending(true)
    let ok = 0
    let fail = 0
    for (const row of rows) {
      try {
        await schoolService.sendApplicationLink(row.id)
        ok++
      } catch {
        fail++
      }
    }
    setBulkSending(false)
    setBulkConfirm(null)
    if (ok) toast.success(`Application link sent to ${ok} parent${ok === 1 ? '' : 's'}`)
    if (fail) toast.error(`Failed for ${fail} applicant${fail === 1 ? '' : 's'}`)
    void load()
  }

  const handleStageConfirm = (patch: Partial<Admission>) => {
    if (!stageTarget || !stageAction) return
    const withCre: Partial<Admission> = {
      ...patch,
      creAssigned: patch.creAssigned || stageTarget.creAssigned || creName,
    }

    const closeStage = () => {
      setStageTarget(null)
      setStageAction(null)
      setStageLoading(false)
    }

    setStageLoading(true)

    if (stageAction === 'send_application_link') {
      void schoolService
        .sendApplicationLink(stageTarget.id)
        .then(async (result) => {
          toast.success(result.emailSent ? 'Application link emailed' : 'Link ready')
          if (result.applicationLink) {
            await navigator.clipboard.writeText(result.applicationLink).catch(() => undefined)
          }
          closeStage()
          void load()
        })
        .catch((err: Error) => {
          setStageLoading(false)
          toast.error(err.message)
        })
      return
    }

    if (stageAction === 'confirm_registration_fee') {
      void schoolService
        .confirmRegistrationFee(stageTarget.id, {
          amount: Number(withCre.registrationFeeAmount ?? stageTarget.registrationFeeAmount ?? 0),
          paymentDate: withCre.registrationFeeDate,
          paymentType: withCre.registrationFeeMode,
          reference: withCre.registrationFeeReference,
          issueVia: withCre.applicationIssuedVia,
          sendEmail: withCre.applicationIssuedVia === 'email',
        })
        .then((result) => {
          if (result.emailSent) toast.success('Fee confirmed and application link emailed')
          else if (result.emailError) toast.error(`Fee confirmed, but email failed: ${result.emailError}`)
          else toast.success('Registration fee confirmed')
          closeStage()
          void load()
        })
        .catch((err: Error) => {
          setStageLoading(false)
          toast.error(err.message)
        })
      return
    }

    void schoolService
      .applyApplicationStageAction(stageTarget.id, stageAction, withCre)
      .then(async (result) => {
        if (result.emailSent) toast.success('Stage updated and notification emailed')
        else if (result.emailError) toast.error(`Stage updated, but email failed: ${result.emailError}`)
        else toast.success('Stage updated')

        if (stageAction === 'confirm_fee' && withCre.feePaymentStatus === 'paid') {
          try {
            const enrollResult = await schoolService.enrollAdmission(stageTarget.id, scope.tenantId, scope.schoolId, {
              allocatedClass: withCre.allocatedClass,
              allocatedSection: withCre.allocatedSection,
              enrollmentDate: withCre.enrollmentDate,
            })
            toast.success('Student enrolled — opening enrollment hub')
            navigate(`/students/${enrollResult.student.id}/enrollment`)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Fee confirmed but enrollment failed')
          }
        }

        closeStage()
        void load()
      })
      .catch((err: Error) => {
        setStageLoading(false)
        toast.error(err.message)
      })
  }

  const columns: TableColumn<Admission>[] = [
    {
      id: 'app',
      header: 'Application',
      cell: (row) => (
        <div>
          <p className="font-medium">{row.applicationNumber || row.enrollmentNumber || '—'}</p>
          <p className="text-xs text-[var(--color-muted)]">
            {row.applicantFirstName} {row.applicantLastName}
          </p>
        </div>
      ),
    },
    {
      id: 'parent',
      header: 'Parent',
      cell: (row) => (
        <div>
          <p className="text-sm">{row.parentName || '—'}</p>
          <p className="text-xs text-[var(--color-muted)]">{row.parentEmail || row.parentPhone}</p>
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <AdmissionStatusBadge status={row.status} />,
    },
    {
      id: 'next',
      header: 'Next step',
      cell: (row) => (
        <span className="text-sm text-[var(--color-muted)]">{nextStepLabel(row)}</span>
      ),
    },
    {
      id: 'fee',
      header: 'Reg. fee',
      cell: (row) => (
        <div className="text-sm">
          <p>{row.registrationFeeConfirmed ? 'Confirmed' : 'Pending'}</p>
          <p className="text-xs text-[var(--color-muted)]">
            {row.registrationFeeAmount != null ? `₹${row.registrationFeeAmount}` : '—'}
            {row.registrationFeeMode ? ` · ${row.registrationFeeMode}` : ''}
          </p>
        </div>
      ),
    },
    {
      id: 'sent',
      header: 'Link sent',
      cell: (row) => (
        <span className="text-sm text-[var(--color-muted)]">
          {row.applicationLinkSentAt ? formatDate(row.applicationLinkSentAt) : '—'}
        </span>
      ),
    },
    {
      id: 'submitted',
      header: 'Submitted',
      cell: (row) => (
        <span className="text-sm text-[var(--color-muted)]">
          {row.applicationSubmittedAt ? formatDate(row.applicationSubmittedAt) : 'Not submitted'}
        </span>
      ),
    },
    {
      id: 'actions',
      header: '',
      cell: (row) => {
        const actions = getStageActions(row.status)
        const primary = primaryStageAction(row)
        return (
          <RowActionsMenu>
            <DropdownMenuItem onClick={() => openSubmission(row, 'view')}>
              <Eye className="mr-2 h-4 w-4" />
              View submission
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => openSubmission(row, 'edit')}>
              <Pencil className="mr-2 h-4 w-4" />
              Edit submission
            </DropdownMenuItem>
            {primary && (
              <DropdownMenuItem onClick={() => requestStageAction(row, primary)}>
                <ArrowRight className="mr-2 h-4 w-4" />
                {STAGE_ACTION_LABELS[primary]}
              </DropdownMenuItem>
            )}
            {actions
              .filter((a) => a !== primary && a !== 'send_application_link')
              .map((a) => (
                <DropdownMenuItem key={a} onClick={() => requestStageAction(row, a)}>
                  {STAGE_ACTION_LABELS[a]}
                </DropdownMenuItem>
              ))}
            {canSendApplicationLink(row) ? (
              <DropdownMenuItem
                disabled={sendingIds.has(row.id)}
                onClick={() => void resendLink(row)}
              >
                <Mail className="mr-2 h-4 w-4" />
                {sendLinkLabel(row, sendingIds.has(row.id))}
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem disabled>
                <Mail className="mr-2 h-4 w-4" />
                {!row.parentEmail?.trim()
                  ? 'Send link (no parent email)'
                  : 'Send link (record fee first)'}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem disabled>
              {ADMISSION_STATUS_LABELS[normalizeAdmissionStatus(row.status)] ?? row.status}
            </DropdownMenuItem>
          </RowActionsMenu>
        )
      },
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Applications"
        description="Manage applications through test, interview, merit, offer, fee confirmation, and enrollment."
        actions={(
          <Button variant="outline" onClick={() => void load()}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
        )}
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <FileText className="h-5 w-5" />
            Application form fields
          </CardTitle>
          <CardDescription>
            Enable or require fields for this school. Disabled fields are hidden on the public application link.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="overflow-x-auto rounded-2xl border border-[#D8E7F3]">
            <table className="w-full text-sm">
              <thead className="bg-[#F4F9FD] text-left text-[11px] font-bold uppercase tracking-wider text-[#425D78]">
                <tr>
                  <th className="px-4 py-3">Field</th>
                  <th className="px-4 py-3 w-24">Enabled</th>
                  <th className="px-4 py-3 w-24">Required</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8F1F8]">
                {fields.map((f) => (
                  <tr key={f.key} className="odd:bg-white even:bg-[#FAFDFE] hover:bg-[#EBF7FC]/80 transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#071C3D]">{f.label}</p>
                      <p className="text-xs text-[#647D98]">{f.key} · {f.type}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Checkbox
                        checked={f.enabled}
                        onCheckedChange={(c) => updateField(f.key, { enabled: !!c, required: c ? f.required : false })}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <Checkbox
                        checked={f.required}
                        disabled={!f.enabled}
                        onCheckedChange={(c) => updateField(f.key, { required: !!c })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button onClick={() => void saveFields()} disabled={savingFields || fields.length === 0}>
            <Save className="mr-2 h-4 w-4" />
            {savingFields ? 'Saving…' : 'Save field settings'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Scale className="h-5 w-5" />
            Merit evaluation criteria
          </CardTitle>
          <CardDescription>
            Weights for written test and interview ranking. Must total 100%. Used when preparing merit.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label="Academic %"
              type="number"
              value={String(merit.academicWeight)}
              onChange={(e) => setMerit((m) => ({ ...m, academicWeight: Number(e.target.value) || 0 }))}
            />
            <Input
              label="Entrance test %"
              type="number"
              value={String(merit.testWeight)}
              onChange={(e) => setMerit((m) => ({ ...m, testWeight: Number(e.target.value) || 0 }))}
            />
            <Input
              label="Interview %"
              type="number"
              value={String(merit.interviewWeight)}
              onChange={(e) => setMerit((m) => ({ ...m, interviewWeight: Number(e.target.value) || 0 }))}
            />
            <Input
              label="Extracurricular %"
              type="number"
              value={String(merit.extracurricularWeight)}
              onChange={(e) => setMerit((m) => ({ ...m, extracurricularWeight: Number(e.target.value) || 0 }))}
            />
          </div>
          <p className="text-xs text-[var(--color-muted)]">
            Total:{' '}
            {merit.academicWeight + merit.testWeight + merit.interviewWeight + merit.extracurricularWeight}
            %
          </p>
          <Button onClick={() => void saveMerit()} disabled={savingMerit}>
            <Save className="mr-2 h-4 w-4" />
            {savingMerit ? 'Saving…' : 'Save merit criteria'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <DataTable
            data={pageRows}
            columns={columns}
            isLoading={loading}
            searchPlaceholder="Search applications…"
            searchValue={search}
            onSearch={(v) => { setSearch(v); setPage(1) }}
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
            exportFilename="applications"
            selectable
            renderBulkActions={({ selectedIds, clearSelection }) => {
              const selectedRows = filtered.filter(
                (r) => selectedIds.includes(r.id) && canSendApplicationLink(r),
              )
              if (selectedRows.length === 0) return null
              return (
                <Button
                  size="sm"
                  disabled={bulkSending}
                  onClick={() => {
                    setBulkConfirm(selectedRows)
                    clearSelection()
                  }}
                >
                  <Mail className="h-4 w-4 mr-1" />
                  Send application link ({selectedRows.length})
                </Button>
              )
            }}
            renderMobileCard={(row) => {
              const primary = primaryStageAction(row)
              return (
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">
                        {row.applicantFirstName} {row.applicantLastName}
                      </p>
                      <p className="text-xs text-[var(--color-muted)]">
                        {row.applicationNumber || row.enrollmentNumber || 'No app number'} ·{' '}
                        {row.parentEmail || row.parentPhone || '—'}
                      </p>
                    </div>
                    <AdmissionStatusBadge status={row.status} />
                  </div>
                  <p className="text-sm text-[var(--color-muted)]">Next: {nextStepLabel(row)}</p>
                  <p className="text-sm text-[var(--color-muted)]">
                    Submitted:{' '}
                    {row.applicationSubmittedAt ? formatDate(row.applicationSubmittedAt) : 'Not submitted'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => openSubmission(row, 'view')}>
                      <Eye className="mr-1 h-3.5 w-3.5" />
                      View
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => openSubmission(row, 'edit')}>
                      <Pencil className="mr-1 h-3.5 w-3.5" />
                      Edit
                    </Button>
                    {primary && (
                      <Button size="sm" onClick={() => requestStageAction(row, primary)}>
                        <ArrowRight className="mr-1 h-3.5 w-3.5" />
                        {STAGE_ACTION_LABELS[primary]}
                      </Button>
                    )}
                    {canSendApplicationLink(row) && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={sendingIds.has(row.id)}
                        onClick={() => void resendLink(row)}
                      >
                        <Mail className="mr-1 h-3.5 w-3.5" />
                        {sendLinkLabel(row, sendingIds.has(row.id))}
                      </Button>
                    )}
                  </div>
                </div>
              )
            }}
          />
        </CardContent>
      </Card>

      <ConfirmDialog
        open={!!bulkConfirm}
        onOpenChange={(open) => {
          if (!open && !bulkSending) setBulkConfirm(null)
        }}
        title="Send application link?"
        description={
          bulkConfirm
            ? `Email the application form link to ${bulkConfirm.length} selected parent${bulkConfirm.length === 1 ? '' : 's'}. Pending registration fees with an amount will be confirmed automatically.`
            : undefined
        }
        confirmLabel={bulkSending ? 'Sending…' : 'Send links'}
        isLoading={bulkSending}
        onConfirm={() => {
          if (bulkConfirm) void resendLinksBulk(bulkConfirm)
        }}
      />

      <ApplicationSubmissionDialog
        admission={submissionTarget}
        fields={fields}
        mode={submissionMode}
        open={!!submissionTarget}
        onClose={() => setSubmissionTarget(null)}
        onSwitchMode={setSubmissionMode}
        onSaved={(saved) => {
          setApps((prev) => prev.map((row) => (row.id === saved.id ? { ...row, ...saved } : row)))
          void load()
        }}
      />

      <StageActionDialog
        open={!!stageTarget && !!stageAction}
        onOpenChange={(open) => {
          if (!open && !stageLoading) {
            setStageTarget(null)
            setStageAction(null)
          }
        }}
        admission={stageTarget}
        action={stageAction}
        isLoading={stageLoading}
        defaultCreName={creName}
        meritWeights={merit}
        onConfirm={handleStageConfirm}
      />
    </div>
  )
}
