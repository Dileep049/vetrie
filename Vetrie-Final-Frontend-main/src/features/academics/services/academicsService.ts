import type {
  DirectSubjectDemandInput,
  GenerationConfig,
  MyTimetableResponse,
  ReadinessReport,
  SubstitutionCandidate,
  SubstitutionDeliveryRecord,
  SubstitutionQueueResponse,
  SubstitutionRequest,
  TargetSectionInput,
  TimetableAnalyticsResponse,
  TimetableAuditLog,
  TimetableGenerationJob,
  TimetableSlot,
  TimetableVersion,
  TodayScheduleResponse,
} from '../types/timetable'
import type {
  CalendarCategory,
  CalendarConflictCheckResponse,
  CalendarEvent,
  CalendarMutationPayload,
  CalendarOptionsResponse,
} from '../types/calendar'
import type {
  AttendanceHistoryReportParams,
  AttendanceHistoryReportResponse,
  AttendanceRecord,
  AttendanceSessionResponse,
  AttendanceSettings,
  AttendanceSummary,
  MarkAttendancePayload,
  UpdateAttendanceRecordPayload,
} from '../types/attendance'
import type { LMSCourse } from '../types/lms'
import type { Exam } from '../types/exams'
import type { ExamResult } from '../types/results'
import type { Homework } from '../types/homework'
import type { Assignment } from '../types/assignment'
import type { ListParams } from '../types'
import { apiGet, apiGetPaginated, apiPost, apiPut, apiPatch, apiDelete } from '@/lib/http'

