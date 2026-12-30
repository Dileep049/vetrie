import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CalendarDays,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Pencil,
  SlidersHorizontal,
} from 'lucide-react'
import type {
  AttendanceHistoryView,
  AttendanceMatrixRow,
  AttendanceRecord,
  AttendanceSettings,
} from '../../types/attendance'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useAppBranding } from '@/features/setup/hooks/useSchoolBranding'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useClassCatalog, useStudents } from '@/features/school/hooks/useSchool'
import { useAttendanceHistoryReport, useAttendanceMutations } from '../../hooks/useAcademics'
import { AttendanceStatusBadge } from '../StatusBadges'
import { AttendanceEditDialog, AttendanceSettingsDialog } from './AttendanceReasonDialogs'
import {
  ABSENCE_REASON_DEFAULTS,
  exportAttendanceExcel,
  exportAttendancePdf,
  formatAttendanceGrade,
} from '../../utils/attendanceUtils'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Badge,
  Button,
  Card,
  CardContent,
  DataTable,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@/components/ui'

const VIEW_TABS: Array<{ id: AttendanceHistoryView; label: string }> = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'term', label: 'Term' },
]

function MatrixCellBadge({
  cell,
  isHoliday,
}: {
  cell?: AttendanceMatrixRow['daily'][string]
  isHoliday?: boolean
}) {
  if (isHoliday) {
    return (
      <span
        title="Holiday / Weekly Off"
        className="inline-flex h-6 w-7 items-center justify-center rounded bg-slate-100 text-[10px] font-medium text-slate-400"
      >
        —
      </span>
    )
  }
  if (!cell) {
    return (
      <span className="inline-flex h-6 w-7 items-center justify-center rounded border border-dashed border-slate-200 text-[10px] text-slate-400">
        ·
      </span>
    )
  }
  if (cell.displayBadge === 'present') {
    return (
      <span
        title="Present"
        className="inline-flex h-6 w-7 items-center justify-center rounded bg-emerald-100 text-[10px] font-bold text-emerald-700"
      >
        P
      </span>
    )
  }
  if (cell.displayBadge === 'late') {
    return (
      <span
        title={`Late${cell.minutesLate ? ` (${cell.minutesLate}m)` : ''}${cell.reason ? ` · ${cell.reason}` : ''}`}
        className="inline-flex h-6 w-7 items-center justify-center rounded bg-orange-100 text-[10px] font-bold text-orange-700"
      >
        L
      </span>
    )
  }
  if (cell.displayBadge === 'excluded_absence') {
    return (
      <span
        title={`Excluded Absence${cell.reason ? ` · ${cell.reason}` : ''}`}
        className="inline-flex h-6 w-7 items-center justify-center rounded bg-blue-100 text-[10px] font-bold text-blue-700"
      >
        E
      </span>
    )
  }
  return (
    <span
      title={`Absent${cell.reason ? ` · ${cell.reason}` : ''}`}
      className="inline-flex h-6 w-7 items-center justify-center rounded bg-rose-100 text-[10px] font-bold text-rose-700"
    >
      A
    </span>
  )
}

