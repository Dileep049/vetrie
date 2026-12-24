import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter, resolveSchoolScope } from '../middleware/tenantScope.js'
import { AcademicYearModel } from '../models/AcademicYear.js'
import { AttendanceModel, type IAttendance } from '../models/Attendance.js'
import {
  AttendanceSettingsModel,
  DEFAULT_ABSENCE_REASONS,
  DEFAULT_LATE_REASONS,
  type IAttendanceSettings,
} from '../models/AttendanceSettings.js'
import { BellScheduleModel } from '../models/BellSchedule.js'
import { CalendarModel } from '../models/CalendarEvent.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { StudentModel } from '../models/Student.js'
import { TimetableModel } from '../models/Timetable.js'
import { withTimestamps } from '../models/base.js'
import { AppError } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'

const SETTINGS_ADMIN_ROLES = new Set(['admin', 'super_admin', 'principal', 'hod'])

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

export function normalizeHHmm(raw?: unknown): string | undefined {
  const s = String(raw ?? '').trim()
  const m = /^(\d{1,2}):(\d{2})$/.exec(s)
  if (!m) return undefined
  const hh = Number(m[1])
  const mm = Number(m[2])
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return undefined
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

export function computeMinutesLate(scheduledHHmm?: string, actualHHmm?: string): number | undefined {
  const s = normalizeHHmm(scheduledHHmm)
  const a = normalizeHHmm(actualHHmm)
  if (!s || !a) return undefined
  const [sh, sm] = s.split(':').map(Number)
  const [ah, am] = a.split(':').map(Number)
  const diff = ah * 60 + am - (sh * 60 + sm)
  return Math.max(0, diff)
}

/** Monday=0 .. Sunday=6 matching AcademicYear.weekends and BellSchedule.workingDays */
export function getMondayFirstWeekday(dateYmd: string): number {
  const [y, m, d] = dateYmd.split('-').map(Number)
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1))
  return (dt.getUTCDay() + 6) % 7
}

