import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { academicsService } from '../services/academicsService'
import type {
  DirectSubjectDemandInput,
  GenerationConfig,
  TargetSectionInput,
  TimetableSlot,
  TimetableVersion,
} from '../types/timetable'
import type { CalendarCategory, CalendarEvent, CalendarMutationPayload } from '../types/calendar'
import type {
  AttendanceHistoryReportParams,
  AttendanceSettings,
  MarkAttendancePayload,
  UpdateAttendanceRecordPayload,
} from '../types/attendance'
import type { LMSCourse } from '../types/lms'
import type { Exam } from '../types/exams'
import type { ExamResult } from '../types/results'
import type { Homework } from '../types/homework'
import type { Assignment } from '../types/assignment'
import type { ListParams } from '../types'

type Scope = { tenantId?: string; schoolId?: string }

export const academicsKeys = {
  all: ['academics'] as const,
  timetable: (
    params: ListParams & Scope & {
      class?: string
      section?: string
      timetableVersionId?: string
      academicYearId?: string
    },
  ) => [...academicsKeys.all, 'timetable', params] as const,
  timetableGrid: (
    scope: Scope & {
      class: string
      section: string
      timetableVersionId?: string
      academicYearId?: string
    },
  ) => [...academicsKeys.all, 'timetable-grid', scope] as const,
  timetableVersions: (
    params: Scope & { academicYearId?: string; divisionId?: string; status?: string },
  ) => [...academicsKeys.all, 'timetable-versions', params] as const,
  timetableAudit: (versionId: string) =>
    [...academicsKeys.all, 'timetable-audit', versionId] as const,
  myTimetable: (params: { studentId?: string } = {}) =>
    [...academicsKeys.all, 'timetable-my', params] as const,
  todaySchedule: (params: { date?: string; studentId?: string } = {}) =>
    [...academicsKeys.all, 'timetable-today', params] as const,
  timetableAnalytics: (versionId?: string) =>
    [...academicsKeys.all, 'timetable-analytics', versionId] as const,
  generationJob: (jobId: string) =>
    [...academicsKeys.all, 'timetable-generation-job', jobId] as const,
  substitutions: (params: { date?: string; status?: string } = {}) =>
    [...academicsKeys.all, 'substitutions', params] as const,
  substitutionCandidates: (id: string) =>
    [...academicsKeys.all, 'substitution-candidates', id] as const,
  myCovers: (params: { date?: string } = {}) =>
    [...academicsKeys.all, 'my-covers', params] as const,
  calendar: (params: ListParams & Scope & { type?: string; category?: CalendarCategory | 'all'; month?: string }) =>
    [...academicsKeys.all, 'calendar', params] as const,
  calendarDate: (scope: Scope & { date: string; category?: CalendarCategory | 'all' }) =>
    [...academicsKeys.all, 'calendar-date', scope] as const,
  calendarOptions: () => [...academicsKeys.all, 'calendar-options'] as const,
  attendance: (params: ListParams & Scope & { date?: string; class?: string; section?: string }) =>
    [...academicsKeys.all, 'attendance', params] as const,
  attendanceSession: (scope: Scope & { date: string; class: string; section: string }) =>
    [...academicsKeys.all, 'attendance-session', scope] as const,
  attendanceSummary: (scope: Scope & { date: string; class: string; section: string }) =>
    [...academicsKeys.all, 'attendance-summary', scope] as const,
  attendanceHistoryReport: (params: AttendanceHistoryReportParams) =>
    [...academicsKeys.all, 'attendance-history-report', params] as const,
  attendanceSettings: (scope: Scope) =>
    [...academicsKeys.all, 'attendance-settings', scope] as const,
  courses: (params: ListParams & Scope & { status?: string }) =>
    [...academicsKeys.all, 'courses', params] as const,
  courseStudents: (id: string) =>
    [...academicsKeys.all, 'course-students', id] as const,
  exams: (params: ListParams & Scope & { status?: string; examType?: string }) =>
    [...academicsKeys.all, 'exams', params] as const,
  results: (params: ListParams & Scope & { status?: string; examId?: string }) =>
    [...academicsKeys.all, 'results', params] as const,
  homework: (params: ListParams & Scope & { status?: string }) =>
    [...academicsKeys.all, 'homework', params] as const,
  assignments: (params: ListParams & Scope & { status?: string; assignmentType?: string }) =>
    [...academicsKeys.all, 'assignments', params] as const,
}

function invalidateAll(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: academicsKeys.all })
}

