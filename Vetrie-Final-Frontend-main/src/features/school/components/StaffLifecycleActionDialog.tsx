import { useEffect, useMemo, useState } from 'react'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input, Textarea, Checkbox,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'
import {
  STAFF_EXIT_PIPELINE,
  STAFF_LIFECYCLE_ACTION_LABELS,
  STAFF_LIFECYCLE_LABELS,
  getStaffLifecyclePhase,
  isStaffExitPhase,
  type StaffLifecycleAction,
  type StaffMember,
} from '../types/staff'
import {
  EXIT_TYPE_LABELS,
  EXIT_TYPES,
  addDays,
  defaultHandoverItems,
  defaultNoticePeriodDays,
  noticePeriodHint,
} from '../constants/exitPolicy'
import {
  clampIncrementPercent,
  defaultIncrementPercent,
  resolveAppraisalBand,
} from '@/features/hrms/constants/appraisalMatrix'
import {
  KPI_RATING_SCALE,
  computeEvaluation,
  feedbackScoresFromRows,
  inferStaffCategory,
  kpiRatingsFromKras,
  type ComputedFeedback,
  type ComputedKra,
  type FeedbackSource,
  type StaffCategory,
} from '@/features/hrms/constants/appraisalFramework'
import { schoolService } from '../services/schoolService'

interface Props {
  open: boolean
  action: StaffLifecycleAction | null
  staff: StaffMember | null
  actorName?: string
  onClose: () => void
  onConfirm: (payload: Record<string, unknown>) => void
  isLoading?: boolean
}

function pct(weight: number): string {
  return `${Math.round(weight * 100)}%`
}

const EXIT_ACTIONS = new Set<StaffLifecycleAction>([
  'start_exit',
  'acknowledge_exit',
  'complete_notice',
  'complete_handover',
  'complete_clearance',
  'record_exit_interview',
  'record_fnf',
  'issue_exit_docs',
  'deactivate_access',
  'close_exit',
])

function toggleItem(list: string[], item: string): string[] {
  return list.includes(item) ? list.filter((v) => v !== item) : [...list, item]
}

