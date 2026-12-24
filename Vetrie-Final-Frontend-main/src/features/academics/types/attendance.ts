export type MarkableAttendanceStatus = 'present' | 'absent' | 'late'

/** Historical 'excused' is retained only for backward-compatible reading of old records */
export type AttendanceStatus = MarkableAttendanceStatus | 'excused'

export type AttendanceDisplayBadge = 'present' | 'absent' | 'late' | 'excluded_absence'

export type AttendanceHistoryView = 'day' | 'week' | 'month' | 'term'

export interface AbsenceReasonConfig {
  key: string
  label: string
  defaultCountInReport: boolean
  enabled: boolean
}

export interface RepeatedLateThreshold {
  week: number
  month: number
  term: number
}

export interface AttendanceSettings {
  id: string
  tenantId: string
  schoolId: string
  absenceReasons: AbsenceReasonConfig[]
  lateReasons: string[]
  countLateAsAttended: boolean
  repeatedLateThreshold: RepeatedLateThreshold
  defaultScheduledArrivalTime: string
  updatedBy?: string
  createdAt?: string
  updatedAt?: string
}

export interface AttendanceHistoryEntry {
  changedAt: string
  changedBy: string
  fromStatus?: string
  toStatus: string
  reason?: string
  countInReport?: boolean
  remarks?: string
  changes?: string
}

export interface AttendanceRecord {
  id: string
  tenantId?: string
  schoolId?: string
  date: string
  academicYear?: string
  termId?: string
  termName?: string
  class: string
  section: string
  studentId: string
  studentName: string
  rollNumber?: string
  rawStatus?: string
  status: AttendanceStatus
  displayBadge?: AttendanceDisplayBadge
  countInReport?: boolean
  isHistoricalExcused?: boolean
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
  history?: AttendanceHistoryEntry[]
  createdAt: string
  updatedAt: string
}

export interface AttendanceSummary {
  date: string
  class: string
  section: string
  total: number
  present: number
  absent: number
  excludedAbsences?: number
  late: number
  excused: number
  reportableDays?: number
  attendedDays?: number
  percentage: number
}

export interface LateMonitorSummary {
  weekCount: number
  monthCount: number
  termCount: number
  totalMinutesLate: number
  frequentReasons: string[]
  exceedsThreshold: boolean
}

export interface AttendanceSessionResponse {
  students: import('@/features/school/types/student').Student[]
  records: AttendanceRecord[]
  scheduledArrivalTime?: string
  settings?: AttendanceSettings
  isHolidayOrWeeklyOff?: boolean
  holidayName?: string
  lateMonitoring?: Record<string, LateMonitorSummary>
}

export interface MarkAttendanceEntryPayload {
  studentId: string
  studentName?: string
  rollNumber?: string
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
}

export interface MarkAttendancePayload {
  tenantId: string
  schoolId: string
  date: string
  class: string
  section: string
  academicYear?: string
  markedBy?: string
  records: MarkAttendanceEntryPayload[]
}

export interface UpdateAttendanceRecordPayload {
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
}

export interface AttendanceMatrixRow {
  studentId: string
  studentName: string
  class: string
  section: string
  rollNumber?: string
  present: number
  absent: number
  excludedAbsences: number
  late: number
  reportableDays: number
  attendedDays: number
  percentage: number
  totalMinutesLate: number
  lateMonitor: LateMonitorSummary
  daily: Record<
    string,
    {
      status: string
      displayBadge: AttendanceDisplayBadge
      countInReport: boolean
      reason?: string
      minutesLate?: number
    }
  >
  termBreakdown: Array<{
    termId: string
    termName: string
    present: number
    absent: number
    excludedAbsences: number
    late: number
    reportableDays: number
    attendedDays: number
    percentage: number
  }>
}

export interface AttendanceHistoryReportParams {
  tenantId?: string
  schoolId?: string
  view: AttendanceHistoryView
  academicYear?: string
  grade?: string
  section?: string
  studentId?: string
  status?: string
  date?: string
  startDate?: string
  endDate?: string
  termId?: string
  absenceReason?: string
  frequentlyLateOnly?: boolean
  search?: string
}

export interface AttendanceHistoryReportResponse {
  view: AttendanceHistoryView
  range: { startDate: string; endDate: string }
  summary: {
    totalStudents: number
    present: number
    absent: number
    late: number
    attendancePercentage: number
    excludedAbsences: number
    totalWorkingDays: number
    reportableDays: number
    attendedDays: number
  }
  records: AttendanceRecord[]
  matrix: AttendanceMatrixRow[]
  dates: string[]
  workingDates: string[]
  holidays: Array<{ date: string; name: string }>
  terms: Array<{ id: string; name: string; start: string; end: string }>
  academicYears: Array<{ id: string; label: string; isCurrent: boolean }>
  gradeOptions: string[]
  lateMonitoring: Record<string, LateMonitorSummary>
  settings: AttendanceSettings
}