// ─── Timetable ─────────────────────────────────────────
export function useTimetable(
  params: ListParams & Scope & {
    class?: string
    section?: string
    timetableVersionId?: string
    academicYearId?: string
  } = {},
) {
  return useQuery({
    queryKey: academicsKeys.timetable(params),
    queryFn: () => academicsService.getTimetable(params),
  })
}

export function useTimetableGrid(
  scope: Scope & {
    class: string
    section: string
    timetableVersionId?: string
    academicYearId?: string
  },
) {
  return useQuery({
    queryKey: academicsKeys.timetableGrid(scope),
    queryFn: () =>
      academicsService.getTimetableGrid(
        scope.tenantId!,
        scope.schoolId!,
        scope.class,
        scope.section,
        {
          timetableVersionId: scope.timetableVersionId,
          academicYearId: scope.academicYearId,
        },
      ),
    enabled: !!scope.tenantId && !!scope.schoolId && !!scope.class && !!scope.section,
  })
}

export function useTimetableVersions(
  params: Scope & { academicYearId?: string; divisionId?: string; status?: string } = {},
) {
  return useQuery({
    queryKey: academicsKeys.timetableVersions(params),
    queryFn: () => academicsService.getTimetableVersions(params),
  })
}

export function useTimetableAuditLogs(versionId?: string | null) {
  return useQuery({
    queryKey: academicsKeys.timetableAudit(versionId || ''),
    queryFn: () => academicsService.getTimetableAuditLogs(versionId!),
    enabled: Boolean(versionId),
  })
}

export function useMyTimetable(params: { studentId?: string } = {}, enabled = true) {
  return useQuery({
    queryKey: academicsKeys.myTimetable(params),
    queryFn: () => academicsService.getMyTimetable(params),
    enabled,
  })
}

export function useTodaySchedule(params: { date?: string; studentId?: string } = {}, enabled = true) {
  return useQuery({
    queryKey: academicsKeys.todaySchedule(params),
    queryFn: () => academicsService.getTodaySchedule(params),
    enabled,
  })
}

export function useTimetableAnalytics(versionId?: string, enabled = true) {
  return useQuery({
    queryKey: academicsKeys.timetableAnalytics(versionId),
    queryFn: () =>
      academicsService.getTimetableAnalytics(
        versionId ? { timetableVersionId: versionId } : {},
      ),
    enabled,
  })
}

export function useTimetableGenerationJob(jobId?: string | null) {
  return useQuery({
    queryKey: academicsKeys.generationJob(jobId || ''),
    queryFn: () => academicsService.getTimetableGenerationJob(jobId!),
    enabled: Boolean(jobId),
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (!status || ['queued', 'validating', 'generating', 'optimizing'].includes(status)) {
        return 1500
      }
      return false
    },
  })
}