export function addDaysYmd(dateYmd: string, deltaDays: number): string {
  const [y, m, d] = dateYmd.split('-').map(Number)
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1) + deltaDays * 86_400_000)
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`
}

export async function getOrCreateAttendanceSettings(
  tenantId: string,
  schoolId: string,
): Promise<IAttendanceSettings> {
  let doc = await AttendanceSettingsModel.findOne({ tenantId, schoolId }).lean()
  if (!doc) {
    const created = withTimestamps({
      id: `attset-${uuidv4().slice(0, 8)}`,
      tenantId,
      schoolId,
      absenceReasons: DEFAULT_ABSENCE_REASONS.map((r) => ({ ...r })),
      lateReasons: [...DEFAULT_LATE_REASONS],
      countLateAsAttended: true,
      repeatedLateThreshold: { week: 3, month: 5, term: 8 },
      defaultScheduledArrivalTime: '08:00',
    })
    await AttendanceSettingsModel.create(created)
    return created
  }
  return doc
}

export async function updateAttendanceSettings(
  req: AuthRequest,
  body: Record<string, unknown>,
): Promise<IAttendanceSettings> {
  if (!req.user || !SETTINGS_ADMIN_ROLES.has(req.user.role)) {
    throw new AppError(403, 'Only authorized administrators can configure attendance reporting rules')
  }
  const { tenantId, schoolId } = resolveSchoolScope(req)
  if (!tenantId || !schoolId) throw new AppError(400, 'School scope required')

  const existing = await getOrCreateAttendanceSettings(tenantId, schoolId)
  const now = new Date().toISOString()

  const absenceReasons = Array.isArray(body.absenceReasons)
    ? body.absenceReasons.map((item: Record<string, unknown>) => ({
        key: String(item.key || item.label || '').toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        label: String(item.label || item.key || '').trim(),
        defaultCountInReport: Boolean(item.defaultCountInReport),
        enabled: item.enabled !== false,
      }))
    : existing.absenceReasons

  const lateReasons = Array.isArray(body.lateReasons)
    ? body.lateReasons.map((r) => String(r).trim()).filter(Boolean)
    : existing.lateReasons

  const thresholdIn = (body.repeatedLateThreshold ?? {}) as Record<string, unknown>
  const repeatedLateThreshold = {
    week: Math.max(1, Number(thresholdIn.week ?? existing.repeatedLateThreshold.week) || 3),
    month: Math.max(1, Number(thresholdIn.month ?? existing.repeatedLateThreshold.month) || 5),
    term: Math.max(1, Number(thresholdIn.term ?? existing.repeatedLateThreshold.term) || 8),
  }

  const patch: Partial<IAttendanceSettings> = {
    absenceReasons,
    lateReasons,
    countLateAsAttended:
      body.countLateAsAttended !== undefined
        ? Boolean(body.countLateAsAttended)
        : existing.countLateAsAttended,
    repeatedLateThreshold,
    defaultScheduledArrivalTime:
      normalizeHHmm(body.defaultScheduledArrivalTime) || existing.defaultScheduledArrivalTime || '08:00',
    updatedBy: req.user.email || req.user.sub,
    updatedAt: now,
  }

  await AttendanceSettingsModel.updateOne({ id: existing.id }, { $set: patch })
  await cacheDelPattern('cache:*/attendance*')
  return { ...existing, ...patch } as IAttendanceSettings
}

export async function resolveScheduledArrivalTime(
  scope: { tenantId?: string; schoolId?: string },
  options: { className?: string; section?: string; date?: string; academicYearId?: string },
): Promise<string> {
  const { tenantId, schoolId } = scope
  if (!tenantId || !schoolId) return '08:00'

  const settings = await getOrCreateAttendanceSettings(tenantId, schoolId)
  const dayIndex = options.date ? getMondayFirstWeekday(options.date) : 0
  const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const dayName = dayNames[dayIndex] || 'Monday'

  if (options.className && options.section) {
    const slots = await TimetableModel.find({
      tenantId,
      schoolId,
      class: options.className,
      section: options.section,
      dayOfWeek: { $in: [dayName, dayName.slice(0, 3), String(dayIndex)] },
    })
      .select('startTime')
      .lean()
    const validTimes = slots
      .map((s) => normalizeHHmm(s.startTime))
      .filter((x): x is string => Boolean(x))
      .sort()
    if (validTimes.length > 0) return validTimes[0]
  }

  let divisionId: string | undefined
  if (options.className) {
    const cls = await SchoolClassModel.findOne({
      tenantId,
      schoolId,
      $or: [{ name: options.className }, { gradeLabel: options.className }],
      status: 'active',
    })
      .select('divisionId')
      .lean()
    divisionId = cls?.divisionId
  }

  const bellQuery: Record<string, unknown> = { tenantId, schoolId }
  if (options.academicYearId) bellQuery.academicYearId = options.academicYearId
  const bells = await BellScheduleModel.find(bellQuery).lean()
  const matchedBell =
    bells.find((b) => divisionId && b.divisionId === divisionId) ??
    bells.find((b) => !b.divisionId) ??
    bells[0]

  if (matchedBell) {
    const dayTiming = (matchedBell.dayTimings || []).find((d) => d.dayIndex === dayIndex)
    const candidate = normalizeHHmm(dayTiming?.dayStart || matchedBell.dayStart)
    if (candidate) return candidate
  }

  return normalizeHHmm(settings.defaultScheduledArrivalTime) || '08:00'
}

export interface WorkingDaysContext {
  academicYears: Array<{
    id: string
    label: string
    isCurrent: boolean
    start?: string
    end?: string
    terms: Array<{ id: string; name: string; start: string; end: string }>
    holidays: Array<{ id: string; date: string; name: string; type?: string }>
    weekends: boolean[]
  }>
  activeYear?: {
    id: string
    label: string
    isCurrent: boolean
    start?: string
    end?: string
    terms: Array<{ id: string; name: string; start: string; end: string }>
    holidays: Array<{ id: string; date: string; name: string; type?: string }>
    weekends: boolean[]
  }
  holidayMap: Map<string, string>
  weekends: boolean[]
  workingDates: string[]
  isHolidayOrOff: (dateYmd: string) => boolean
}

export async function resolveWorkingDaysContext(
  tenantFilter: Record<string, unknown>,
  startDate: string,
  endDate: string,
  academicYearParam?: string,
): Promise<WorkingDaysContext> {
  const years = await AcademicYearModel.find(tenantFilter).sort({ isCurrent: -1, createdAt: -1 }).lean()
  const selectedYear =
    (academicYearParam
      ? years.find((y) => y.id === academicYearParam || y.label === academicYearParam)
      : undefined) ??
    years.find((y) => y.isCurrent) ??
    years[0]

  const weekends =
    selectedYear?.weekends?.length === 7
      ? selectedYear.weekends
      : [false, false, false, false, false, true, true]

  const holidayMap = new Map<string, string>()

  // 1. AcademicYear holidays (prevent duplicate dates)
  for (const h of selectedYear?.holidays || []) {
    const d = String(h.date || '').slice(0, 10)
    if (d && !holidayMap.has(d)) {
      holidayMap.set(d, h.name || 'Holiday')
    }
  }

  // 2. Calendar holidays where excludeFromWorkingDays !== false (events/meetings NEVER exclude working days!)
  const calHolidays = await CalendarModel.find({
    ...tenantFilter,
    $or: [{ category: 'holiday' }, { type: 'holiday' }],
  }).lean()
  for (const ch of calHolidays) {
    if (ch.excludeFromWorkingDays === false) continue
    const s = String(ch.startDate || '').slice(0, 10)
    const e = String(ch.endDate || s).slice(0, 10)
    if (!s) continue
    let cur = s
    let safety = 0
    while (cur <= e && safety < 370) {
      if (!holidayMap.has(cur)) holidayMap.set(cur, ch.title || 'Holiday')
      cur = addDaysYmd(cur, 1)
      safety += 1
    }
  }

  const isHolidayOrOff = (d: string) => {
    const wd = getMondayFirstWeekday(d)
    return Boolean(weekends[wd]) || holidayMap.has(d)
  }

  const today = todayIso()
  const cappedEnd = endDate > today ? today : endDate
  const workingDates: string[] = []
  if (startDate && cappedEnd && startDate <= cappedEnd) {
    let cur = startDate
    let safety = 0
    while (cur <= cappedEnd && safety < 400) {
      if (!isHolidayOrOff(cur)) workingDates.push(cur)
      cur = addDaysYmd(cur, 1)
      safety += 1
    }
  }

  return {
    academicYears: years.map((y) => ({
      id: y.id,
      label: y.label,
      isCurrent: Boolean(y.isCurrent),
      start: y.start,
      end: y.end,
      terms: y.terms || [],
      holidays: y.holidays || [],
      weekends: y.weekends || [false, false, false, false, false, true, true],
    })),
    activeYear: selectedYear
      ? {
          id: selectedYear.id,
          label: selectedYear.label,
          isCurrent: Boolean(selectedYear.isCurrent),
          start: selectedYear.start,
          end: selectedYear.end,
          terms: selectedYear.terms || [],
          holidays: selectedYear.holidays || [],
          weekends: selectedYear.weekends || [false, false, false, false, false, true, true],
        }
      : undefined,
    holidayMap,
    weekends,
    workingDates,
    isHolidayOrOff,
  }
}

export interface NormalizedAttendanceViewRecord {
  id: string
  date: string
  academicYear?: string
  termId?: string
  termName?: string
  class: string
  section: string
  studentId: string
  studentName: string
  rollNumber?: string
  rawStatus: string
  status: 'present' | 'absent' | 'late'
  displayBadge: 'present' | 'absent' | 'late' | 'excluded_absence'
  countInReport: boolean
  isHistoricalExcused: boolean
  reason?: string
  absenceReason?: string
  absenceReasonOther?: string
  lateReason?: string
  lateReasonOther?: string
  scheduledArrivalTime?: string
  actualArrivalTime?: string
  minutesLate?: number
  remarks?: string
  markedBy?: string
  updatedBy?: string
  history?: IAttendance['history']
  createdAt: string
  updatedAt: string
}

export function normalizeAttendanceRecord(r: IAttendance): NormalizedAttendanceViewRecord {
  const isHistoricalExcused = r.status === 'excused'
  const effectiveStatus: 'present' | 'absent' | 'late' = isHistoricalExcused
    ? 'absent'
    : (r.status as 'present' | 'absent' | 'late')

  const countInReport =
    effectiveStatus === 'present' || effectiveStatus === 'late'
      ? true
      : isHistoricalExcused
        ? false
        : r.countInReport !== false

  const displayBadge: 'present' | 'absent' | 'late' | 'excluded_absence' =
    effectiveStatus === 'present'
      ? 'present'
      : effectiveStatus === 'late'
        ? 'late'
        : countInReport
          ? 'absent'
          : 'excluded_absence'

  const reason =
    effectiveStatus === 'absent'
      ? r.absenceReason === 'Other' && r.absenceReasonOther
        ? `Other: ${r.absenceReasonOther}`
        : r.absenceReason || (isHistoricalExcused ? 'Historical Excused Absence' : undefined)
      : effectiveStatus === 'late'
        ? r.lateReason === 'Other' && r.lateReasonOther
          ? `Other: ${r.lateReasonOther}`
          : r.lateReason
        : undefined

  return {
    id: r.id,
    date: String(r.date).slice(0, 10),
    academicYear: r.academicYear,
    termId: r.termId,
    termName: r.termName,
    class: r.class,
    section: r.section,
    studentId: r.studentId,
    studentName: r.studentName,
    rollNumber: r.rollNumber,
    rawStatus: r.status,
    status: effectiveStatus,
    displayBadge,
    countInReport,
    isHistoricalExcused,
    reason,
    absenceReason: r.absenceReason,
    absenceReasonOther: r.absenceReasonOther,
    lateReason: r.lateReason,
    lateReasonOther: r.lateReasonOther,
    scheduledArrivalTime: r.scheduledArrivalTime,
    actualArrivalTime: r.actualArrivalTime,
    minutesLate: r.minutesLate,
    remarks: r.remarks,
    markedBy: r.markedBy,
    updatedBy: r.updatedBy,
    history: r.history || [],
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }
}

export function calculateAttendanceMetrics(
  records: NormalizedAttendanceViewRecord[],
  options: {
    countLateAsAttended: boolean
    isHolidayOrOff?: (d: string) => boolean
    enrollmentDateByStudent?: Map<string, string>
  },
) {
  const today = todayIso()
  // Deduplicate per studentId + date, keeping latest updatedAt
  const dedup = new Map<string, NormalizedAttendanceViewRecord>()
  for (const r of records) {
    const key = `${r.studentId}::${r.date}`
    const prev = dedup.get(key)
    if (!prev || (r.updatedAt || '') >= (prev.updatedAt || '')) {
      dedup.set(key, r)
    }
  }

  let present = 0
  let countedAbsent = 0
  let excludedAbsences = 0
  let late = 0
  let totalMinutesLate = 0

  const validRecords: NormalizedAttendanceViewRecord[] = []
  for (const r of dedup.values()) {
    if (r.date > today) continue
    if (options.isHolidayOrOff?.(r.date)) continue
    const enrollDate = options.enrollmentDateByStudent?.get(r.studentId)
    if (enrollDate && r.date < enrollDate.slice(0, 10)) continue

    validRecords.push(r)
    if (r.status === 'present') {
      present += 1
    } else if (r.status === 'late') {
      late += 1
      totalMinutesLate += Number(r.minutesLate || 0)
    } else if (r.status === 'absent') {
      if (r.countInReport) {
        countedAbsent += 1
      } else {
        excludedAbsences += 1
      }
    }
  }

  const reportableDays = present + countedAbsent + late
  const attendedDays = present + (options.countLateAsAttended ? late : 0)
  const percentage =
    reportableDays > 0 ? Number(((attendedDays / reportableDays) * 100).toFixed(2)) : 0

  return {
    present,
    absent: countedAbsent,
    excludedAbsences,
    late,
    reportableDays,
    attendedDays,
    percentage,
    totalMinutesLate,
    validRecords,
  }
}

export async function buildAttendanceHistoryReport(
  req: AuthRequest,
  query: Record<string, unknown>,
) {
  const tenantFilter = buildTenantFilter(req)
  const scope = resolveSchoolScope(req)
  const tenantId = String(scope.tenantId || query.tenantId || '')
  const schoolId = String(scope.schoolId || query.schoolId || '')
  if (!tenantId || !schoolId) throw new AppError(400, 'School scope required')

  const settings = await getOrCreateAttendanceSettings(tenantId, schoolId)
  const today = todayIso()
  const view = String(query.view || 'day') as 'day' | 'week' | 'month' | 'term'
  const anchorDate = String(query.date || today).slice(0, 10)
  const academicYearParam = query.academicYear ? String(query.academicYear).trim() : undefined
  const gradeParam = String(query.grade || query.class || '').trim()
  const sectionParam = String(query.section || '').trim()
  const studentIdParam = String(query.studentId || '').trim()
  const statusParam = String(query.status || 'all').trim()
  const absenceReasonParam = String(query.absenceReason || 'all').trim()
  const termIdParam = String(query.termId || '').trim()
  const frequentlyLateOnly =
    query.frequentlyLateOnly === true || query.frequentlyLateOnly === 'true'
  const search = String(query.search || '').trim().toLowerCase()

  const yearCtxPreliminary = await resolveWorkingDaysContext(
    tenantFilter,
    anchorDate,
    anchorDate,
    academicYearParam,
  )
  const activeYear = yearCtxPreliminary.activeYear
  const terms = activeYear?.terms || []

  // Resolve report date range
  let startDate = String(query.startDate || '').slice(0, 10)
  let endDate = String(query.endDate || '').slice(0, 10)

  if (!startDate || !endDate) {
    if (view === 'day') {
      startDate = anchorDate
      endDate = anchorDate
    } else if (view === 'week') {
      const wd = getMondayFirstWeekday(anchorDate)
      startDate = addDaysYmd(anchorDate, -wd)
      endDate = addDaysYmd(startDate, 6)
    } else if (view === 'month') {
      const ym = anchorDate.slice(0, 7)
      const [y, m] = ym.split('-').map(Number)
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
      startDate = `${ym}-01`
      endDate = `${ym}-${String(lastDay).padStart(2, '0')}`
    } else if (view === 'term') {
      const chosenTerm =
        (termIdParam ? terms.find((t) => t.id === termIdParam || t.name === termIdParam) : undefined) ??
        terms.find((t) => anchorDate >= t.start && anchorDate <= t.end) ??
        terms[0]
      if (chosenTerm) {
        startDate = String(chosenTerm.start).slice(0, 10)
        endDate = String(chosenTerm.end).slice(0, 10)
      } else {
        startDate = String(activeYear?.start || `${anchorDate.slice(0, 4)}-04-01`).slice(0, 10)
        endDate = String(activeYear?.end || today).slice(0, 10)
      }
    }
  }

  const workingCtx = await resolveWorkingDaysContext(
    tenantFilter,
    startDate,
    endDate,
    academicYearParam,
  )

  const studentQuery: Record<string, unknown> = { ...tenantFilter, status: 'active' }
  if (gradeParam && gradeParam !== 'all') studentQuery.class = gradeParam
  if (sectionParam && sectionParam !== 'all') studentQuery.section = sectionParam
  if (studentIdParam && studentIdParam !== 'all') studentQuery.id = studentIdParam

  const students = await StudentModel.find(studentQuery)
    .select('id firstName lastName class section rollNumber enrollmentDate academicYear')
    .sort({ class: 1, section: 1, firstName: 1 })
    .lean()

  const enrollmentDateByStudent = new Map<string, string>()
  students.forEach((s) => {
    if (s.enrollmentDate) enrollmentDateByStudent.set(s.id, String(s.enrollmentDate))
  })

  // Fetch records within [startDate, min(endDate, today)] for calculation + also compute week/month/term late monitoring
  const attQuery: Record<string, unknown> = {
    ...tenantFilter,
    date: { $gte: startDate, $lte: endDate > today ? today : endDate },
  }
  if (gradeParam && gradeParam !== 'all') attQuery.class = gradeParam
  if (sectionParam && sectionParam !== 'all') attQuery.section = sectionParam
  if (studentIdParam && studentIdParam !== 'all') attQuery.studentId = studentIdParam

  const rawRecords = await AttendanceModel.find(attQuery).sort({ date: -1, updatedAt: -1 }).lean()
  const normalizedAll = rawRecords.map(normalizeAttendanceRecord)

  // Compute late monitoring across week / month / term windows anchored to anchorDate (cap at today)
  const anchorWd = getMondayFirstWeekday(anchorDate)
  const weekStart = addDaysYmd(anchorDate, -anchorWd)
  const weekEnd = addDaysYmd(weekStart, 6)
  const ym = anchorDate.slice(0, 7)
  const monthStart = `${ym}-01`
  const monthEnd = `${ym}-${String(new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate()).padStart(2, '0')}`
  const anchorTerm =
    (termIdParam ? terms.find((t) => t.id === termIdParam || t.name === termIdParam) : undefined) ??
    terms.find((t) => anchorDate >= t.start && anchorDate <= t.end) ??
    terms[0]
  const termStart = String(anchorTerm?.start || activeYear?.start || monthStart).slice(0, 10)
  const termEnd = String(anchorTerm?.end || activeYear?.end || monthEnd).slice(0, 10)
  const monitorMinDate = [weekStart, monthStart, termStart].sort()[0]

  const monitorQuery: Record<string, unknown> = {
    ...tenantFilter,
    status: 'late',
    date: { $gte: monitorMinDate, $lte: today },
  }
  if (gradeParam && gradeParam !== 'all') monitorQuery.class = gradeParam
  if (sectionParam && sectionParam !== 'all') monitorQuery.section = sectionParam

  const lateDocs = await AttendanceModel.find(monitorQuery).lean()
  const lateStatsMap = new Map<
    string,
    {
      studentId: string
      studentName: string
      class: string
      section: string
      rollNumber?: string
      weekCount: number
      monthCount: number
      termCount: number
      totalMinutesLate: number
      reasonCounts: Map<string, number>
    }
  >()

  for (const lr of lateDocs) {
    const d = String(lr.date).slice(0, 10)
    if (d > today) continue
    let entry = lateStatsMap.get(lr.studentId)
    if (!entry) {
      entry = {
        studentId: lr.studentId,
        studentName: lr.studentName,
        class: lr.class,
        section: lr.section,
        rollNumber: lr.rollNumber,
        weekCount: 0,
        monthCount: 0,
        termCount: 0,
        totalMinutesLate: 0,
        reasonCounts: new Map(),
      }
      lateStatsMap.set(lr.studentId, entry)
    }
    if (d >= weekStart && d <= weekEnd) entry.weekCount += 1
    if (d >= monthStart && d <= monthEnd) entry.monthCount += 1
    if (d >= termStart && d <= termEnd) entry.termCount += 1
    entry.totalMinutesLate += Number(lr.minutesLate || 0)
    const rLabel =
      lr.lateReason === 'Other' && lr.lateReasonOther
        ? `Other: ${lr.lateReasonOther}`
        : lr.lateReason || 'Unspecified'
    entry.reasonCounts.set(rLabel, (entry.reasonCounts.get(rLabel) || 0) + 1)
  }

  const thr = settings.repeatedLateThreshold
  const lateMonitoring: Record<
    string,
    {
      weekCount: number
      monthCount: number
      termCount: number
      totalMinutesLate: number
      frequentReasons: string[]
      exceedsThreshold: boolean
    }
  > = {}

  for (const [sid, st] of lateStatsMap.entries()) {
    const exceedsThreshold =
      st.weekCount >= thr.week || st.monthCount >= thr.month || st.termCount >= thr.term
    const frequentReasons = [...st.reasonCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name, count]) => `${name} (${count})`)
    lateMonitoring[sid] = {
      weekCount: st.weekCount,
      monthCount: st.monthCount,
      termCount: st.termCount,
      totalMinutesLate: st.totalMinutesLate,
      frequentReasons,
      exceedsThreshold,
    }
  }

  // Filter records according to user's table/search filters
  const filteredRecords = normalizedAll.filter((r) => {
    if (statusParam !== 'all') {
      if (statusParam === 'excluded') {
        if (!(r.status === 'absent' && !r.countInReport)) return false
      } else if (statusParam === 'excused') {
        if (!r.isHistoricalExcused) return false
      } else if (r.status !== statusParam) {
        return false
      }
    }
    if (absenceReasonParam !== 'all' && r.absenceReason !== absenceReasonParam) return false
    if (frequentlyLateOnly && !lateMonitoring[r.studentId]?.exceedsThreshold) return false
    if (search) {
      const hay = `${r.studentName} ${r.rollNumber || ''} ${r.class} ${r.section} ${r.reason || ''} ${r.remarks || ''}`.toLowerCase()
      if (!hay.includes(search)) return false
    }
    return true
  })

  // Summary metrics always computed consistently on scoped records (excluding holidays/weekly offs/future dates)
  const metrics = calculateAttendanceMetrics(
    statusParam === 'all' && absenceReasonParam === 'all' && !frequentlyLateOnly && !search
      ? normalizedAll
      : filteredRecords,
    {
      countLateAsAttended: settings.countLateAsAttended,
      isHolidayOrOff: workingCtx.isHolidayOrOff,
      enrollmentDateByStudent,
    },
  )

  // Build Student Matrix for Week / Month / Term views (plus Day if helpful)
  const byStudent = new Map<string, NormalizedAttendanceViewRecord[]>()
  for (const r of filteredRecords) {
    const arr = byStudent.get(r.studentId) || []
    arr.push(r)
    byStudent.set(r.studentId, arr)
  }

  const matrixStudents = students.filter((s) => {
    if (frequentlyLateOnly && !lateMonitoring[s.id]?.exceedsThreshold) return false
    if (search) {
      const name = `${s.firstName} ${s.lastName} ${s.rollNumber || ''} ${s.class} ${s.section}`.toLowerCase()
      if (!name.includes(search) && !(byStudent.get(s.id)?.length)) return false
    }
    return true
  })

  const calendarDaysInRange: string[] = []
  if (view === 'week' || view === 'month') {
    let cur = startDate
    let safety = 0
    while (cur <= endDate && safety < 40) {
      calendarDaysInRange.push(cur)
      cur = addDaysYmd(cur, 1)
      safety += 1
    }
  }

  const matrix = matrixStudents.map((s) => {
    const sRecs = byStudent.get(s.id) || []
    const m = calculateAttendanceMetrics(sRecs, {
      countLateAsAttended: settings.countLateAsAttended,
      isHolidayOrOff: workingCtx.isHolidayOrOff,
      enrollmentDateByStudent,
    })
    const daily: Record<
      string,
      {
        status: string
        displayBadge: string
        countInReport: boolean
        reason?: string
        minutesLate?: number
      }
    > = {}
    for (const r of sRecs) {
      daily[r.date] = {
        status: r.status,
        displayBadge: r.displayBadge,
        countInReport: r.countInReport,
        reason: r.reason,
        minutesLate: r.minutesLate,
      }
    }
    const termBreakdown = terms.map((term) => {
      const tRecs = sRecs.filter((r) => r.date >= term.start.slice(0, 10) && r.date <= term.end.slice(0, 10))
      const tm = calculateAttendanceMetrics(tRecs, {
        countLateAsAttended: settings.countLateAsAttended,
        isHolidayOrOff: workingCtx.isHolidayOrOff,
        enrollmentDateByStudent,
      })
      return {
        termId: term.id,
        termName: term.name,
        present: tm.present,
        absent: tm.absent,
        excludedAbsences: tm.excludedAbsences,
        late: tm.late,
        reportableDays: tm.reportableDays,
        attendedDays: tm.attendedDays,
        percentage: tm.percentage,
      }
    })

    return {
      studentId: s.id,
      studentName: `${s.firstName} ${s.lastName}`.trim(),
      class: s.class,
      section: s.section,
      rollNumber: s.rollNumber,
      present: m.present,
      absent: m.absent,
      excludedAbsences: m.excludedAbsences,
      late: m.late,
      reportableDays: m.reportableDays,
      attendedDays: m.attendedDays,
      percentage: m.percentage,
      totalMinutesLate: m.totalMinutesLate,
      lateMonitor: lateMonitoring[s.id] ?? {
        weekCount: 0,
        monthCount: 0,
        termCount: 0,
        totalMinutesLate: 0,
        frequentReasons: [],
        exceedsThreshold: false,
      },
      daily,
      termBreakdown,
    }
  })

  const classes = await SchoolClassModel.find({ ...tenantFilter, status: 'active' })
    .sort({ order: 1, gradeLabel: 1 })
    .lean()
  const gradeOptions = [...new Set(classes.map((c) => c.gradeLabel || c.name).filter(Boolean))]

  return {
    view,
    range: { startDate, endDate },
    summary: {
      totalStudents: matrixStudents.length,
      present: metrics.present,
      absent: metrics.absent,
      late: metrics.late,
      attendancePercentage: metrics.percentage,
      excludedAbsences: metrics.excludedAbsences,
      totalWorkingDays: workingCtx.workingDates.length,
      reportableDays: metrics.reportableDays,
      attendedDays: metrics.attendedDays,
    },
    records: filteredRecords,
    matrix,
    dates: calendarDaysInRange,
    workingDates: workingCtx.workingDates,
    holidays: Array.from(workingCtx.holidayMap.entries()).map(([date, name]) => ({ date, name })),
    terms,
    academicYears: workingCtx.academicYears.map((y) => ({
      id: y.id,
      label: y.label,
      isCurrent: y.isCurrent,
    })),
    gradeOptions,
    lateMonitoring,
    settings,
  }
}