export function AttendanceHistoryPanel() {
  const scope = useTenantScope()
  const { user } = useAuth()
  const { branding } = useAppBranding()
  const schoolExportHeader = useMemo(
    () => ({
      name: branding?.schoolName || user?.schoolName,
      address: branding?.address,
      phone: branding?.phone,
      email: branding?.email,
    }),
    [branding?.schoolName, branding?.address, branding?.phone, branding?.email, user?.schoolName],
  )
  const { can } = usePermissions()
  const today = new Date().toISOString().slice(0, 10)

  const [view, setView] = useState<AttendanceHistoryView>('day')
  const [academicYear, setAcademicYear] = useState('all')
  const [grade, setGrade] = useState('all')
  const [section, setSection] = useState('all')
  const [studentId, setStudentId] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [date, setDate] = useState(today)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [termId, setTermId] = useState('all')
  const [absenceReason, setAbsenceReason] = useState('all')
  const [frequentlyLateOnly, setFrequentlyLateOnly] = useState(false)
  const [search, setSearch] = useState('')
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)

  const { data: catalog = [] } = useClassCatalog(scope)
  const { data: studentsRes } = useStudents({ ...scope, limit: 500 })
  const allStudents = useMemo(() => studentsRes?.data ?? [], [studentsRes?.data])
  const canEdit = can('attendance.create') || can('attendance.update')
  const canConfigureRules = can('attendance.update') || can('attendance.create')

  const { data: report, isLoading, isError, refetch } = useAttendanceHistoryReport({
    ...scope,
    view,
    academicYear: academicYear !== 'all' ? academicYear : undefined,
    grade: grade !== 'all' ? grade : undefined,
    section: section !== 'all' ? section : undefined,
    studentId: studentId !== 'all' ? studentId : undefined,
    status: statusFilter !== 'all' ? statusFilter : undefined,
    date,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
    termId: termId !== 'all' ? termId : undefined,
    absenceReason: absenceReason !== 'all' ? absenceReason : undefined,
    frequentlyLateOnly,
    search: search || undefined,
  })

  const { updateRecord, saveSettings } = useAttendanceMutations()

  const gradeList = useMemo(() => {
    const raw = [
      ...(report?.gradeOptions ?? []),
      ...catalog.map((c) => c.class),
    ].filter(Boolean)
    return [...new Set(raw)]
  }, [report?.gradeOptions, catalog])

  const sectionList = useMemo(() => {
    const matching =
      grade === 'all' ? catalog : catalog.filter((c) => c.class === grade)
    return [...new Set(matching.map((c) => c.section).filter(Boolean))]
  }, [catalog, grade])

  const studentOptions = useMemo(() => {
    return allStudents.filter((s) => {
      if (grade !== 'all' && s.class !== grade) return false
      if (section !== 'all' && s.section !== section) return false
      return true
    })
  }, [allStudents, grade, section])

  const holidayDateSet = useMemo(
    () => new Set((report?.holidays ?? []).map((h) => h.date)),
    [report?.holidays],
  )
  const workingDateSet = useMemo(
    () => new Set(report?.workingDates ?? []),
    [report?.workingDates],
  )

  const absenceReasonFilterOptions = useMemo(() => {
    const fromSettings = report?.settings?.absenceReasons?.map((r) => r.label) ?? []
    return fromSettings.length ? fromSettings : [...ABSENCE_REASON_DEFAULTS]
  }, [report?.settings?.absenceReasons])

  const dayColumns: TableColumn<AttendanceRecord>[] = useMemo(
    () => [
      { id: 'date', header: 'Date', sortable: true, cell: (row) => formatDate(row.date) },
      {
        id: 'studentName',
        header: 'Student Name',
        accessorKey: 'studentName',
        sortable: true,
        cell: (row) => {
          const lm = report?.lateMonitoring?.[row.studentId]
          return (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-medium">{row.studentName}</span>
              {lm?.exceedsThreshold && (
                <Badge
                  variant="outline"
                  className="border-orange-300 bg-orange-50 text-orange-700 text-[10px] px-1.5 py-0"
                  title={`Week: ${lm.weekCount} | Month: ${lm.monthCount} | Term: ${lm.termCount}`}
                >
                  <AlertTriangle className="h-2.5 w-2.5 mr-0.5" /> Frequent Late ({lm.monthCount}m)
                </Badge>
              )}
            </div>
          )
        },
      },
      {
        id: 'grade',
        header: 'Grade',
        sortable: true,
        cell: (row) => formatAttendanceGrade(row.class),
      },
      { id: 'section', header: 'Section', accessorKey: 'section' },
      { id: 'rollNumber', header: 'Roll Number', accessorKey: 'rollNumber', cell: (r) => r.rollNumber || '—' },
      {
        id: 'status',
        header: 'Status',
        cell: (row) => (
          <AttendanceStatusBadge
            status={row.status}
            countInReport={row.countInReport}
            displayBadge={row.displayBadge}
          />
        ),
      },
      { id: 'reason', header: 'Reason', cell: (row) => row.reason || '—' },
      {
        id: 'actualArrivalTime',
        header: 'Arrival Time',
        cell: (row) => row.actualArrivalTime || '—',
      },
      {
        id: 'minutesLate',
        header: 'Minutes Late',
        cell: (row) => (row.minutesLate != null ? `${row.minutesLate} min` : '—'),
      },
      {
        id: 'countInReport',
        header: 'Counted in Report',
        cell: (row) =>
          row.countInReport === false || row.isHistoricalExcused ? (
            <span className="text-xs font-medium text-blue-700">No (Excluded)</span>
          ) : (
            <span className="text-xs font-medium text-emerald-700">Yes</span>
          ),
      },
      { id: 'remarks', header: 'Remarks', cell: (row) => row.remarks || '—' },
      {
        id: 'markedBy',
        header: 'Marked By',
        cell: (row) => (
          <div className="text-xs">
            <p>{row.markedBy || '—'}</p>
            {row.updatedBy && (
              <p className="text-[11px] text-[var(--color-muted)]">Edited by {row.updatedBy}</p>
            )}
          </div>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: (row) =>
          canEdit ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setEditingRecord(row)}
              aria-label={`Edit attendance for ${row.studentName}`}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          ) : (
            '—'
          ),
      },
    ],
    [canEdit, report?.lateMonitoring],
  )

  const summary = report?.summary

  const handleResetFilters = () => {
    setAcademicYear('all')
    setGrade('all')
    setSection('all')
    setStudentId('all')
    setStatusFilter('all')
    setDate(today)
    setStartDate('')
    setEndDate('')
    setTermId('all')
    setAbsenceReason('all')
    setFrequentlyLateOnly(false)
    setSearch('')
  }

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Views + Export + Rules */}
      <Card>
        <CardContent className="p-5 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1 w-fit">
              {VIEW_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setView(t.id)
                    setStartDate('')
                    setEndDate('')
                  }}
                  className={`px-4 py-1.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                    view === t.id
                      ? 'bg-[var(--color-primary)] text-white shadow-xs'
                      : 'text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {report?.range && (
                <span className="text-xs text-[var(--color-muted)] flex items-center gap-1 mr-2">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {formatDate(report.range.startDate)} – {formatDate(report.range.endDate)}
                </span>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={!report}
                onClick={() => report && exportAttendanceExcel(report, `attendance-${view}`, schoolExportHeader)}
              >
                <FileSpreadsheet className="h-4 w-4 mr-1.5 text-emerald-700" /> Export Excel
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!report}
                onClick={() => report && exportAttendancePdf(report, `attendance-${view}`, schoolExportHeader)}
              >
                <FileText className="h-4 w-4 mr-1.5 text-rose-700" /> Export PDF
              </Button>
              {canConfigureRules && (
                <Button size="sm" variant="outline" onClick={() => setSettingsOpen(true)}>
                  <SlidersHorizontal className="h-4 w-4 mr-1.5" /> Reporting Rules
                </Button>
              )}
            </div>
          </div>

          {/* Comprehensive Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--color-muted)] mb-1">Academic Year</label>
              <Select value={academicYear} onValueChange={setAcademicYear}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Current / Active Year</SelectItem>
                  {(report?.academicYears ?? []).map((y) => (
                    <SelectItem key={y.id} value={y.label}>{y.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--color-muted)] mb-1">Grade</label>
              <Select
                value={grade}
                onValueChange={(val) => {
                  setGrade(val)
                  setSection('all')
                  setStudentId('all')
                }}
              >
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Grades</SelectItem>
                  {gradeList.map((g) => (
                    <SelectItem key={g} value={g}>{formatAttendanceGrade(g)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--color-muted)] mb-1">Section</label>
              <Select value={section} onValueChange={setSection}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Sections</SelectItem>
                  {sectionList.map((s) => (
                    <SelectItem key={s} value={s}>Section {s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--color-muted)] mb-1">Student</label>
              <Select value={studentId} onValueChange={setStudentId}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Students</SelectItem>
                  {studentOptions.map((st) => (
                    <SelectItem key={st.id} value={st.id}>
                      {st.firstName} {st.lastName} ({formatAttendanceGrade(st.class)}-{st.section})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--color-muted)] mb-1">Attendance Status</label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="present">Present</SelectItem>
                  <SelectItem value="absent">Absent</SelectItem>
                  <SelectItem value="late">Late</SelectItem>
                  <SelectItem value="excluded">Excluded Absence</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Input
              type="date"
              label={view === 'day' ? 'Date' : 'Anchor Date'}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />

            <Input
              type="date"
              label="Range From (optional)"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />

            <Input
              type="date"
              label="Range To (optional)"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />

            <div>
              <label className="block text-xs font-medium text-[var(--color-muted)] mb-1">Term</label>
              <Select
                value={termId}
                onValueChange={(val) => {
                  setTermId(val)
                  if (val !== 'all') setView('term')
                }}
              >
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All / Selected View</SelectItem>
                  {(report?.terms ?? []).map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--color-muted)] mb-1">Absence Reason</label>
              <Select value={absenceReason} onValueChange={setAbsenceReason}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Reasons</SelectItem>
                  {absenceReasonFilterOptions.map((r) => (
                    <SelectItem key={r} value={r}>{r}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <Input
                placeholder="Search student, roll no, or reason..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-64 h-9"
              />
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <Switch
                  checked={frequentlyLateOnly}
                  onCheckedChange={setFrequentlyLateOnly}
                />
                <span className="flex items-center gap-1 font-medium text-orange-700">
                  <Clock className="h-3.5 w-3.5" /> Frequently Late Students
                </span>
              </label>
            </div>
            <Button size="sm" variant="ghost" onClick={handleResetFilters}>
              Reset Filters
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 7 Summary Cards */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-3 text-center">
            <p className="text-2xl font-bold text-[var(--color-secondary)]">{summary.totalStudents}</p>
            <p className="text-xs text-[var(--color-muted)]">Total Students</p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-center">
            <p className="text-2xl font-bold text-emerald-700">{summary.present}</p>
            <p className="text-xs text-emerald-800">Present</p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-center">
            <p className="text-2xl font-bold text-rose-700">{summary.absent}</p>
            <p className="text-xs text-rose-800">Absent</p>
          </div>
          <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-3 text-center">
            <p className="text-2xl font-bold text-orange-700">{summary.late}</p>
            <p className="text-xs text-orange-800">Late</p>
          </div>
          <div className="rounded-xl border border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] p-3 text-center">
            <p className="text-2xl font-bold text-[var(--color-primary)]">{summary.attendancePercentage}%</p>
            <p className="text-xs text-[var(--color-foreground)]">Attendance %</p>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-center">
            <p className="text-2xl font-bold text-blue-700">{summary.excludedAbsences}</p>
            <p className="text-xs text-blue-800">Excluded Absences</p>
          </div>
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-3 text-center">
            <p className="text-2xl font-bold text-[var(--color-foreground)]">{summary.totalWorkingDays}</p>
            <p className="text-xs text-[var(--color-muted)]">Total Working Days</p>
          </div>
        </div>
      )}

      {/* Main View Content */}
      {view === 'day' && (
        <Card>
          <CardContent className="p-6">
            <DataTable
              data={report?.records ?? []}
              columns={dayColumns}
              isLoading={isLoading}
              isError={isError}
              onRetry={refetch}
              emptyTitle="No attendance records"
              emptyDescription="No attendance records match the selected day and filters."
              renderMobileCard={(row) => (
                <div className="space-y-2">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <p className="font-semibold">{row.studentName}</p>
                      <p className="text-xs text-[var(--color-muted)]">
                        {formatDate(row.date)} · {formatAttendanceGrade(row.class)} - {row.section}
                      </p>
                    </div>
                    <AttendanceStatusBadge
                      status={row.status}
                      countInReport={row.countInReport}
                      displayBadge={row.displayBadge}
                    />
                  </div>
                  {row.reason && <p className="text-xs text-[var(--color-foreground)]">Reason: {row.reason}</p>}
                  {canEdit && (
                    <Button size="sm" variant="outline" className="w-full" onClick={() => setEditingRecord(row)}>
                      <Pencil className="h-3.5 w-3.5 mr-1.5" /> Edit / History
                    </Button>
                  )}
                </div>
              )}
            />
          </CardContent>
        </Card>
      )}

      {(view === 'week' || view === 'month') && (
        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-base">
                {view === 'week' ? 'Weekly Attendance Matrix' : 'Monthly Attendance Register'}
              </h3>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="flex items-center gap-1"><span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 font-bold">P</span> Present</span>
                <span className="flex items-center gap-1"><span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">A</span> Absent</span>
                <span className="flex items-center gap-1"><span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 font-bold">L</span> Late</span>
                <span className="flex items-center gap-1"><span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 font-bold">E</span> Excluded Absence</span>
              </div>
            </div>

            {isLoading ? (
              <p className="text-sm text-[var(--color-muted)] py-8 text-center">Loading {view} register...</p>
            ) : !(report?.matrix?.length) ? (
              <p className="text-sm text-[var(--color-muted)] py-8 text-center">No students match the selected filters.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[var(--color-border)]">
                <table className="w-full text-xs">
                  <thead className="bg-[var(--color-surface)] border-b border-[var(--color-border)]">
                    <tr>
                      <th className="text-left px-3 py-2.5 font-semibold sticky left-0 bg-[var(--color-surface)] min-w-[180px]">
                        Student
                      </th>
                      {(report?.dates ?? []).map((d) => (
                        <th key={d} className="px-1.5 py-2 font-medium text-center whitespace-nowrap">
                          {view === 'week'
                            ? new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', {
                                weekday: 'short',
                                day: 'numeric',
                                timeZone: 'UTC',
                              })
                            : d.slice(8)}
                        </th>
                      ))}
                      <th className="px-2 py-2 text-center font-semibold">P</th>
                      <th className="px-2 py-2 text-center font-semibold">A</th>
                      <th className="px-2 py-2 text-center font-semibold">L</th>
                      <th className="px-2 py-2 text-center font-semibold">Excl</th>
                      <th className="px-3 py-2 text-right font-semibold">%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {report.matrix.map((row) => (
                      <tr key={row.studentId} className="hover:bg-[var(--color-surface)]/50">
                        <td className="px-3 py-2 sticky left-0 bg-[var(--color-card)] border-r border-[var(--color-border)]">
                          <div className="flex items-center gap-1.5">
                            <div>
                              <p className="font-semibold text-[var(--color-foreground)]">{row.studentName}</p>
                              <p className="text-[11px] text-[var(--color-muted)]">
                                {formatAttendanceGrade(row.class)}-{row.section}
                                {row.rollNumber ? ` · #${row.rollNumber}` : ''}
                              </p>
                            </div>
                            {row.lateMonitor.exceedsThreshold && (
                              <Badge
                                variant="outline"
                                className="border-orange-300 bg-orange-50 text-orange-700 text-[10px] px-1 py-0"
                                title={`Week: ${row.lateMonitor.weekCount}, Month: ${row.lateMonitor.monthCount}, Term: ${row.lateMonitor.termCount}`}
                              >
                                <AlertTriangle className="h-2.5 w-2.5" />
                              </Badge>
                            )}
                          </div>
                        </td>
                        {(report?.dates ?? []).map((d) => (
                          <td key={d} className="px-1 py-1.5 text-center">
                            <MatrixCellBadge
                              cell={row.daily[d]}
                              isHoliday={holidayDateSet.has(d) || (d <= today && !workingDateSet.has(d))}
                            />
                          </td>
                        ))}
                        <td className="px-2 py-2 text-center font-semibold text-emerald-700">{row.present}</td>
                        <td className="px-2 py-2 text-center font-semibold text-rose-700">{row.absent}</td>
                        <td className="px-2 py-2 text-center font-semibold text-orange-700">{row.late}</td>
                        <td className="px-2 py-2 text-center font-semibold text-blue-700">{row.excludedAbsences}</td>
                        <td className="px-3 py-2 text-right font-bold text-[var(--color-primary)]">
                          {row.percentage}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {view === 'term' && (
        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-base">Consolidated Term Attendance</h3>
              <p className="text-xs text-[var(--color-muted)]">
                Terms sourced from Academic Setup ({report?.terms?.length ?? 0} configured)
              </p>
            </div>

            {isLoading ? (
              <p className="text-sm text-[var(--color-muted)] py-8 text-center">Loading term summary...</p>
            ) : !(report?.matrix?.length) ? (
              <p className="text-sm text-[var(--color-muted)] py-8 text-center">No student term records found.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[var(--color-border)]">
                <table className="w-full text-sm">
                  <thead className="bg-[var(--color-surface)] border-b border-[var(--color-border)] text-xs">
                    <tr>
                      <th className="text-left px-3 py-2.5 font-semibold">Student</th>
                      <th className="text-left px-3 py-2.5 font-semibold">Grade / Section</th>
                      {(report?.terms ?? []).map((t) => (
                        <th key={t.id} className="text-center px-3 py-2.5 font-semibold whitespace-nowrap">
                          {t.name}
                        </th>
                      ))}
                      <th className="text-center px-2 py-2.5 font-semibold">Reportable</th>
                      <th className="text-center px-2 py-2.5 font-semibold">Attended</th>
                      <th className="text-center px-2 py-2.5 font-semibold">Excluded</th>
                      <th className="text-center px-2 py-2.5 font-semibold">Late (Week/Mo/Term)</th>
                      <th className="text-right px-3 py-2.5 font-semibold">Overall %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {report.matrix.map((row) => (
                      <tr key={row.studentId} className="hover:bg-[var(--color-surface)]/50">
                        <td className="px-3 py-2.5 font-medium">
                          <div className="flex items-center gap-1.5">
                            {row.studentName}
                            {row.lateMonitor.exceedsThreshold && (
                              <Badge variant="outline" className="border-orange-300 bg-orange-50 text-orange-700 text-[10px]">
                                Frequent Late
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-[var(--color-muted)]">
                          {formatAttendanceGrade(row.class)} - {row.section}
                        </td>
                        {(report?.terms ?? []).map((t) => {
                          const tb = row.termBreakdown.find((b) => b.termId === t.id)
                          return (
                            <td key={t.id} className="px-3 py-2.5 text-center text-xs">
                              {tb ? (
                                <span className="font-semibold text-[var(--color-foreground)]">
                                  {tb.percentage}%{' '}
                                  <span className="text-[var(--color-muted)] font-normal">
                                    ({tb.attendedDays}/{tb.reportableDays})
                                  </span>
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                          )
                        })}
                        <td className="px-2 py-2.5 text-center">{row.reportableDays}</td>
                        <td className="px-2 py-2.5 text-center text-emerald-700 font-medium">{row.attendedDays}</td>
                        <td className="px-2 py-2.5 text-center text-blue-700 font-medium">{row.excludedAbsences}</td>
                        <td className="px-2 py-2.5 text-center text-xs text-orange-700">
                          {row.lateMonitor.weekCount}/{row.lateMonitor.monthCount}/{row.lateMonitor.termCount} ({row.totalMinutesLate}m)
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-[var(--color-primary)]">
                          {row.percentage}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Repeated Late Monitoring Summary Card */}
      {Object.keys(report?.lateMonitoring ?? {}).length > 0 && (
        <Card>
          <CardContent className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <Clock className="h-4 w-4 text-orange-600" /> Punctuality &amp; Repeated Late Monitoring
              </h3>
              <p className="text-xs text-[var(--color-muted)]">
                Thresholds: Week ≥ {report?.settings?.repeatedLateThreshold.week ?? 3} · Month ≥{' '}
                {report?.settings?.repeatedLateThreshold.month ?? 5} · Term ≥{' '}
                {report?.settings?.repeatedLateThreshold.term ?? 8}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {report!.matrix
                .filter((m) => m.lateMonitor.termCount > 0 || m.lateMonitor.monthCount > 0 || m.lateMonitor.weekCount > 0)
                .map((m) => (
                  <div
                    key={m.studentId}
                    className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                      m.lateMonitor.exceedsThreshold
                        ? 'border-orange-300 bg-orange-50/70'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-sm text-[var(--color-foreground)]">
                        {m.studentName} ({formatAttendanceGrade(m.class)}-{m.section})
                      </p>
                      {m.lateMonitor.exceedsThreshold && (
                        <Badge variant="outline" className="border-orange-300 bg-orange-100 text-orange-800">
                          <AlertTriangle className="h-3 w-3 mr-1" /> Repeated Late
                        </Badge>
                      )}
                    </div>
                    <p className="text-[var(--color-muted)]">
                      Week: <strong>{m.lateMonitor.weekCount}</strong> · Month:{' '}
                      <strong>{m.lateMonitor.monthCount}</strong> · Term:{' '}
                      <strong>{m.lateMonitor.termCount}</strong> · Total:{' '}
                      <strong>{m.lateMonitor.totalMinutesLate} min</strong>
                    </p>
                    {m.lateMonitor.frequentReasons.length > 0 && (
                      <p className="text-[11px] text-[var(--color-foreground)]">
                        Reasons: {m.lateMonitor.frequentReasons.join(', ')}
                      </p>
                    )}
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>
      )}

      <AttendanceEditDialog
        open={Boolean(editingRecord)}
        onOpenChange={(v) => { if (!v) setEditingRecord(null) }}
        record={editingRecord}
        settings={report?.settings}
        isSaving={updateRecord.isPending}
        onSubmit={(payload) => {
          if (!editingRecord) return
          updateRecord.mutate(
            { id: editingRecord.id, payload },
            { onSuccess: () => setEditingRecord(null) },
          )
        }}
      />

      <AttendanceSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        settings={report?.settings as AttendanceSettings | undefined}
        isSaving={saveSettings.isPending}
        onSave={(payload) =>
          saveSettings.mutate(payload, { onSuccess: () => setSettingsOpen(false) })
        }
      />

      {/* Quick Download Hint when day view has records */}
      {!report && !isLoading && (
        <div className="text-center py-6 text-sm text-[var(--color-muted)]">
          <Download className="h-4 w-4 inline mr-1" /> Select filters to generate attendance report.
        </div>
      )}
    </div>
  )
}