export function useTimetableGeneratorMutations() {
  const qc = useQueryClient()
  const validateReadiness = useMutation({
    mutationFn: (data: { academicYearId?: string; divisionId?: string; sourceVersionId?: string } = {}) =>
      academicsService.validateTimetableReadiness(data),
    onError: (e: Error) => toast.error(e.message),
  })
  const startGeneration = useMutation({
    mutationFn: (data: {
      academicYearId?: string
      divisionId?: string
      sourceVersionId?: string
      draftName?: string
      config?: Partial<GenerationConfig>
      targetSections?: TargetSectionInput[]
      directDemands?: DirectSubjectDemandInput[]
      autoFillRemaining?: boolean
    }) => academicsService.startTimetableGeneration(data),
    onError: (e: Error) => toast.error(e.message),
  })
  const cancelGeneration = useMutation({
    mutationFn: (id: string) => academicsService.cancelTimetableGenerationJob(id),
    onSuccess: () => {
      invalidateAll(qc)
      toast.success('Timetable generation cancelled')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return { validateReadiness, startGeneration, cancelGeneration }
}

// ─── Substitutions ─────────────────────────────────────
export function useSubstitutions(params: { date?: string; status?: string } = {}, enabled = true) {
  return useQuery({
    queryKey: academicsKeys.substitutions(params),
    queryFn: () => academicsService.getSubstitutions(params),
    enabled,
  })
}

export function useSubstitutionCandidates(requestId?: string | null) {
  return useQuery({
    queryKey: academicsKeys.substitutionCandidates(requestId || ''),
    queryFn: () => academicsService.getSubstitutionCandidates(requestId!),
    enabled: Boolean(requestId),
  })
}

export function useMyCovers(params: { date?: string } = {}, enabled = true) {
  return useQuery({
    queryKey: academicsKeys.myCovers(params),
    queryFn: () => academicsService.getMyCovers(params),
    enabled,
  })
}

export function useSubstitutionMutations() {
  const qc = useQueryClient()
  const createManual = useMutation({
    mutationFn: (data: { teacherId: string; date: string; periods?: number[]; notes?: string }) =>
      academicsService.createManualAbsence(data),
    onSuccess: (res) => {
      invalidateAll(qc)
      toast.success(`Synced ${res.createdOrMatchedCount} cover slot(s)`)
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const assign = useMutation({
    mutationFn: ({ id, substituteTeacherId, notes }: { id: string; substituteTeacherId: string; notes?: string }) =>
      academicsService.assignSubstitute(id, { substituteTeacherId, notes }),
    onSuccess: () => {
      invalidateAll(qc)
      toast.success('Substitute teacher assigned & notified')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const acknowledge = useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: 'accept' | 'decline'; reason?: string }) =>
      academicsService.acknowledgeCover(id, { action, reason }),
    onSuccess: (_d, vars) => {
      invalidateAll(qc)
      toast.success(vars.action === 'accept' ? 'Substitution accepted' : 'Substitution declined & reopened')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const recordDelivery = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string
      data: { conducted: boolean; topicsCovered?: string; homeworkAssigned?: string; notes?: string }
    }) => academicsService.recordSubstitutionDelivery(id, data),
    onSuccess: () => {
      invalidateAll(qc)
      toast.success('Lesson delivery recorded')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return { createManual, assign, acknowledge, recordDelivery }
}

export function useTimetableVersionMutations() {
  const qc = useQueryClient()
  const createVersion = useMutation({
    mutationFn: (data: {
      academicYearId?: string
      divisionId?: string
      name?: string
      effectiveFrom?: string
      effectiveTo?: string
      sourceVersionId?: string
    }) => academicsService.createTimetableVersion(data),
    onSuccess: async (created) => {
      qc.setQueriesData<TimetableVersion[]>(
        { queryKey: [...academicsKeys.all, 'timetable-versions'] },
        (existing) => {
          if (!Array.isArray(existing)) return [created]
          return existing.some((v) => v.id === created.id)
            ? existing.map((v) => (v.id === created.id ? created : v))
            : [created, ...existing]
        },
      )
      await qc.invalidateQueries({ queryKey: academicsKeys.all })
      toast.success('Timetable draft version created')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const publishVersion = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      academicsService.publishTimetableVersion(id, reason),
    onSuccess: () => {
      invalidateAll(qc)
      toast.success('Timetable version published and set active')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return { createVersion, publishVersion }
}

export function useTimetableMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: Omit<TimetableSlot, 'id' | 'createdAt' | 'updatedAt'>) =>
      academicsService.createTimetableSlot(data),
    onSuccess: (slot) => {
      invalidateAll(qc)
      toast.success('Timetable slot added')
      if (slot.warnings?.length) {
        toast(slot.warnings[0].message, { icon: '⚠️' })
      }
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<TimetableSlot> }) =>
      academicsService.updateTimetableSlot(id, data),
    onSuccess: (slot) => {
      invalidateAll(qc)
      toast.success('Timetable slot updated')
      if (slot.warnings?.length) {
        toast(slot.warnings[0].message, { icon: '⚠️' })
      }
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => academicsService.deleteTimetableSlot(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Timetable slot removed') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove }
}

// ─── Calendar ──────────────────────────────────────────
export function useCalendarEvents(
  params: ListParams & Scope & { type?: string; category?: CalendarCategory | 'all'; month?: string } = {},
) {
  return useQuery({
    queryKey: academicsKeys.calendar(params),
    queryFn: () => academicsService.getCalendarEvents(params),
  })
}

export function useEventsForDate(scope: Scope & { date: string; category?: CalendarCategory | 'all' }) {
  return useQuery({
    queryKey: academicsKeys.calendarDate(scope),
    queryFn: () =>
      academicsService.getEventsForDate(scope.tenantId!, scope.schoolId!, scope.date, scope.category),
    enabled: !!scope.tenantId && !!scope.schoolId && !!scope.date,
  })
}

export function useCalendarOptions(enabled = true) {
  return useQuery({
    queryKey: academicsKeys.calendarOptions(),
    queryFn: () => academicsService.getCalendarOptions(),
    enabled,
  })
}

export function useCalendarMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: CalendarMutationPayload) =>
      academicsService.createCalendarEvent(data),
    onSuccess: (_res, vars) => {
      invalidateAll(qc)
      const label = vars.category === 'holiday' ? 'Holiday' : vars.category === 'meeting' ? 'Meeting' : 'Event'
      toast.success(`${label} created`)
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<CalendarEvent> }) =>
      academicsService.updateCalendarEvent(id, data),
    onSuccess: () => { invalidateAll(qc); toast.success('Calendar item updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const respond = useMutation({
    mutationFn: ({ id, responseStatus }: { id: string; responseStatus: 'accepted' | 'declined' | 'tentative' }) =>
      academicsService.respondToCalendarMeeting(id, responseStatus),
    onSuccess: (_d, vars) => {
      invalidateAll(qc)
      toast.success(`Response saved (${vars.responseStatus})`)
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const cancelMeeting = useMutation({
    mutationFn: (id: string) => academicsService.cancelCalendarMeeting(id),
    onSuccess: () => {
      invalidateAll(qc)
      toast.success('Meeting cancelled & participant slots released')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => academicsService.deleteCalendarEvent(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Calendar item deleted') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, respond, cancelMeeting, remove }
}

// ─── Attendance ────────────────────────────────────────
export function useAttendanceRecords(
  params: ListParams & Scope & { date?: string; class?: string; section?: string } = {},
) {
  return useQuery({
    queryKey: academicsKeys.attendance(params),
    queryFn: () => academicsService.getAttendanceRecords(params),
  })
}

export function useAttendanceSession(
  scope: Scope & { date: string; class: string; section: string },
) {
  return useQuery({
    queryKey: academicsKeys.attendanceSession(scope),
    queryFn: () =>
      academicsService.getAttendanceForSession(
        scope.tenantId!,
        scope.schoolId!,
        scope.date,
        scope.class,
        scope.section,
      ),
    enabled: !!scope.tenantId && !!scope.schoolId && !!scope.date && !!scope.class && !!scope.section,
  })
}

export function useAttendanceSummary(
  scope: Scope & { date: string; class: string; section: string },
) {
  return useQuery({
    queryKey: academicsKeys.attendanceSummary(scope),
    queryFn: () =>
      academicsService.getAttendanceSummary(
        scope.tenantId!,
        scope.schoolId!,
        scope.date,
        scope.class,
        scope.section,
      ),
    enabled: !!scope.tenantId && !!scope.schoolId && !!scope.date && !!scope.class && !!scope.section,
  })
}

export function useAttendanceHistoryReport(params: AttendanceHistoryReportParams, enabled = true) {
  return useQuery({
    queryKey: academicsKeys.attendanceHistoryReport(params),
    queryFn: () => academicsService.getAttendanceHistoryReport(params),
    enabled,
  })
}

export function useAttendanceSettings(scope: Scope, enabled = true) {
  return useQuery({
    queryKey: academicsKeys.attendanceSettings(scope),
    queryFn: () => academicsService.getAttendanceSettings(),
    enabled: Boolean(scope.tenantId && scope.schoolId && enabled),
  })
}

export function useAttendanceMutations() {
  const qc = useQueryClient()
  const mark = useMutation({
    mutationFn: (payload: MarkAttendancePayload) => academicsService.markAttendance(payload),
    onSuccess: () => { invalidateAll(qc); toast.success('Attendance saved successfully') },
    onError: (e: Error) => toast.error(e.message),
  })
  const updateRecord = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateAttendanceRecordPayload }) =>
      academicsService.updateAttendanceRecord(id, payload),
    onSuccess: () => { invalidateAll(qc); toast.success('Attendance record updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const saveSettings = useMutation({
    mutationFn: (payload: Partial<AttendanceSettings>) =>
      academicsService.updateAttendanceSettings(payload),
    onSuccess: () => { invalidateAll(qc); toast.success('Attendance reporting rules saved') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { mark, updateRecord, saveSettings }
}

// ─── LMS ───────────────────────────────────────────────
export function useCourses(params: ListParams & Scope & { status?: string; class?: string } = {}) {
  return useQuery({
    queryKey: academicsKeys.courses(params),
    queryFn: () => academicsService.getCourses(params),
  })
}

export function useCourseStudents(id?: string) {
  return useQuery({
    queryKey: academicsKeys.courseStudents(id || ''),
    queryFn: () => academicsService.getCourseStudents(id!),
    enabled: Boolean(id),
  })
}

export function useCourseMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: Omit<LMSCourse, 'id' | 'createdAt' | 'updatedAt'>) =>
      academicsService.createCourse(data),
    onSuccess: () => { invalidateAll(qc); toast.success('Course created') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<LMSCourse> }) =>
      academicsService.updateCourse(id, data),
    onSuccess: () => { invalidateAll(qc); toast.success('Course updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => academicsService.deleteCourse(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Course deleted') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove }
}

// ─── Exams ─────────────────────────────────────────────
export function useExams(params: ListParams & Scope & { status?: string; examType?: string } = {}) {
  return useQuery({
    queryKey: academicsKeys.exams(params),
    queryFn: () => academicsService.getExams(params),
  })
}

export function useExamMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: Omit<Exam, 'id' | 'createdAt' | 'updatedAt'>) =>
      academicsService.createExam(data),
    onSuccess: () => { invalidateAll(qc); toast.success('Exam scheduled') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Exam> }) =>
      academicsService.updateExam(id, data),
    onSuccess: () => { invalidateAll(qc); toast.success('Exam updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => academicsService.deleteExam(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Exam deleted') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove }
}

// ─── Results ───────────────────────────────────────────
export function useResults(params: ListParams & Scope & { status?: string; examId?: string } = {}) {
  return useQuery({
    queryKey: academicsKeys.results(params),
    queryFn: () => academicsService.getResults(params),
  })
}

export function useResultMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: Omit<ExamResult, 'id' | 'createdAt' | 'updatedAt'>) =>
      academicsService.createResult(data),
    onSuccess: () => { invalidateAll(qc); toast.success('Result added') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<ExamResult> }) =>
      academicsService.updateResult(id, data),
    onSuccess: () => { invalidateAll(qc); toast.success('Result updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const publish = useMutation({
    mutationFn: (id: string) => academicsService.publishResult(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Result published') },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => academicsService.deleteResult(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Result deleted') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, publish, remove }
}

// ─── Homework ──────────────────────────────────────────
export function useHomework(params: ListParams & Scope & { status?: string } = {}) {
  return useQuery({
    queryKey: academicsKeys.homework(params),
    queryFn: () => academicsService.getHomework(params),
  })
}

export function useHomeworkMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: Omit<Homework, 'id' | 'createdAt' | 'updatedAt'>) =>
      academicsService.createHomework(data),
    onSuccess: () => { invalidateAll(qc); toast.success('Homework assigned') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Homework> }) =>
      academicsService.updateHomework(id, data),
    onSuccess: () => { invalidateAll(qc); toast.success('Homework updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => academicsService.deleteHomework(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Homework deleted') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove }
}

// ─── Assignments ───────────────────────────────────────
export function useAssignments(
  params: ListParams & Scope & { status?: string; assignmentType?: string } = {},
) {
  return useQuery({
    queryKey: academicsKeys.assignments(params),
    queryFn: () => academicsService.getAssignments(params),
  })
}

export function useMyAssignments() {
  return useQuery({
    queryKey: [...academicsKeys.all, 'my-assignments'],
    queryFn: () => academicsService.getMyAssignments(),
  })
}

export function useAssignmentMutations() {
  const qc = useQueryClient()
  const invalidate = () => {
    invalidateAll(qc)
    qc.invalidateQueries({ queryKey: [...academicsKeys.all, 'my-assignments'] })
  }
  const create = useMutation({
    mutationFn: (data: Omit<Assignment, 'id' | 'createdAt' | 'updatedAt'>) =>
      academicsService.createAssignment(data),
    onSuccess: () => { invalidate(); toast.success('Assignment created') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Assignment> }) =>
      academicsService.updateAssignment(id, data),
    onSuccess: () => { invalidate(); toast.success('Assignment updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => academicsService.deleteAssignment(id),
    onSuccess: () => { invalidate(); toast.success('Assignment deleted') },
    onError: (e: Error) => toast.error(e.message),
  })
  const submit = useMutation({
    mutationFn: ({ id, data }: { id: string; data: { content?: string; attachmentUrl?: string } }) =>
      academicsService.submitAssignment(id, data),
    onSuccess: () => { invalidate(); toast.success('Assignment submitted') },
    onError: (e: Error) => toast.error(e.message),
  })
  const grade = useMutation({
    mutationFn: ({
      submissionId, data,
    }: { submissionId: string; data: { marks?: number; feedback?: string; status?: string } }) =>
      academicsService.gradeSubmission(submissionId, data),
    onSuccess: () => { invalidate(); toast.success('Submission graded') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove, submit, grade }
}
