import type { AcademicYear, BellSchedule } from '@/features/setup/types'

export type DayOfWeek =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday'

export const ALL_DAYS_OF_WEEK: DayOfWeek[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
]

export const DEFAULT_WORKING_DAYS: DayOfWeek[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
]

export const DAY_LABELS: Record<DayOfWeek, string> = {
  monday: 'Mon',
  tuesday: 'Tue',
  wednesday: 'Wed',
  thursday: 'Thu',
  friday: 'Fri',
  saturday: 'Sat',
  sunday: 'Sun',
}

/**
 * Derives active weekday columns dynamically from a BellSchedule (dayTimings or workingDays).
 * Falls back to Mon–Sat only when no bell schedule is configured.
 */
export function deriveWorkingDays(
  bellSchedule?: Pick<BellSchedule, 'workingDays' | 'dayTimings'> | null,
): DayOfWeek[] {
  if (bellSchedule?.dayTimings?.length) {
    const days = bellSchedule.dayTimings
      .filter((dt) => dt.enabled && dt.dayIndex >= 0 && dt.dayIndex <= 6)
      .sort((a, b) => a.dayIndex - b.dayIndex)
      .map((dt) => ALL_DAYS_OF_WEEK[dt.dayIndex])
    if (days.length > 0) return days
  }
  if (Array.isArray(bellSchedule?.workingDays) && bellSchedule.workingDays.length === 7) {
    const days = bellSchedule.workingDays
      .map((enabled, idx) => (enabled ? ALL_DAYS_OF_WEEK[idx] : null))
      .filter((d): d is DayOfWeek => Boolean(d))
    if (days.length > 0) return days
  }
  return DEFAULT_WORKING_DAYS
}

export type TimetableVersionStatus =
  | 'draft'
  | 'review'
  | 'approved'
  | 'published'
  | 'active'
  | 'superseded'
  | 'archived'

export interface TimetableVersion {
  id: string
  tenantId: string
  schoolId: string
  academicYearId: string
  divisionId?: string
  name: string
  versionNumber: number
  status: TimetableVersionStatus
  effectiveFrom?: string
  effectiveTo?: string
  sourceVersionId?: string
  publishedBy?: string
  publishedAt?: string
  createdAt: string
  updatedAt: string
}

export interface TimetableAuditLog {
  id: string
  tenantId: string
  schoolId: string
  timetableVersionId: string
  action: 'version_created' | 'version_published' | 'slot_created' | 'slot_updated' | 'slot_deleted'
  actorId: string
  entityType: string
  entityId: string
  previousValues?: Record<string, unknown>
  newValues?: Record<string, unknown>
  reason?: string
  createdAt: string
  updatedAt: string
}

export interface SlotWarning {
  code: string
  field: string
  message: string
}

export interface TimetableSlot {
  id: string
  tenantId: string
  schoolId: string
  timetableVersionId?: string
  academicYearId?: string
  classId?: string
  sectionId?: string
  subjectId?: string
  roomId?: string
  isLocked?: boolean
  class: string
  section: string
  dayOfWeek: DayOfWeek
  period: number
  startTime: string
  endTime: string
  subject: string
  teacherId: string
  teacherName: string
  room?: string
  warnings?: SlotWarning[]
  isSubstitutionCover?: boolean
  substitutionRequestId?: string
  substitutionStatus?: SubstitutionStatus
  absentTeacherName?: string
  isSubstituted?: boolean
  originalTeacherName?: string
  substituteTeacherName?: string
  deliveryRecord?: SubstitutionDeliveryRecord | null
  createdAt: string
  updatedAt: string
}

export interface MyTimetableResponse {
  role: string
  version: TimetableVersion | null
  academicYear: AcademicYear | null
  bellSchedule: BellSchedule | null
  workingDays: DayOfWeek[]
  slots: TimetableSlot[]
  meta?: {
    role?: string
    label?: string
    staffId?: string
    studentId?: string
    class?: string
    section?: string
  }
}

export interface TodayScheduleResponse {
  date: string
  dayOfWeek: DayOfWeek
  isHoliday: boolean
  reason: string | null
  lessons: TimetableSlot[]
  currentLesson: TimetableSlot | null
  nextLesson: TimetableSlot | null
  bellSchedule: BellSchedule | null
  version: TimetableVersion | null
  meta?: {
    role?: string
    label?: string
    class?: string
    section?: string
  }
}