export function StaffLifecycleActionDialog({
  open, action, staff, actorName, onClose, onConfirm, isLoading,
}: Props) {
  const [inductionDate, setInductionDate] = useState('')
  const [inductionTopics, setInductionTopics] = useState('')
  const [trainerName, setTrainerName] = useState('')
  const [appraisalCycle, setAppraisalCycle] = useState(String(new Date().getFullYear()))
  const [staffCategory, setStaffCategory] = useState<StaffCategory>('academic')
  const [kpiRatings, setKpiRatings] = useState<Record<string, number>>({})
  const [feedbackScores, setFeedbackScores] = useState<Record<string, number>>({})
  const [incrementPercent, setIncrementPercent] = useState('12.5')
  const [incrementTouched, setIncrementTouched] = useState(false)
  const [appraisalRemarks, setAppraisalRemarks] = useState('')
  const [lifecycleEvent, setLifecycleEvent] = useState('confirmation')
  const [lifecycleNotes, setLifecycleNotes] = useState('')
  const [exitType, setExitType] = useState('resignation')
  const [exitReason, setExitReason] = useState('')
  const [lastWorkingDay, setLastWorkingDay] = useState('')
  const [noticePeriodDays, setNoticePeriodDays] = useState('30')
  const [skipNoticeHandover, setSkipNoticeHandover] = useState(false)
  const [exitManagerName, setExitManagerName] = useState('')
  const [noticeNotes, setNoticeNotes] = useState('')
  const [handoverItems, setHandoverItems] = useState<string[]>([])
  const [handoverNotes, setHandoverNotes] = useState('')
  const [handoverSignedBy, setHandoverSignedBy] = useState('')
  const [clearanceHr, setClearanceHr] = useState(false)
  const [clearanceIt, setClearanceIt] = useState(false)
  const [clearanceAdmin, setClearanceAdmin] = useState(false)
  const [clearanceFinance, setClearanceFinance] = useState(false)
  const [clearanceLibrary, setClearanceLibrary] = useState(false)
  const [clearanceNotes, setClearanceNotes] = useState('')
  const [exitInterviewAt, setExitInterviewAt] = useState('')
  const [exitInterviewNotes, setExitInterviewNotes] = useState('')
  const [fnfSalary, setFnfSalary] = useState('')
  const [fnfLeaveEncashment, setFnfLeaveEncashment] = useState('')
  const [fnfGratuity, setFnfGratuity] = useState('')
  const [fnfNoticeShortfall, setFnfNoticeShortfall] = useState('0')
  const [fnfLoanDeductions, setFnfLoanDeductions] = useState('0')
  const [fnfPaidOn, setFnfPaidOn] = useState('')
  const [fnfNotes, setFnfNotes] = useState('')
  const [relievingIssued, setRelievingIssued] = useState(false)
  const [experienceIssued, setExperienceIssued] = useState(false)
  const [taxDocsIssued, setTaxDocsIssued] = useState(false)
  const [accessSecurityConfirmed, setAccessSecurityConfirmed] = useState(false)
  const [inductionChecklist, setInductionChecklist] = useState<Array<{ id: string; title: string; done?: boolean }>>([])
  const [forceCompleteInduction, setForceCompleteInduction] = useState(false)

  const evaluation = useMemo(
    () => computeEvaluation({ staffCategory, kpiRatings, feedbackScores }),
    [staffCategory, kpiRatings, feedbackScores],
  )
  const band = resolveAppraisalBand(evaluation.compositeScore)

  useEffect(() => {
    if (!open || !staff) return
    setInductionDate(staff.inductionDate?.slice(0, 10) || new Date().toISOString().slice(0, 10))
    setInductionTopics(staff.inductionTopics ?? '')
    setTrainerName(staff.trainerName ?? actorName ?? '')
    setInductionChecklist((staff.inductionChecklist || []).map((t) => ({ ...t, done: Boolean(t.done) })))
    setForceCompleteInduction(false)
    setAppraisalCycle(staff.appraisalCycle ?? String(new Date().getFullYear()))
    setAppraisalRemarks(staff.appraisalRemarks ?? '')
    setLifecycleEvent(staff.lifecycleEvent ?? 'confirmation')
    setLifecycleNotes(staff.lifecycleNotes ?? '')
    setExitType(staff.exitType ?? 'resignation')
    setExitReason(staff.exitReason ?? '')
    const category = inferStaffCategory(staff.department, staff.staffCategory)
    const notice = staff.noticePeriodDays ?? defaultNoticePeriodDays(category)
    setNoticePeriodDays(String(notice))
    const suggestedLwd = addDays(new Date().toISOString(), notice)
    setLastWorkingDay(staff.lastWorkingDay?.slice(0, 10) || staff.exitManagerConfirmedLwd?.slice(0, 10) || suggestedLwd)
    setSkipNoticeHandover(Boolean(staff.skipNoticeHandover) || staff.exitType === 'absconding')
    setExitManagerName(staff.exitManagerName ?? actorName ?? '')
    setNoticeNotes(staff.noticeNotes ?? '')
    setHandoverItems(staff.handoverItems?.length ? [...staff.handoverItems] : defaultHandoverItems(category))
    setHandoverNotes(staff.handoverNotes ?? '')
    setHandoverSignedBy(staff.handoverSignedBy ?? actorName ?? '')
    setClearanceHr(Boolean(staff.clearanceHr))
    setClearanceIt(Boolean(staff.clearanceIt))
    setClearanceAdmin(Boolean(staff.clearanceAdmin))
    setClearanceFinance(Boolean(staff.clearanceFinance))
    setClearanceLibrary(Boolean(staff.clearanceLibrary))
    setClearanceNotes(staff.clearanceNotes ?? '')
    setExitInterviewAt(staff.exitInterviewAt?.slice(0, 10) || new Date().toISOString().slice(0, 10))
    setExitInterviewNotes(staff.exitInterviewNotes ?? '')
    setFnfSalary(staff.fnfSalary != null ? String(staff.fnfSalary) : '')
    setFnfLeaveEncashment(staff.fnfLeaveEncashment != null ? String(staff.fnfLeaveEncashment) : '')
    setFnfGratuity(staff.fnfGratuity != null ? String(staff.fnfGratuity) : '')
    setFnfNoticeShortfall(staff.fnfNoticeShortfall != null ? String(staff.fnfNoticeShortfall) : '0')
    setFnfLoanDeductions(staff.fnfLoanDeductions != null ? String(staff.fnfLoanDeductions) : '0')
    setFnfPaidOn(staff.fnfPaidOn?.slice(0, 10) || new Date().toISOString().slice(0, 10))
    setFnfNotes(staff.fnfNotes ?? '')
    setRelievingIssued(Boolean(staff.relievingIssued))
    setExperienceIssued(Boolean(staff.experienceIssued))
    setTaxDocsIssued(Boolean(staff.taxDocsIssued))
    setAccessSecurityConfirmed(Boolean(staff.accessSecurityConfirmed))
    setStaffCategory(category)
    setKpiRatings({})
    setFeedbackScores({})
    setIncrementTouched(false)
  }, [open, staff, actorName])

  useEffect(() => {
    if (!open || !staff || action !== 'record_appraisal') return
    let cancelled = false
    schoolService.getStaffAppraisal(staff.id, appraisalCycle).then((res) => {
      if (cancelled) return
      const saved = res.appraisal
      if (saved?.kras?.length) {
        setStaffCategory(saved.staffCategory || res.staffCategory)
        setKpiRatings(kpiRatingsFromKras(saved.kras as ComputedKra[]))
        setFeedbackScores(feedbackScoresFromRows((saved.feedback ?? []) as ComputedFeedback[]))
        setAppraisalRemarks(saved.remarks ?? '')
        setIncrementPercent(String(saved.incrementPercent))
        setIncrementTouched(true)
        return
      }
      setStaffCategory(res.staffCategory)
      setKpiRatings({})
      setFeedbackScores({})
      setIncrementTouched(false)
    }).catch(() => {
      if (cancelled) return
      setStaffCategory(inferStaffCategory(staff.department, staff.staffCategory))
    })
    return () => { cancelled = true }
  }, [open, action, staff, appraisalCycle])

  useEffect(() => {
    if (incrementTouched) return
    setIncrementPercent(String(defaultIncrementPercent(band)))
  }, [band, incrementTouched])

  if (!action || !staff) return null

  const buildPayload = (): Record<string, unknown> => {
    switch (action) {
      case 'complete_induction':
        return {
          inductionDate,
          inductionTopics,
          trainerName,
          inductionChecklist,
          forceComplete: forceCompleteInduction,
        }
      case 'record_appraisal':
        return {
          appraisalCycle,
          staffCategory,
          kpiRatings: kpiRatingsFromKras(evaluation.kras),
          feedbackScores: feedbackScoresFromRows(evaluation.feedback),
          incrementPercent: clampIncrementPercent(band, Number(incrementPercent)),
          appraisalRemarks,
        }
      case 'record_lifecycle':
        return { lifecycleEvent, lifecycleNotes }
      case 'start_exit':
        return {
          exitType,
          exitReason,
          lastWorkingDay: lastWorkingDay || undefined,
          noticePeriodDays: Number(noticePeriodDays) || undefined,
          skipNoticeHandover: exitType === 'absconding' && skipNoticeHandover,
        }
      case 'acknowledge_exit':
        return {
          exitAcknowledgedBy: actorName,
          exitManagerName,
          exitManagerConfirmedLwd: lastWorkingDay || undefined,
          skipNoticeHandover: exitType === 'absconding' && skipNoticeHandover,
          noticeNotes: skipNoticeHandover ? (noticeNotes || 'Notice and handover skipped for absconding') : undefined,
        }
      case 'complete_notice':
        return { noticePeriodDays: Number(noticePeriodDays) || undefined, noticeNotes }
      case 'complete_handover':
        return { handoverItems, handoverNotes, handoverSignedBy }
      case 'complete_clearance':
        return {
          clearanceHr,
          clearanceIt,
          clearanceAdmin,
          clearanceFinance,
          clearanceLibrary,
          clearanceNotes,
        }
      case 'record_exit_interview':
        return { exitInterviewAt, exitInterviewBy: actorName, exitInterviewNotes }
      case 'record_fnf': {
        const salary = Number(fnfSalary) || 0
        const leaveEncashment = Number(fnfLeaveEncashment) || 0
        const gratuity = Number(fnfGratuity) || 0
        const noticeShortfall = Number(fnfNoticeShortfall) || 0
        const loanDeductions = Number(fnfLoanDeductions) || 0
        return {
          fnfSalary: salary,
          fnfLeaveEncashment: leaveEncashment,
          fnfGratuity: gratuity,
          fnfNoticeShortfall: noticeShortfall,
          fnfLoanDeductions: loanDeductions,
          fnfAmount: salary + leaveEncashment + gratuity,
          fnfDeductions: noticeShortfall + loanDeductions,
          fnfPaidOn,
          fnfNotes,
        }
      }
      case 'issue_exit_docs':
        return { relievingIssued, experienceIssued, taxDocsIssued }
      case 'deactivate_access':
        return { accessSecurityConfirmed, accessDeactivatedBy: actorName }
      case 'close_exit':
        return { exitClosedBy: actorName }
      default:
        return {}
    }
  }

  const setKpi = (kraKey: string, kpiKey: string, value: number) => {
    setKpiRatings((prev) => ({ ...prev, [`${kraKey}:${kpiKey}`]: value }))
  }

  const setFeedback = (source: FeedbackSource, value: number) => {
    setFeedbackScores((prev) => ({ ...prev, [source]: value }))
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className={`${action === 'record_appraisal' || EXIT_ACTIONS.has(action) ? 'max-w-3xl' : 'max-w-lg'} max-h-[90vh] overflow-y-auto`}>
        <DialogHeader>
          <DialogTitle>{STAFF_LIFECYCLE_ACTION_LABELS[action]}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-[var(--color-muted)]">
            {staff.firstName} {staff.lastName} · {staff.employeeId} · {staff.designation}
          </p>

          {(EXIT_ACTIONS.has(action) || isStaffExitPhase(getStaffLifecyclePhase(staff))) && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {STAFF_EXIT_PIPELINE.map((phase, index) => {
                const current = getStaffLifecyclePhase(staff)
                const currentIdx = STAFF_EXIT_PIPELINE.indexOf(current)
                const done = currentIdx >= index
                return (
                  <div
                    key={phase}
                    className={`rounded px-1.5 py-1 text-[10px] leading-tight ${done ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)]' : 'bg-[var(--color-muted)]/20 text-[var(--color-muted)]'}`}
                  >
                    {index + 1}. {STAFF_LIFECYCLE_LABELS[phase].replace('Exit: ', '')}
                  </div>
                )
              })}
            </div>
          )}

          {action === 'close_exit' && (
            <p className="text-sm">
              Confirm closing this exit after settlement, documents, and access deactivation.
              Employment status will be set to {staff.exitType === 'termination' || staff.exitType === 'absconding' ? 'terminated' : 'resigned'}.
            </p>
          )}

          {action === 'complete_induction' && (
            <>
              <Input label="Induction date" type="date" value={inductionDate} onChange={(e) => setInductionDate(e.target.value)} />
              <Input label="Trainer" value={trainerName} onChange={(e) => setTrainerName(e.target.value)} />
              <Textarea label="Topics covered" value={inductionTopics} onChange={(e) => setInductionTopics(e.target.value)} />
              {inductionChecklist.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">Onboarding / induction tasks</p>
                  {inductionChecklist.map((task, i) => (
                    <Checkbox
                      key={task.id}
                      label={task.title}
                      checked={Boolean(task.done)}
                      onCheckedChange={(c) => {
                        setInductionChecklist((prev) => prev.map((t, idx) => (
                          idx === i ? { ...t, done: !!c } : t
                        )))
                      }}
                    />
                  ))}
                  {inductionChecklist.some((t) => !t.done) && (
                    <Checkbox
                      label="Force complete with unfinished tasks"
                      checked={forceCompleteInduction}
                      onCheckedChange={(c) => setForceCompleteInduction(!!c)}
                    />
                  )}
                </div>
              )}
            </>
          )}

          {action === 'record_appraisal' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Appraisal cycle"
                  value={appraisalCycle}
                  onChange={(e) => setAppraisalCycle(e.target.value)}
                />
                <div>
                  <label className="block text-sm font-medium mb-1.5">Framework</label>
                  <Select
                    value={staffCategory}
                    onValueChange={(v) => {
                      setStaffCategory(v as StaffCategory)
                      setIncrementTouched(false)
                    }}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="academic">Academic</SelectItem>
                      <SelectItem value="non_academic">Non-academic</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-medium">KRA / KPI ratings</p>
                {evaluation.kras.map((kra) => (
                  <div key={kra.key} className="rounded-lg border border-[var(--color-border)] p-3 space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-medium">{kra.label} <span className="text-[var(--color-muted)] font-normal">({pct(kra.weight)})</span></p>
                      <p className="text-xs text-[var(--color-muted)]">
                        Avg {kra.rating.toFixed(2)} · Weighted {kra.score.toFixed(2)}
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {kra.kpis.map((kpi) => (
                        <div key={kpi.key}>
                          <label className="block text-sm mb-1.5">{kpi.label}</label>
                          <Select
                            value={String(kpi.rating)}
                            onValueChange={(v) => setKpi(kra.key, kpi.key, Number(v))}
                          >
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {KPI_RATING_SCALE.map((opt) => (
                                <SelectItem key={opt.value} value={String(opt.value)}>
                                  {opt.value} — {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-[var(--color-border)] p-3 space-y-3">
                <p className="font-medium">360° feedback</p>
                <p className="text-xs text-[var(--color-muted)]">
                  Enter scores already collected from each source (1.00–5.00).
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {evaluation.feedback.map((src) => (
                    <Input
                      key={src.source}
                      label={`${src.label} (${pct(src.weight)})`}
                      type="number"
                      min={1}
                      max={5}
                      step="0.01"
                      value={String(src.score)}
                      onChange={(e) => setFeedback(src.source, Number(e.target.value))}
                    />
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-[var(--color-border)] p-3 text-sm space-y-1">
                <p><span className="text-[var(--color-muted)]">KRA score (80%):</span> {evaluation.kraScore.toFixed(2)}</p>
                <p><span className="text-[var(--color-muted)]">360° score (20%):</span> {evaluation.feedbackScore.toFixed(2)}</p>
                <p className="font-medium">Composite: {evaluation.compositeScore.toFixed(2)}</p>
                <p><span className="text-[var(--color-muted)]">Performance band:</span> {band.label}</p>
                <p><span className="text-[var(--color-muted)]">HR action:</span> {band.hrAction}</p>
                {staff.currentCtc != null && (
                  <p className="text-xs text-[var(--color-muted)]">
                    Current CTC ₹{staff.currentCtc.toLocaleString('en-IN')} is shown for context only — pay is not changed.
                  </p>
                )}
              </div>

              <Input
                label={`Recommended increment % (${band.incrementMin}–${band.incrementMax})`}
                type="number"
                min={band.incrementMin}
                max={band.incrementMax}
                step="0.1"
                value={incrementPercent}
                onChange={(e) => {
                  setIncrementTouched(true)
                  setIncrementPercent(e.target.value)
                }}
              />
              <Textarea label="Remarks" value={appraisalRemarks} onChange={(e) => setAppraisalRemarks(e.target.value)} />
            </>
          )}

          {action === 'record_lifecycle' && (
            <>
              <Select value={lifecycleEvent} onValueChange={setLifecycleEvent}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="confirmation">Confirmation</SelectItem>
                  <SelectItem value="promotion">Promotion</SelectItem>
                  <SelectItem value="transfer">Transfer</SelectItem>
                  <SelectItem value="increment">Increment</SelectItem>
                  <SelectItem value="role_change">Role change</SelectItem>
                </SelectContent>
              </Select>
              <Textarea label="Notes" value={lifecycleNotes} onChange={(e) => setLifecycleNotes(e.target.value)} />
            </>
          )}

          {action === 'start_exit' && (
            <>
              <p className="text-xs text-[var(--color-muted)]">
                Day 0 resignation / initiation. HR acknowledges within 2 days; settlement target is last working day + 30 days.
              </p>
              <Select value={exitType} onValueChange={setExitType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {EXIT_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>{EXIT_TYPE_LABELS[type]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input label="Proposed last working day" type="date" value={lastWorkingDay} onChange={(e) => setLastWorkingDay(e.target.value)} />
              <Input
                label="Notice period (days)"
                type="number"
                value={noticePeriodDays}
                onChange={(e) => {
                  const days = Number(e.target.value)
                  setNoticePeriodDays(e.target.value)
                  if (Number.isFinite(days) && days > 0) setLastWorkingDay(addDays(new Date().toISOString(), days))
                }}
              />
              <p className="text-xs text-[var(--color-muted)]">{noticePeriodHint(staffCategory)}</p>
              {exitType === 'absconding' && (
                <Checkbox
                  label="Skip notice period and handover (absconding)"
                  checked={skipNoticeHandover}
                  onCheckedChange={(c) => setSkipNoticeHandover(!!c)}
                />
              )}
              <Textarea label="Exit reason" value={exitReason} onChange={(e) => setExitReason(e.target.value)} />
            </>
          )}

          {action === 'acknowledge_exit' && (
            <>
              <Input label="HR acknowledged by" value={actorName ?? ''} disabled />
              <Input label="Manager (confirms last working day)" value={exitManagerName} onChange={(e) => setExitManagerName(e.target.value)} />
              <Input label="Confirmed last working day" type="date" value={lastWorkingDay} onChange={(e) => setLastWorkingDay(e.target.value)} />
              {exitType === 'absconding' && (
                <>
                  <Checkbox
                    label="Skip notice period and handover"
                    checked={skipNoticeHandover}
                    onCheckedChange={(c) => setSkipNoticeHandover(!!c)}
                  />
                  {skipNoticeHandover && (
                    <Textarea label="Override notes" value={noticeNotes} onChange={(e) => setNoticeNotes(e.target.value)} />
                  )}
                </>
              )}
            </>
          )}

          {action === 'complete_notice' && (
            <>
              <Input label="Notice period (days)" type="number" value={noticePeriodDays} onChange={(e) => setNoticePeriodDays(e.target.value)} />
              <p className="text-xs text-[var(--color-muted)]">{noticePeriodHint(staffCategory)}</p>
              <Textarea
                label="Duties and continuity notes"
                value={noticeNotes}
                onChange={(e) => setNoticeNotes(e.target.value)}
                placeholder="Employee completes duties; manager ensures continuity."
              />
            </>
          )}

          {action === 'complete_handover' && (
            <>
              <p className="text-sm font-medium">{staffCategory === 'academic' ? 'Academic handover' : 'Non-academic handover'}</p>
              <div className="space-y-2">
                {defaultHandoverItems(staffCategory).map((item) => (
                  <Checkbox
                    key={item}
                    label={item}
                    checked={handoverItems.includes(item)}
                    onCheckedChange={() => setHandoverItems((prev) => toggleItem(prev, item))}
                  />
                ))}
              </div>
              <Input label="Manager sign-off" value={handoverSignedBy} onChange={(e) => setHandoverSignedBy(e.target.value)} />
              <Textarea label="Handover notes" value={handoverNotes} onChange={(e) => setHandoverNotes(e.target.value)} />
            </>
          )}

          {action === 'complete_clearance' && (
            <>
              <Checkbox label="HR — exit process / interview" checked={clearanceHr} onCheckedChange={(c) => setClearanceHr(!!c)} />
              <Checkbox label="IT — assets & access" checked={clearanceIt} onCheckedChange={(c) => setClearanceIt(!!c)} />
              <Checkbox label="Admin — ID & assets" checked={clearanceAdmin} onCheckedChange={(c) => setClearanceAdmin(!!c)} />
              <Checkbox label="Finance — loans" checked={clearanceFinance} onCheckedChange={(c) => setClearanceFinance(!!c)} />
              <Checkbox label="Library — books" checked={clearanceLibrary} onCheckedChange={(c) => setClearanceLibrary(!!c)} />
              <Textarea label="Clearance notes" value={clearanceNotes} onChange={(e) => setClearanceNotes(e.target.value)} />
            </>
          )}

          {action === 'record_exit_interview' && (
            <>
              <Input label="Interview date" type="date" value={exitInterviewAt} onChange={(e) => setExitInterviewAt(e.target.value)} />
              <Textarea label="Feedback (HR)" value={exitInterviewNotes} onChange={(e) => setExitInterviewNotes(e.target.value)} />
            </>
          )}

          {action === 'record_fnf' && (
            <>
              <p className="text-sm font-medium">Credits</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input label="Salary" type="number" value={fnfSalary} onChange={(e) => setFnfSalary(e.target.value)} />
                <Input label="Leave encashment" type="number" value={fnfLeaveEncashment} onChange={(e) => setFnfLeaveEncashment(e.target.value)} />
                <Input label="Gratuity" type="number" value={fnfGratuity} onChange={(e) => setFnfGratuity(e.target.value)} />
              </div>
              <p className="text-sm font-medium">Deductions</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Notice shortfall" type="number" value={fnfNoticeShortfall} onChange={(e) => setFnfNoticeShortfall(e.target.value)} />
                <Input label="Loans" type="number" value={fnfLoanDeductions} onChange={(e) => setFnfLoanDeductions(e.target.value)} />
              </div>
              <p className="text-xs text-[var(--color-muted)]">
                Net payable: ₹{(
                  (Number(fnfSalary) || 0) + (Number(fnfLeaveEncashment) || 0) + (Number(fnfGratuity) || 0)
                  - (Number(fnfNoticeShortfall) || 0) - (Number(fnfLoanDeductions) || 0)
                ).toLocaleString('en-IN')}
              </p>
              <Input label="Paid on" type="date" value={fnfPaidOn} onChange={(e) => setFnfPaidOn(e.target.value)} />
              <Textarea label="Settlement notes" value={fnfNotes} onChange={(e) => setFnfNotes(e.target.value)} />
            </>
          )}

          {action === 'issue_exit_docs' && (
            <>
              <Checkbox label="Relieving letter issued" checked={relievingIssued} onCheckedChange={(c) => setRelievingIssued(!!c)} />
              <Checkbox label="Experience certificate issued" checked={experienceIssued} onCheckedChange={(c) => setExperienceIssued(!!c)} />
              <Checkbox label="Tax documents issued" checked={taxDocsIssued} onCheckedChange={(c) => setTaxDocsIssued(!!c)} />
            </>
          )}

          {action === 'deactivate_access' && (
            <Checkbox
              label="IT has disabled access and data security is confirmed"
              checked={accessSecurityConfirmed}
              onCheckedChange={(c) => setAccessSecurityConfirmed(!!c)}
            />
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={isLoading} onClick={() => onConfirm(buildPayload())}>
            {isLoading ? 'Saving…' : 'Confirm'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
