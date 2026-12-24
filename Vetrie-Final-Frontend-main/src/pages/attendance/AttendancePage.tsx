import { useState, useEffect, useMemo } from 'react'
import {
  AlertTriangle,
  CheckCircle,
  Clock,
  Info,
  Pencil,
  Save,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react'
import type {
  MarkAttendanceEntryPayload,
  MarkableAttendanceStatus,
} from '@/features/academics/types/attendance'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useClassCatalog } from '@/features/school/hooks/useSchool'
import {
  useAttendanceSession,
  useAttendanceSummary,
  useAttendanceMutations,
} from '@/features/academics/hooks/useAcademics'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import {
  AbsentReasonDialog,
  AttendanceSettingsDialog,
  LateReasonDialog,
  type AbsentFormValues,
  type LateFormValues,
} from '@/features/academics/components/attendance/AttendanceReasonDialogs'
import { AttendanceHistoryPanel } from '@/features/academics/components/attendance/AttendanceHistoryPanel'
import { formatAttendanceGrade } from '@/features/academics/utils/attendanceUtils'
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  MobileFilters,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  UserAvatar,
} from '@/components/ui'

const STATUS_OPTIONS: {
  value: MarkableAttendanceStatus
  label: string
  icon: typeof CheckCircle
}[] = [
  { value: 'present', label: 'Present', icon: CheckCircle },
  { value: 'absent', label: 'Absent', icon: XCircle },
  { value: 'late', label: 'Late', icon: Clock },
]

interface RowMarkDraft {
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
  isHistoricalExcused?: boolean
}