export interface TeacherWorkloadMetric {
  teacherId: string
  teacherName: string
  department: string
  scheduledPeriods: number
  expectedWorkload: number
  dutySlots: number
  freePeriods: number
  utilizationPct: number
  isOverloaded: boolean
}

export interface RoomUtilisationMetric {
  roomId: string
  roomLabel: string
  kind: string
  capacity: number | null
  occupiedSlots: number
  totalAvailableSlots: number
  utilizationPct: number
}

export interface TimetableAnalyticsResponse {
  version: TimetableVersion | null
  summary: {
    totalScheduledSlots: number
    avgTeacherUtilizationPct: number
    avgRoomUtilizationPct: number
    overloadedTeachersCount: number
    weeklySlotsCapacity: number
  }
  teacherWorkload: TeacherWorkloadMetric[]
  roomUtilisation: RoomUtilisationMetric[]
}

export interface ReadinessIssue {
  code: string
  entityType: string
  entityName: string
  message: string
  suggestedFix: string
}

export interface ReadinessReport {
  status: 'ready' | 'ready_with_warnings' | 'blocked'
  academicYearId: string
  blockers: ReadinessIssue[]
  warnings: ReadinessIssue[]
}

export type GenerationJobStatus =
  | 'queued'
  | 'validating'
  | 'generating'
  | 'optimizing'
  | 'completed'
  | 'blocked'
  | 'failed'
  | 'cancelled'

export interface DirectSubjectDemandInput {
  class: string
  section: string
  subject: string
  weeklyPeriods: number
  teacherId?: string
  roomId?: string
}

export interface TargetSectionInput {
  class: string
  section: string
}

export interface GenerationConfig {
  spreadEvenly: boolean
  minimizeTeacherGaps: boolean
  balanceDailyLoad: boolean
  keepLockedSlots: boolean
  timeLimitMs?: number
}

export interface GenerationQualitySummary {
  totalRequired: number
  placedCount: number
  unplacedCount: number
  hardViolations: number
  softPenaltyScore: number
  teacherGapScore: number
  subjectSpreadScore: number
}

export interface UnplacedLesson {
  className: string
  sectionName: string
  subjectName: string
  teacherName: string
  duration: number
  reason: string
}

export interface TimetableGenerationJob {
  id: string
  academicYearId: string
  divisionId?: string
  targetVersionId?: string
  sourceVersionId?: string
  status: GenerationJobStatus
  progress: number
  config: GenerationConfig
  readinessReport?: ReadinessReport
  qualitySummary?: GenerationQualitySummary
  unplacedLessons?: UnplacedLesson[]
  startedAt?: string
  completedAt?: string
  error?: string
  createdAt: string
  updatedAt: string
}

export type SubstitutionSource = 'leave' | 'staff_attendance' | 'manual'

export type SubstitutionStatus =
  | 'pending'
  | 'assigned'
  | 'acknowledged'
  | 'declined'
  | 'completed'
  | 'cancelled'
  | 'unassigned'

export interface SubstitutionDeliveryRecord {
  id: string
  substitutionRequestId: string
  date: string
  originalSlotId: string
  substituteTeacherId: string
  conducted: boolean
  topicsCovered?: string
  homeworkAssigned?: string
  notes?: string
  recordedAt: string
}

export interface SubstitutionRequest {
  id: string
  tenantId: string
  schoolId: string
  date: string
  dayOfWeek: DayOfWeek
  period: number
  startTime?: string
  endTime?: string
  academicYearId: string
  timetableVersionId: string
  originalSlotId: string
  absentTeacherId: string
  absentTeacherName: string
  classId?: string
  sectionId?: string
  class: string
  section: string
  subjectId?: string
  subject: string
  roomId?: string
  room?: string
  source: SubstitutionSource
  sourceRefId?: string
  status: SubstitutionStatus
  substituteTeacherId?: string
  substituteTeacherName?: string
  assignedBy?: string
  assignedAt?: string
  acknowledgedAt?: string
  declineReason?: string
  notes?: string
  deliveryRecord?: SubstitutionDeliveryRecord | null
  createdAt: string
  updatedAt: string
}

export interface SubstitutionQueueResponse {
  date: string
  kpis: {
    absentTeachersCount: number
    totalRequests: number
    pendingCount: number
    assignedCount: number
    completedCount: number
    coveragePct: number
  }
  requests: SubstitutionRequest[]
}

export interface SubstitutionCandidate {
  teacherId: string
  teacherName: string
  department: string
  score: number
  reasons: string[]
  todayPeriods: number
  weeklyCovers: number
}