export const academicsService = {
  // Timetable
  async getTimetable(
    params: ListParams & {
      tenantId?: string
      schoolId?: string
      class?: string
      section?: string
      timetableVersionId?: string
      academicYearId?: string
    } = {},
  ) {
    return apiGetPaginated<TimetableSlot>('/academics/timetable', params)
  },

  async getTimetableGrid(
    tenantId: string,
    schoolId: string,
    className: string,
    section: string,
    options?: { timetableVersionId?: string; academicYearId?: string },
  ) {
    const res = await apiGetPaginated<TimetableSlot>('/academics/timetable', {
      tenantId,
      schoolId,
      class: className,
      section,
      limit: 1000,
      ...(options?.timetableVersionId ? { timetableVersionId: options.timetableVersionId } : {}),
      ...(options?.academicYearId ? { academicYearId: options.academicYearId } : {}),
    })
    return res.data
  },

  async getMyTimetable(params: { studentId?: string } = {}) {
    return apiGet<MyTimetableResponse>('/academics/timetable/my', params)
  },

  async getTodaySchedule(params: { date?: string; studentId?: string } = {}) {
    return apiGet<TodayScheduleResponse>('/academics/timetable/today', params)
  },

  async getTimetableAnalytics(params: { timetableVersionId?: string } = {}) {
    return apiGet<TimetableAnalyticsResponse>('/academics/timetable/analytics', params)
  },

  async createTimetableSlot(data: Omit<TimetableSlot, 'id' | 'createdAt' | 'updatedAt'>) {
    return apiPost<TimetableSlot>('/academics/timetable', data)
  },

  async updateTimetableSlot(id: string, data: Partial<TimetableSlot>) {
    return apiPut<TimetableSlot>(`/academics/timetable/${id}`, data)
  },

  async deleteTimetableSlot(id: string) {
    await apiDelete(`/academics/timetable/${id}`)
  },

  async getTimetableVersions(
    params: { tenantId?: string; schoolId?: string; academicYearId?: string; divisionId?: string; status?: string } = {},
  ) {
    return apiGet<TimetableVersion[]>('/academics/timetable/versions', params)
  },

  async createTimetableVersion(data: {
    academicYearId?: string
    divisionId?: string
    name?: string
    effectiveFrom?: string
    effectiveTo?: string
    sourceVersionId?: string
  }) {
    return apiPost<TimetableVersion>('/academics/timetable/versions', data)
  },

  async publishTimetableVersion(id: string, reason?: string) {
    return apiPost<TimetableVersion>(`/academics/timetable/versions/${id}/publish`, { reason })
  },

  async getTimetableAuditLogs(versionId: string) {
    return apiGet<TimetableAuditLog[]>(`/academics/timetable/versions/${versionId}/audit`)
  },

  async validateTimetableReadiness(data: {
    academicYearId?: string
    divisionId?: string
    sourceVersionId?: string
  } = {}) {
    return apiPost<ReadinessReport>('/academics/timetable/validate-readiness', data)
  },

  async startTimetableGeneration(data: {
    academicYearId?: string
    divisionId?: string
    sourceVersionId?: string
    draftName?: string
    config?: Partial<GenerationConfig>
    targetSections?: TargetSectionInput[]
    directDemands?: DirectSubjectDemandInput[]
    autoFillRemaining?: boolean
  }) {
    return apiPost<TimetableGenerationJob>('/academics/timetable/generate', data)
  },

  async getTimetableGenerationJob(id: string) {
    return apiGet<TimetableGenerationJob>(`/academics/timetable/generation-jobs/${id}`)
  },

  async cancelTimetableGenerationJob(id: string) {
    return apiPost<TimetableGenerationJob>(`/academics/timetable/generation-jobs/${id}/cancel`)
  },

  // Substitutions
  async getSubstitutions(params: { date?: string; status?: string } = {}) {
    return apiGet<SubstitutionQueueResponse>('/academics/substitutions', params)
  },

  async createManualAbsence(data: {
    teacherId: string
    date: string
    periods?: number[]
    notes?: string
  }) {
    return apiPost<{ date: string; createdOrMatchedCount: number; requests: SubstitutionRequest[] }>(
      '/academics/substitutions/manual',
      data,
    )
  },

  async getSubstitutionCandidates(id: string) {
    return apiGet<{ request: SubstitutionRequest; candidates: SubstitutionCandidate[] }>(
      `/academics/substitutions/${id}/candidates`,
    )
  },

  async assignSubstitute(id: string, data: { substituteTeacherId: string; notes?: string }) {
    return apiPost<SubstitutionRequest>(`/academics/substitutions/${id}/assign`, data)
  },

  async getMyCovers(params: { date?: string } = {}) {
    return apiGet<SubstitutionRequest[]>('/academics/substitutions/my', params)
  },

  async acknowledgeCover(id: string, data: { action: 'accept' | 'decline'; reason?: string }) {
    return apiPost<SubstitutionRequest>(`/academics/substitutions/${id}/acknowledge`, data)
  },

  async recordSubstitutionDelivery(
    id: string,
    data: { conducted: boolean; topicsCovered?: string; homeworkAssigned?: string; notes?: string },
  ) {
    return apiPost<{ request: SubstitutionRequest; deliveryRecord: SubstitutionDeliveryRecord }>(
      `/academics/substitutions/${id}/delivery`,
      data,
    )
  },

  // Calendar
  async getCalendarEvents(
    params: ListParams & { tenantId?: string; schoolId?: string; type?: string; category?: CalendarCategory | 'all'; month?: string } = {},
  ) {
    return apiGetPaginated<CalendarEvent>('/academics/calendar', params)
  },

  async getEventsForDate(
    tenantId: string,
    schoolId: string,
    date: string,
    category?: CalendarCategory | 'all',
  ) {
    const res = await apiGetPaginated<CalendarEvent>('/academics/calendar', {
      tenantId,
      schoolId,
      date,
      category,
      limit: 100,
    })
    return res.data.filter((e) => e.startDate <= date && e.endDate >= date)
  },

  async getCalendarOptions() {
    return apiGet<CalendarOptionsResponse>('/academics/calendar/options')
  },

  async checkCalendarConflicts(data: {
    date: string
    startTime: string
    endTime: string
    participantKeys: string[]
    excludeEventId?: string
  }) {
    return apiPost<CalendarConflictCheckResponse>('/academics/calendar/check-conflicts', data)
  },

  async createCalendarEvent(data: CalendarMutationPayload) {
    return apiPost<CalendarEvent>('/academics/calendar', data)
  },

  async updateCalendarEvent(id: string, data: Partial<CalendarEvent>) {
    return apiPut<CalendarEvent>(`/academics/calendar/${id}`, data)
  },

  async respondToCalendarMeeting(id: string, responseStatus: 'accepted' | 'declined' | 'tentative') {
    return apiPost<CalendarEvent>(`/academics/calendar/${id}/respond`, { responseStatus })
  },

  async cancelCalendarMeeting(id: string) {
    return apiPost<CalendarEvent>(`/academics/calendar/${id}/cancel`, {})
  },

  async deleteCalendarEvent(id: string) {
    await apiDelete(`/academics/calendar/${id}`)
  },

  // Attendance
  async getAttendanceRecords(params: ListParams & { tenantId?: string; schoolId?: string; date?: string; class?: string; section?: string } = {}) {
    return apiGetPaginated<AttendanceRecord>('/academics/attendance', params)
  },

  async getAttendanceForSession(tenantId: string, schoolId: string, date: string, className: string, section: string) {
    return apiGet<AttendanceSessionResponse>('/attendance/session', {
      tenantId, schoolId, date, class: className, section,
    })
  },

  async markAttendance(payload: MarkAttendancePayload) {
    return apiPost<AttendanceRecord[]>('/attendance/mark', payload)
  },

  async updateAttendanceRecord(id: string, payload: UpdateAttendanceRecordPayload) {
    return apiPatch<AttendanceRecord>(`/attendance/${id}`, payload)
  },

  async getAttendanceHistoryReport(params: AttendanceHistoryReportParams) {
    return apiGet<AttendanceHistoryReportResponse>('/attendance/history-report', params)
  },

  async getAttendanceSettings() {
    return apiGet<AttendanceSettings>('/attendance/settings')
  },

  async updateAttendanceSettings(payload: Partial<AttendanceSettings>) {
    return apiPut<AttendanceSettings>('/attendance/settings', payload)
  },

  async getAttendanceSummary(tenantId: string, schoolId: string, date: string, className: string, section: string) {
    return apiGet<AttendanceSummary>('/attendance/summary', {
      tenantId, schoolId, date, class: className, section,
    })
  },

  // LMS
  async getCourses(params: ListParams & { tenantId?: string; schoolId?: string; status?: string; class?: string } = {}) {
    return apiGetPaginated<LMSCourse>('/academics/courses', params)
  },

  async getCourseStudents(id: string) {
    return apiGet<Array<{ id: string; name: string; studentCode: string; admissionNumber: string; rollNumber?: string; class: string; section: string }>>(
      `/academics/courses/${id}/students`,
    )
  },

  async createCourse(data: Omit<LMSCourse, 'id' | 'createdAt' | 'updatedAt'>) {
    return apiPost<LMSCourse>('/academics/courses', data)
  },

  async updateCourse(id: string, data: Partial<LMSCourse>) {
    return apiPut<LMSCourse>(`/academics/courses/${id}`, data)
  },

  async deleteCourse(id: string) {
    await apiDelete(`/academics/courses/${id}`)
  },

  // Exams
  async getExams(params: ListParams & { tenantId?: string; schoolId?: string; status?: string; examType?: string } = {}) {
    return apiGetPaginated<Exam>('/academics/exams', params)
  },

  async createExam(data: Omit<Exam, 'id' | 'createdAt' | 'updatedAt'>) {
    return apiPost<Exam>('/academics/exams', data)
  },

  async updateExam(id: string, data: Partial<Exam>) {
    return apiPut<Exam>(`/academics/exams/${id}`, data)
  },

  async deleteExam(id: string) {
    await apiDelete(`/academics/exams/${id}`)
  },

  // Results
  async getResults(params: ListParams & { tenantId?: string; schoolId?: string; status?: string; examId?: string } = {}) {
    return apiGetPaginated<ExamResult>('/academics/results', params)
  },

  async createResult(data: Omit<ExamResult, 'id' | 'createdAt' | 'updatedAt'>) {
    return apiPost<ExamResult>('/academics/results', data)
  },

  async updateResult(id: string, data: Partial<ExamResult>) {
    return apiPut<ExamResult>(`/academics/results/${id}`, data)
  },

  async publishResult(id: string) {
    return apiPost<ExamResult>(`/results/${id}/publish`, {})
  },

  async deleteResult(id: string) {
    await apiDelete(`/academics/results/${id}`)
  },

  // Homework
  async getHomework(params: ListParams & { tenantId?: string; schoolId?: string; status?: string; class?: string } = {}) {
    return apiGetPaginated<Homework>('/academics/homework', params)
  },

  async createHomework(data: Omit<Homework, 'id' | 'createdAt' | 'updatedAt'>) {
    return apiPost<Homework>('/academics/homework', data)
  },

  async updateHomework(id: string, data: Partial<Homework>) {
    return apiPut<Homework>(`/academics/homework/${id}`, data)
  },

  async deleteHomework(id: string) {
    await apiDelete(`/academics/homework/${id}`)
  },

  // Assignments
  async getAssignments(params: ListParams & { tenantId?: string; schoolId?: string; status?: string; assignmentType?: string } = {}) {
    return apiGetPaginated<Assignment>('/academics/assignments', params)
  },

  async createAssignment(data: Omit<Assignment, 'id' | 'createdAt' | 'updatedAt'>) {
    return apiPost<Assignment>('/academics/assignments', data)
  },

  async updateAssignment(id: string, data: Partial<Assignment>) {
    return apiPut<Assignment>(`/academics/assignments/${id}`, data)
  },

  async deleteAssignment(id: string) {
    await apiDelete(`/academics/assignments/${id}`)
  },

  async getMyAssignments() {
    return apiGet<{
      student: { id: string; name: string; class: string; section: string }
      items: import('../types/assignment').MyAssignmentItem[]
    }>('/academics/assignments/mine')
  },

  async submitAssignment(id: string, data: { content?: string; attachmentUrl?: string }) {
    return apiPost<import('../types/assignment').AssignmentSubmission>(
      `/academics/assignments/${id}/submit`,
      data,
    )
  },

  async getAssignmentSubmissions(id: string) {
    return apiGet<{
      assignment: Assignment
      submissions: import('../types/assignment').AssignmentSubmission[]
    }>(`/academics/assignments/${id}/submissions`)
  },

  async gradeSubmission(
    submissionId: string,
    data: { marks?: number; feedback?: string; status?: string },
  ) {
    return apiPost<import('../types/assignment').AssignmentSubmission>(
      `/academics/assignments/submissions/${submissionId}/grade`,
      data,
    )
  },
}