export default function AttendancePage() {
  const scope = useTenantScope()
  const { user } = useAuth()
  const { can } = usePermissions()
  const today = new Date().toISOString().split('T')[0]
  const [tab, setTab] = useState('mark')
  const [date, setDate] = useState(today)
  const { data: catalog = [] } = useClassCatalog(scope)
  const classOptions = useMemo(() => [...new Set(catalog.map((c) => c.class))], [catalog])
  const [classFilter, setClassFilter] = useState('')
  const [sectionFilter, setSectionFilter] = useState('')
  const [marks, setMarks] = useState<Record<string, RowMarkDraft>>({})
  const [validationError, setValidationError] = useState('')

  // Popup state for Absent or Late reason entry
  const [absentTargetId, setAbsentTargetId] = useState<string | null>(null)
  const [lateTargetId, setLateTargetId] = useState<string | null>(null)
  const [bulkAbsentMode, setBulkAbsentMode] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)

  useEffect(() => {
    if (!classFilter && classOptions[0]) setClassFilter(classOptions[0])
  }, [classOptions, classFilter])

  const sectionOptions = useMemo(
    () => catalog.filter((c) => c.class === classFilter).map((c) => c.section),
    [catalog, classFilter],
  )

  useEffect(() => {
    if (sectionOptions.length && !sectionOptions.includes(sectionFilter)) {
      setSectionFilter(sectionOptions[0])
    }
  }, [sectionOptions, sectionFilter])

  const sessionScope = { ...scope, date, class: classFilter, section: sectionFilter }
  const { data: session, isLoading: sessionLoading } = useAttendanceSession(sessionScope)
  const { data: summary } = useAttendanceSummary(sessionScope)
  const { mark, saveSettings } = useAttendanceMutations()

  useEffect(() => {
    if (!session) return
    const initial: Record<string, RowMarkDraft> = {}
    session.students.forEach((s) => {
      const existing = session.records.find((r) => r.studentId === s.id)
      if (existing) {
        const isHistExcused = existing.status === 'excused'
        initial[s.id] = {
          status: isHistExcused ? 'absent' : (existing.status as MarkableAttendanceStatus),
          absenceReason:
            existing.absenceReason ||
            (isHistExcused ? existing.remarks || 'Personal Leave' : undefined),
          absenceReasonOther: existing.absenceReasonOther,
          countInReport: isHistExcused ? false : existing.countInReport !== false,
          lateReason: existing.lateReason,
          lateReasonOther: existing.lateReasonOther,
          scheduledArrivalTime: existing.scheduledArrivalTime || session.scheduledArrivalTime,
          actualArrivalTime: existing.actualArrivalTime,
          minutesLate: existing.minutesLate,
          remarks: existing.remarks,
          isHistoricalExcused: isHistExcused,
        }
      } else {
        initial[s.id] = { status: 'present', countInReport: true }
      }
    })
    setMarks(initial)
    setValidationError('')
  }, [session])

  const handleSelectStatus = (studentId: string, nextStatus: MarkableAttendanceStatus) => {
    setValidationError('')
    if (nextStatus === 'present') {
      setMarks((m) => ({
        ...m,
        [studentId]: { status: 'present', countInReport: true },
      }))
      return
    }
    if (nextStatus === 'absent') {
      setBulkAbsentMode(false)
      setAbsentTargetId(studentId)
      return
    }
    if (nextStatus === 'late') {
      setLateTargetId(studentId)
    }
  }

  const handleMarkAllPresent = () => {
    if (!session) return
    setValidationError('')
    const next: Record<string, RowMarkDraft> = {}
    session.students.forEach((s) => {
      next[s.id] = { status: 'present', countInReport: true }
    })
    setMarks(next)
  }

  const handleMarkAllAbsentOpen = () => {
    if (!session?.students.length) return
    setBulkAbsentMode(true)
    setAbsentTargetId(session.students[0].id)
  }

  const handleSaveAbsentReason = (values: AbsentFormValues) => {
    if (!session) return
    if (bulkAbsentMode) {
      const next: Record<string, RowMarkDraft> = {}
      session.students.forEach((s) => {
        next[s.id] = {
          status: 'absent',
          absenceReason: values.absenceReason,
          absenceReasonOther: values.absenceReasonOther,
          countInReport: values.countInReport,
          remarks: values.remarks,
        }
      })
      setMarks(next)
      setBulkAbsentMode(false)
      return
    }
    if (!absentTargetId) return
    setMarks((m) => ({
      ...m,
      [absentTargetId]: {
        status: 'absent',
        absenceReason: values.absenceReason,
        absenceReasonOther: values.absenceReasonOther,
        countInReport: values.countInReport,
        remarks: values.remarks,
      },
    }))
  }

  const handleSaveLateDetails = (values: LateFormValues) => {
    if (!lateTargetId) return
    setMarks((m) => ({
      ...m,
      [lateTargetId]: {
        status: 'late',
        lateReason: values.lateReason,
        lateReasonOther: values.lateReasonOther,
        scheduledArrivalTime: values.scheduledArrivalTime,
        actualArrivalTime: values.actualArrivalTime,
        minutesLate: values.minutesLate,
        remarks: values.remarks,
        countInReport: true,
      },
    }))
  }

  const handleSaveAttendance = () => {
    if (!session) return
    setValidationError('')

    const entries: MarkAttendanceEntryPayload[] = []
    for (const s of session.students) {
      const draft = marks[s.id] ?? { status: 'present', countInReport: true }
      const fullName = `${s.firstName} ${s.lastName}`.trim()

      if (draft.status === 'absent' && !draft.absenceReason) {
        setValidationError(`Please provide an absence reason for ${fullName}.`)
        setAbsentTargetId(s.id)
        return
      }
      if (draft.status === 'late' && !draft.lateReason) {
        setValidationError(`Please provide a late arrival reason for ${fullName}.`)
        setLateTargetId(s.id)
        return
      }

      entries.push({
        studentId: s.id,
        studentName: fullName,
        rollNumber: s.rollNumber,
        status: draft.status,
        absenceReason: draft.absenceReason,
        absenceReasonOther: draft.absenceReasonOther,
        countInReport: draft.countInReport,
        lateReason: draft.lateReason,
        lateReasonOther: draft.lateReasonOther,
        scheduledArrivalTime: draft.scheduledArrivalTime,
        actualArrivalTime: draft.actualArrivalTime,
        minutesLate: draft.minutesLate,
        remarks: draft.remarks,
      })
    }

    mark.mutate({
      tenantId: scope.tenantId,
      schoolId: scope.schoolId,
      date,
      class: classFilter,
      section: sectionFilter,
      markedBy: user ? `${user.firstName} ${user.lastName}` : undefined,
      records: entries,
    })
  }

  const absentTargetStudent = session?.students.find((s) => s.id === absentTargetId)
  const lateTargetStudent = session?.students.find((s) => s.id === lateTargetId)
  const canConfigureRules = can('attendance.update') || can('attendance.create')

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance"
        description="Mark daily attendance, track late punctuality, and review Day, Week, Month & Term history."
        actions={
          canConfigureRules ? (
            <Button size="sm" variant="outline" onClick={() => setSettingsOpen(true)}>
              <SlidersHorizontal className="h-4 w-4 mr-1.5" /> Reporting Rules
            </Button>
          ) : undefined
        }
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="mark">Mark Attendance</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        <TabsContent value="mark" className="space-y-6 mt-6">
          <Card>
            <CardContent className="p-6 space-y-6">
              <MobileFilters title="Attendance Filters" activeCount={3}>
                <Input
                  type="date"
                  label="Date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-44"
                />
                <div className="space-y-1">
                  <label className="hidden md:block text-xs font-medium text-[var(--color-muted)]">Grade</label>
                  <Select value={classFilter} onValueChange={setClassFilter}>
                    <SelectTrigger className="w-36 h-9"><SelectValue placeholder="Select Grade" /></SelectTrigger>
                    <SelectContent>
                      {classOptions.map((c) => (
                        <SelectItem key={c} value={c}>{formatAttendanceGrade(c)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="hidden md:block text-xs font-medium text-[var(--color-muted)]">Section</label>
                  <Select value={sectionFilter} onValueChange={setSectionFilter}>
                    <SelectTrigger className="w-32 h-9"><SelectValue placeholder="Section" /></SelectTrigger>
                    <SelectContent>
                      {sectionOptions.map((s) => (
                        <SelectItem key={s} value={s}>Section {s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </MobileFilters>

              {session?.isHolidayOrWeeklyOff && (
                <div className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-900 flex items-center gap-2">
                  <Info className="h-4 w-4 shrink-0 text-orange-600" />
                  <span>
                    {session.holidayName
                      ? `Scheduled Holiday (${session.holidayName}). `
                      : 'Configured Weekly Off. '}
                    Holiday and weekly off dates are excluded from attendance working day calculations.
                  </span>
                </div>
              )}

              {summary && summary.total > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div className="rounded-xl bg-emerald-500/10 p-3 text-center">
                    <p className="text-2xl font-bold text-emerald-700">{summary.present}</p>
                    <p className="text-xs text-[var(--color-muted)]">Present</p>
                  </div>
                  <div className="rounded-xl bg-rose-500/10 p-3 text-center">
                    <p className="text-2xl font-bold text-rose-700">{summary.absent}</p>
                    <p className="text-xs text-[var(--color-muted)]">Absent (Counted)</p>
                  </div>
                  <div className="rounded-xl bg-blue-500/10 p-3 text-center">
                    <p className="text-2xl font-bold text-blue-700">{summary.excludedAbsences ?? 0}</p>
                    <p className="text-xs text-[var(--color-muted)]">Excluded Absences</p>
                  </div>
                  <div className="rounded-xl bg-orange-500/10 p-3 text-center">
                    <p className="text-2xl font-bold text-orange-700">{summary.late}</p>
                    <p className="text-xs text-[var(--color-muted)]">Late</p>
                  </div>
                  <div className="rounded-xl bg-[var(--color-primary)]/10 p-3 text-center">
                    <p className="text-2xl font-bold text-[var(--color-primary)]">{summary.percentage}%</p>
                    <p className="text-xs text-[var(--color-muted)]">Attendance %</p>
                  </div>
                </div>
              )}

              {can('attendance.create') && session && session.students.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={handleMarkAllPresent}>
                      Mark All Present
                    </Button>
                    <Button size="sm" variant="outline" onClick={handleMarkAllAbsentOpen}>
                      Mark All Absent
                    </Button>
                  </div>
                  {session.scheduledArrivalTime && (
                    <span className="text-xs text-[var(--color-muted)] flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> Scheduled Arrival: <strong>{session.scheduledArrivalTime}</strong>
                    </span>
                  )}
                </div>
              )}

              {validationError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
                  {validationError}
                </div>
              )}

              {sessionLoading ? (
                <p className="text-sm text-[var(--color-muted)] py-8 text-center">Loading students...</p>
              ) : !session?.students.length ? (
                <p className="text-sm text-[var(--color-muted)] py-8 text-center">
                  No active students in {formatAttendanceGrade(classFilter)} - {sectionFilter}.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {session.students.map((student) => {
                    const draft = marks[student.id] ?? { status: 'present', countInReport: true }
                    const lateMon = session.lateMonitoring?.[student.id]
                    return (
                      <div
                        key={student.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] p-4"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-3 flex-wrap">
                            <UserAvatar
                              avatarUrl={student.avatarUrl || student.photographUrl}
                              firstName={student.firstName}
                              lastName={student.lastName}
                              size="sm"
                            />
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-medium">{student.firstName} {student.lastName}</p>
                                {lateMon?.exceedsThreshold && (
                                  <Badge
                                    variant="outline"
                                    className="border-orange-300 bg-orange-50 text-orange-800 text-[10px]"
                                  >
                                    <AlertTriangle className="h-3 w-3 mr-1" /> Frequent Late ({lateMon.monthCount} mo)
                                  </Badge>
                                )}
                              </div>
                              <p className="text-xs text-[var(--color-muted)]">
                                {formatAttendanceGrade(student.class)}-{student.section}
                                {student.rollNumber ? ` · Roll ${student.rollNumber}` : ''}
                              </p>
                            </div>
                          </div>

                          {draft.status === 'absent' && draft.absenceReason && (
                            <div className="flex items-center gap-2 pl-10 flex-wrap text-xs">
                              <Badge
                                variant="outline"
                                className={
                                  draft.countInReport === false
                                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                                    : 'border-rose-200 bg-rose-50 text-rose-700'
                                }
                              >
                                {draft.absenceReason === 'Other' && draft.absenceReasonOther
                                  ? `Other: ${draft.absenceReasonOther}`
                                  : draft.absenceReason}
                                {' · '}
                                {draft.countInReport === false ? 'Excluded' : 'Counted'}
                              </Badge>
                              {can('attendance.create') && (
                                <button
                                  type="button"
                                  onClick={() => { setBulkAbsentMode(false); setAbsentTargetId(student.id) }}
                                  className="text-[var(--color-primary)] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Pencil className="h-3 w-3" /> Edit reason
                                </button>
                              )}
                            </div>
                          )}

                          {draft.status === 'late' && draft.lateReason && (
                            <div className="flex items-center gap-2 pl-10 flex-wrap text-xs">
                              <Badge variant="outline" className="border-orange-200 bg-orange-50 text-orange-700">
                                {draft.lateReason === 'Other' && draft.lateReasonOther
                                  ? `Other: ${draft.lateReasonOther}`
                                  : draft.lateReason}
                                {draft.minutesLate != null ? ` · ${draft.minutesLate} min late` : ''}
                                {draft.actualArrivalTime ? ` (${draft.actualArrivalTime})` : ''}
                              </Badge>
                              {can('attendance.create') && (
                                <button
                                  type="button"
                                  onClick={() => setLateTargetId(student.id)}
                                  className="text-[var(--color-primary)] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Pencil className="h-3 w-3" /> Edit late info
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {STATUS_OPTIONS.map(({ value, label, icon: Icon }) => {
                            const selected = draft.status === value
                            return (
                              <Button
                                key={value}
                                size="sm"
                                variant={selected ? 'default' : 'outline'}
                                disabled={!can('attendance.create')}
                                onClick={() => handleSelectStatus(student.id, value)}
                              >
                                <Icon className="h-3.5 w-3.5 mr-1" />{label}
                              </Button>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {can('attendance.create') && session && session.students.length > 0 && (
                <Button onClick={handleSaveAttendance} isLoading={mark.isPending} className="w-full sm:w-auto">
                  <Save className="h-4 w-4 mr-2" /> Save Attendance
                </Button>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history" className="mt-6">
          <AttendanceHistoryPanel />
        </TabsContent>
      </Tabs>

      <AbsentReasonDialog
        open={Boolean(absentTargetId)}
        onOpenChange={(v) => {
          if (!v) {
            setAbsentTargetId(null)
            setBulkAbsentMode(false)
          }
        }}
        studentName={
          bulkAbsentMode
            ? `All Students (${session?.students.length ?? 0})`
            : absentTargetStudent
              ? `${absentTargetStudent.firstName} ${absentTargetStudent.lastName}`.trim()
              : ''
        }
        grade={classFilter}
        section={sectionFilter}
        date={date}
        reasonOptions={session?.settings?.absenceReasons ?? []}
        initialValues={bulkAbsentMode ? undefined : absentTargetId ? marks[absentTargetId] : undefined}
        onSave={handleSaveAbsentReason}
      />

      <LateReasonDialog
        open={Boolean(lateTargetId)}
        onOpenChange={(v) => {
          if (!v) setLateTargetId(null)
        }}
        studentName={
          lateTargetStudent
            ? `${lateTargetStudent.firstName} ${lateTargetStudent.lastName}`.trim()
            : ''
        }
        grade={classFilter}
        section={sectionFilter}
        date={date}
        lateReasons={session?.settings?.lateReasons ?? []}
        defaultScheduledTime={session?.scheduledArrivalTime || '08:00'}
        lateMonitor={lateTargetId ? session?.lateMonitoring?.[lateTargetId] : undefined}
        initialValues={lateTargetId ? marks[lateTargetId] : undefined}
        onSave={handleSaveLateDetails}
      />

      <AttendanceSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        settings={session?.settings}
        isSaving={saveSettings.isPending}
        onSave={(payload) =>
          saveSettings.mutate(payload, { onSuccess: () => setSettingsOpen(false) })
        }
      />
    </div>
  )
}
