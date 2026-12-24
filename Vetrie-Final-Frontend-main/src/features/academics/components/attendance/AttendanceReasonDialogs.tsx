import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Clock, History, ShieldAlert } from 'lucide-react'
import type {
  AbsenceReasonConfig,
  AttendanceRecord,
  AttendanceSettings,
  LateMonitorSummary,
  MarkableAttendanceStatus,
} from '../../types/attendance'
import {
  ABSENCE_REASON_DEFAULTS,
  LATE_REASON_DEFAULTS,
  computeClientMinutesLate,
  formatAttendanceGrade,
} from '../../utils/attendanceUtils'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
} from '@/components/ui'

export interface AbsentFormValues {
  absenceReason: string
  absenceReasonOther?: string
  remarks?: string
  countInReport: boolean
}

export interface LateFormValues {
  lateReason: string
  lateReasonOther?: string
  scheduledArrivalTime: string
  actualArrivalTime: string
  minutesLate: number
  remarks?: string
}

export function AbsentReasonDialog({
  open,
  onOpenChange,
  studentName,
  grade,
  section,
  date,
  reasonOptions,
  initialValues,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  studentName: string
  grade: string
  section: string
  date: string
  reasonOptions: AbsenceReasonConfig[]
  initialValues?: Partial<AbsentFormValues>
  onSave: (values: AbsentFormValues) => void
}) {
  const activeReasons = reasonOptions.filter((r) => r.enabled !== false)
  const fallbackReasons: AbsenceReasonConfig[] = activeReasons.length
    ? activeReasons
    : ABSENCE_REASON_DEFAULTS.map((label) => ({
        key: label.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        label,
        defaultCountInReport: !['Authorized Sports Activity', 'School Competition', 'Educational Trip', 'Cultural Activity', 'Official School Duty'].includes(label),
        enabled: true,
      }))

  const [reason, setReason] = useState('')
  const [otherReason, setOtherReason] = useState('')
  const [remarks, setRemarks] = useState('')
  const [countInReport, setCountInReport] = useState(true)
  const [error, setError] = useState('')
  const fallbackRef = useRef(fallbackReasons)
  fallbackRef.current = fallbackReasons
  const initRef = useRef(initialValues)
  initRef.current = initialValues

  useEffect(() => {
    if (!open) return
    const list = fallbackRef.current
    const init = initRef.current
    const initReason = init?.absenceReason || list[0]?.label || 'Medical / Illness'
    const matched = list.find((r) => r.label === initReason)
    setReason(initReason)
    setOtherReason(init?.absenceReasonOther || '')
    setRemarks(init?.remarks || '')
    setCountInReport(
      init?.countInReport !== undefined
        ? init.countInReport
        : matched?.defaultCountInReport ?? true,
    )
    setError('')
  }, [open, studentName, date])

  const handleReasonChange = (nextLabel: string) => {
    setReason(nextLabel)
    setError('')
    const matched = fallbackReasons.find((r) => r.label === nextLabel)
    if (matched) {
      setCountInReport(matched.defaultCountInReport)
    }
  }

  const handleSave = () => {
    if (!reason.trim()) {
      setError('Please select an absence reason.')
      return
    }
    if (reason === 'Other' && !otherReason.trim()) {
      setError('Please enter the custom absence reason.')
      return
    }
    onSave({
      absenceReason: reason,
      absenceReasonOther: reason === 'Other' ? otherReason.trim() : undefined,
      remarks: remarks.trim() || undefined,
      countInReport,
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Record Absence Reason</DialogTitle>
          <DialogDescription>
            Specify the reason and reporting rule for this student&apos;s absence.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-[var(--color-surface)] p-3 border border-[var(--color-border)] text-sm">
            <div>
              <p className="text-xs text-[var(--color-muted)]">Student Name</p>
              <p className="font-semibold text-[var(--color-foreground)]">{studentName}</p>
            </div>
            <div>
              <p className="text-xs text-[var(--color-muted)]">Grade &amp; Section</p>
              <p className="font-semibold text-[var(--color-foreground)]">
                {formatAttendanceGrade(grade)} - {section}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs text-[var(--color-muted)]">Attendance Date</p>
              <p className="font-medium">{formatDate(date)}</p>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">
              Absence Reason <span className="text-rose-500">*</span>
            </label>
            <Select value={reason} onValueChange={handleReasonChange}>
              <SelectTrigger>
                <SelectValue placeholder="Select absence reason" />
              </SelectTrigger>
              <SelectContent>
                {fallbackReasons.map((r) => (
                  <SelectItem key={r.key || r.label} value={r.label}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {reason === 'Other' && (
            <Input
              label="Custom Absence Reason"
              placeholder="Enter custom absence reason"
              value={otherReason}
              onChange={(e) => {
                setOtherReason(e.target.value)
                setError('')
              }}
              required
            />
          )}

          <div className="rounded-xl border border-[var(--color-border)] p-3 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">Count Absence in Attendance Report</p>
                <p className="text-xs text-[var(--color-muted)]">
                  {countInReport
                    ? 'Included in reportable attendance days and reduces attendance percentage.'
                    : 'Excluded absence.'}
                </p>
              </div>
              <Switch checked={countInReport} onCheckedChange={setCountInReport} />
            </div>
            {!countInReport && (
              <div className="rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-xs text-blue-800">
                This absence will be excluded from the attendance percentage calculation.
              </div>
            )}
          </div>

          <Textarea
            label="Additional Remarks"
            placeholder="Optional notes or parent/coach confirmation..."
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            rows={2}
          />

          {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSave}>
            Save Reason
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function LateReasonDialog({
  open,
  onOpenChange,
  studentName,
  grade,
  section,
  date,
  lateReasons,
  defaultScheduledTime,
  lateMonitor,
  initialValues,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  studentName: string
  grade: string
  section: string
  date: string
  lateReasons: string[]
  defaultScheduledTime: string
  lateMonitor?: LateMonitorSummary
  initialValues?: Partial<LateFormValues>
  onSave: (values: LateFormValues) => void
}) {
  const options = lateReasons.length ? lateReasons : [...LATE_REASON_DEFAULTS]
  const [reason, setReason] = useState('')
  const [otherReason, setOtherReason] = useState('')
  const [scheduledTime, setScheduledTime] = useState('08:00')
  const [actualTime, setActualTime] = useState('08:15')
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState('')
  const lateOptsRef = useRef(options)
  lateOptsRef.current = options
  const lateInitRef = useRef(initialValues)
  lateInitRef.current = initialValues

  useEffect(() => {
    if (!open) return
    const init = lateInitRef.current
    const sched = init?.scheduledArrivalTime || defaultScheduledTime || '08:00'
    let act = init?.actualArrivalTime || ''
    if (!act) {
      const [hh, mm] = sched.split(':').map(Number)
      const tot = Math.min(23 * 60 + 59, (hh || 8) * 60 + (mm || 0) + 15)
      act = `${String(Math.floor(tot / 60)).padStart(2, '0')}:${String(tot % 60).padStart(2, '0')}`
    }
    setReason(init?.lateReason || lateOptsRef.current[0] || 'Traffic Delay')
    setOtherReason(init?.lateReasonOther || '')
    setScheduledTime(sched)
    setActualTime(act)
    setRemarks(init?.remarks || '')
    setError('')
  }, [open, studentName, date, defaultScheduledTime])

  const minutesLate = computeClientMinutesLate(scheduledTime, actualTime)

  const handleSave = () => {
    if (!reason.trim()) {
      setError('Please select a late reason.')
      return
    }
    if (reason === 'Other' && !otherReason.trim()) {
      setError('Please specify the custom late reason.')
      return
    }
    if (!actualTime) {
      setError('Please enter actual arrival time.')
      return
    }
    onSave({
      lateReason: reason,
      lateReasonOther: reason === 'Other' ? otherReason.trim() : undefined,
      scheduledArrivalTime: scheduledTime,
      actualArrivalTime: actualTime,
      minutesLate,
      remarks: remarks.trim() || undefined,
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-orange-600" /> Record Late Arrival
          </DialogTitle>
          <DialogDescription>
            Record arrival timing and reason for punctuality tracking.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-[var(--color-surface)] p-3 border border-[var(--color-border)] text-sm">
            <div>
              <p className="text-xs text-[var(--color-muted)]">Student</p>
              <p className="font-semibold">{studentName}</p>
            </div>
            <div>
              <p className="text-xs text-[var(--color-muted)]">Grade &amp; Section</p>
              <p className="font-semibold">
                {formatAttendanceGrade(grade)} - {section}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs text-[var(--color-muted)]">Date</p>
              <p className="font-medium">{formatDate(date)}</p>
            </div>
          </div>

          {lateMonitor && (lateMonitor.weekCount > 0 || lateMonitor.monthCount > 0 || lateMonitor.termCount > 0) && (
            <div
              className={`rounded-xl border p-3 text-xs space-y-1 ${
                lateMonitor.exceedsThreshold
                  ? 'border-orange-300 bg-orange-50 text-orange-900'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)]'
              }`}
            >
              <div className="flex items-center justify-between font-semibold">
                <span className="flex items-center gap-1.5">
                  {lateMonitor.exceedsThreshold && <AlertTriangle className="h-3.5 w-3.5 text-orange-600" />}
                  Late Punctuality History
                </span>
                {lateMonitor.exceedsThreshold && (
                  <Badge variant="outline" className="border-orange-300 bg-orange-100 text-orange-800">
                    Frequent Late
                  </Badge>
                )}
              </div>
              <p>
                Week: <strong>{lateMonitor.weekCount}</strong> · Month:{' '}
                <strong>{lateMonitor.monthCount}</strong> · Term:{' '}
                <strong>{lateMonitor.termCount}</strong> · Total:{' '}
                <strong>{lateMonitor.totalMinutesLate} min</strong>
              </p>
              {lateMonitor.frequentReasons.length > 0 && (
                <p className="text-[11px] opacity-85">
                  Top reasons: {lateMonitor.frequentReasons.join(', ')}
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-1.5">
              Late Reason <span className="text-rose-500">*</span>
            </label>
            <Select value={reason} onValueChange={(v) => { setReason(v); setError('') }}>
              <SelectTrigger>
                <SelectValue placeholder="Select late reason" />
              </SelectTrigger>
              <SelectContent>
                {options.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {reason === 'Other' && (
            <Input
              label="Custom Late Reason"
              placeholder="Specify custom late reason"
              value={otherReason}
              onChange={(e) => { setOtherReason(e.target.value); setError('') }}
              required
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <Input
              label="Scheduled Arrival"
              type="time"
              value={scheduledTime}
              onChange={(e) => setScheduledTime(e.target.value)}
            />
            <Input
              label="Actual Arrival"
              type="time"
              value={actualTime}
              onChange={(e) => setActualTime(e.target.value)}
              required
            />
            <div className="rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-center">
              <p className="text-[11px] text-orange-700">Minutes Late</p>
              <p className="text-base font-bold text-orange-800">{minutesLate} min</p>
            </div>
          </div>

          <Textarea
            label="Additional Remarks"
            placeholder="Optional arrival remarks..."
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            rows={2}
          />

          {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSave}>
            Save Late Details
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function AttendanceEditDialog({
  open,
  onOpenChange,
  record,
  settings,
  isSaving,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  record: AttendanceRecord | null
  settings?: AttendanceSettings
  isSaving?: boolean
  onSubmit: (payload: {
    status: MarkableAttendanceStatus
    absenceReason?: string
    absenceReasonOther?: string
    countInReport?: boolean
    lateReason?: string
    lateReasonOther?: string
    scheduledArrivalTime?: string
    actualArrivalTime?: string
    minutesLate?: number
    remarks?: string
  }) => void
}) {
  const absenceOptions = settings?.absenceReasons?.length
    ? settings.absenceReasons
    : ABSENCE_REASON_DEFAULTS.map((label) => ({
        key: label.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        label,
        defaultCountInReport: true,
        enabled: true,
      }))
  const lateOptions = settings?.lateReasons?.length ? settings.lateReasons : [...LATE_REASON_DEFAULTS]

  const [status, setStatus] = useState<MarkableAttendanceStatus>('present')
  const [absenceReason, setAbsenceReason] = useState('Medical / Illness')
  const [absenceReasonOther, setAbsenceReasonOther] = useState('')
  const [countInReport, setCountInReport] = useState(true)
  const [lateReason, setLateReason] = useState('Traffic Delay')
  const [lateReasonOther, setLateReasonOther] = useState('')
  const [scheduledTime, setScheduledTime] = useState('08:00')
  const [actualTime, setActualTime] = useState('08:15')
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState('')
  const editDefaultsRef = useRef({ absenceOptions, lateOptions, settings })
  editDefaultsRef.current = { absenceOptions, lateOptions, settings }

  useEffect(() => {
    if (!open || !record) return
    const { absenceOptions: aOpts, lateOptions: lOpts, settings: cfg } = editDefaultsRef.current
    const normStatus: MarkableAttendanceStatus =
      record.status === 'excused' ? 'absent' : (record.status as MarkableAttendanceStatus)
    setStatus(normStatus)
    setAbsenceReason(record.absenceReason || aOpts[0]?.label || 'Medical / Illness')
    setAbsenceReasonOther(record.absenceReasonOther || '')
    setCountInReport(
      record.status === 'excused' ? false : record.countInReport !== false,
    )
    setLateReason(record.lateReason || lOpts[0] || 'Traffic Delay')
    setLateReasonOther(record.lateReasonOther || '')
    setScheduledTime(record.scheduledArrivalTime || cfg?.defaultScheduledArrivalTime || '08:00')
    setActualTime(record.actualArrivalTime || '08:15')
    setRemarks(record.remarks || '')
    setError('')
  }, [open, record])

  if (!record) return null
  const minutesLate = computeClientMinutesLate(scheduledTime, actualTime)

  const handleSave = () => {
    if (status === 'absent') {
      if (!absenceReason) return setError('Absence reason is required.')
      if (absenceReason === 'Other' && !absenceReasonOther.trim()) {
        return setError('Custom absence reason is required.')
      }
      onSubmit({
        status,
        absenceReason,
        absenceReasonOther: absenceReason === 'Other' ? absenceReasonOther.trim() : undefined,
        countInReport,
        remarks: remarks.trim() || undefined,
      })
      return
    }
    if (status === 'late') {
      if (!lateReason) return setError('Late reason is required.')
      if (lateReason === 'Other' && !lateReasonOther.trim()) {
        return setError('Custom late reason is required.')
      }
      onSubmit({
        status,
        lateReason,
        lateReasonOther: lateReason === 'Other' ? lateReasonOther.trim() : undefined,
        scheduledArrivalTime: scheduledTime,
        actualArrivalTime: actualTime,
        minutesLate,
        remarks: remarks.trim() || undefined,
      })
      return
    }
    onSubmit({ status: 'present', remarks: remarks.trim() || undefined })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Attendance Record</DialogTitle>
          <DialogDescription>
            {record.studentName} · {formatAttendanceGrade(record.class)} - {record.section} ·{' '}
            {formatDate(record.date)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1.5">Attendance Status</label>
            <div className="grid grid-cols-3 gap-2">
              {(['present', 'absent', 'late'] as const).map((s) => (
                <Button
                  key={s}
                  type="button"
                  size="sm"
                  variant={status === s ? 'default' : 'outline'}
                  onClick={() => { setStatus(s); setError('') }}
                  className="capitalize"
                >
                  {s}
                </Button>
              ))}
            </div>
          </div>

          {status === 'absent' && (
            <div className="space-y-3 rounded-xl border border-[var(--color-border)] p-3">
              <div>
                <label className="block text-sm font-medium mb-1">Absence Reason</label>
                <Select
                  value={absenceReason}
                  onValueChange={(v) => {
                    setAbsenceReason(v)
                    const m = absenceOptions.find((x) => x.label === v)
                    if (m) setCountInReport(m.defaultCountInReport)
                  }}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {absenceOptions.map((r) => (
                      <SelectItem key={r.key || r.label} value={r.label}>{r.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {absenceReason === 'Other' && (
                <Input
                  label="Custom Reason"
                  value={absenceReasonOther}
                  onChange={(e) => setAbsenceReasonOther(e.target.value)}
                  required
                />
              )}
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium">Count Absence in Report</span>
                <Switch checked={countInReport} onCheckedChange={setCountInReport} />
              </div>
              {!countInReport && (
                <p className="text-xs text-blue-700 bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1.5">
                  This absence will be excluded from the attendance percentage calculation.
                </p>
              )}
            </div>
          )}

          {status === 'late' && (
            <div className="space-y-3 rounded-xl border border-[var(--color-border)] p-3">
              <div>
                <label className="block text-sm font-medium mb-1">Late Reason</label>
                <Select value={lateReason} onValueChange={setLateReason}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {lateOptions.map((r) => (
                      <SelectItem key={r} value={r}>{r}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {lateReason === 'Other' && (
                <Input
                  label="Custom Late Reason"
                  value={lateReasonOther}
                  onChange={(e) => setLateReasonOther(e.target.value)}
                  required
                />
              )}
              <div className="grid grid-cols-3 gap-2 items-end">
                <Input label="Scheduled" type="time" value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)} />
                <Input label="Actual" type="time" value={actualTime} onChange={(e) => setActualTime(e.target.value)} />
                <div className="rounded-lg bg-orange-50 border border-orange-200 p-2 text-center text-xs">
                  <span className="block text-orange-700">Late</span>
                  <strong className="text-orange-900">{minutesLate} min</strong>
                </div>
              </div>
            </div>
          )}

          <Textarea
            label="Remarks"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            rows={2}
          />

          {(record.history?.length || 0) > 0 && (
            <div className="rounded-xl border border-[var(--color-border)] p-3 space-y-2 max-h-40 overflow-y-auto">
              <p className="text-xs font-semibold flex items-center gap-1.5 text-[var(--color-muted)]">
                <History className="h-3.5 w-3.5" /> Change History
              </p>
              {[...(record.history || [])].reverse().map((h, i) => (
                <div key={i} className="text-xs border-b border-[var(--color-border)]/50 pb-1.5 last:border-none">
                  <p className="font-medium">
                    {h.changes || `${h.fromStatus || '-'} -> ${h.toStatus}`}
                    {h.reason ? ` (${h.reason})` : ''}
                  </p>
                  <p className="text-[11px] text-[var(--color-muted)]">
                    {h.changedBy} · {new Date(h.changedAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}

          {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" isLoading={isSaving} onClick={handleSave}>
            Save Changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function AttendanceSettingsDialog({
  open,
  onOpenChange,
  settings,
  isSaving,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  settings?: AttendanceSettings
  isSaving?: boolean
  onSave: (payload: Partial<AttendanceSettings>) => void
}) {
  const [reasons, setReasons] = useState<AbsenceReasonConfig[]>([])
  const [countLateAsAttended, setCountLateAsAttended] = useState(true)
  const [weekThr, setWeekThr] = useState(3)
  const [monthThr, setMonthThr] = useState(5)
  const [termThr, setTermThr] = useState(8)
  const [defaultArrival, setDefaultArrival] = useState('08:00')

  useEffect(() => {
    if (!open || !settings) return
    setReasons(settings.absenceReasons.map((r) => ({ ...r })))
    setCountLateAsAttended(settings.countLateAsAttended)
    setWeekThr(settings.repeatedLateThreshold.week)
    setMonthThr(settings.repeatedLateThreshold.month)
    setTermThr(settings.repeatedLateThreshold.term)
    setDefaultArrival(settings.defaultScheduledArrivalTime || '08:00')
  }, [open, settings])

  const handleToggleRule = (key: string, nextVal: boolean) => {
    setReasons((prev) =>
      prev.map((r) => (r.key === key ? { ...r, defaultCountInReport: nextVal } : r)),
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[var(--color-primary)]" /> Attendance Reporting Rules &amp; Late Thresholds
          </DialogTitle>
          <DialogDescription>
            Configure default report counting rules for each absence reason and repeated-late alert thresholds.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-2">
            <h4 className="text-sm font-semibold">Absence Reason Reporting Rules</h4>
            <div className="rounded-xl border border-[var(--color-border)] divide-y divide-[var(--color-border)]">
              {reasons.map((r) => (
                <div key={r.key} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                  <div>
                    <p className="font-medium">{r.label}</p>
                    <p className="text-xs text-[var(--color-muted)]">
                      {r.defaultCountInReport
                        ? 'Count Absence in Report = Yes (reduces attendance %)'
                        : 'Count Absence in Report = No (excluded from calculation)'}
                    </p>
                  </div>
                  <Switch
                    checked={r.defaultCountInReport}
                    onCheckedChange={(v) => handleToggleRule(r.key, v)}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--color-border)] p-4 space-y-4">
            <h4 className="text-sm font-semibold">Punctuality &amp; Repeated Late Monitoring</h4>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">Count Late Arrivals as Attended</p>
                <p className="text-xs text-[var(--color-muted)]">
                  Late marks count in punctuality monitoring and count as attended days by default.
                </p>
              </div>
              <Switch checked={countLateAsAttended} onCheckedChange={setCountLateAsAttended} />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Input
                label="Week Threshold"
                type="number"
                min={1}
                value={weekThr}
                onChange={(e) => setWeekThr(Number(e.target.value) || 1)}
              />
              <Input
                label="Month Threshold"
                type="number"
                min={1}
                value={monthThr}
                onChange={(e) => setMonthThr(Number(e.target.value) || 1)}
              />
              <Input
                label="Term Threshold"
                type="number"
                min={1}
                value={termThr}
                onChange={(e) => setTermThr(Number(e.target.value) || 1)}
              />
              <Input
                label="Fallback Arrival"
                type="time"
                value={defaultArrival}
                onChange={(e) => setDefaultArrival(e.target.value)}
              />
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            isLoading={isSaving}
            onClick={() =>
              onSave({
                absenceReasons: reasons,
                countLateAsAttended,
                repeatedLateThreshold: { week: weekThr, month: monthThr, term: termThr },
                defaultScheduledArrivalTime: defaultArrival,
              })
            }
          >
            Save Rules
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
