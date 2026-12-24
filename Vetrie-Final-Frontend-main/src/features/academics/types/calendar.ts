export type CalendarEventType =
  | 'holiday'
  | 'exam'
  | 'meeting'
  | 'event'
  | 'sports'
  | 'other'

export type CalendarCategory = 'event' | 'meeting' | 'holiday'

export type CalendarAudienceScope =
  | 'all_users'
  | 'all_students'
  | 'all_parents'
  | 'all_staff'
  | 'academic_staff'
  | 'administrative_staff'
  | 'class_teachers'
  | 'subject_teachers'
  | 'coordinators'
  | 'selected_departments'
  | 'selected_grades'
  | 'selected_sections'
  | 'selected_students'
  | 'selected_parents'
  | 'selected_staff'
  | 'individual_users'
  | 'only_me'

export interface CalendarAudienceTargets {
  departments?: string[]
  grades?: string[]
  sections?: string[]
  studentIds?: string[]
  parentIds?: string[]
  staffIds?: string[]
  userIds?: string[]
}

export interface CalendarParticipant {
  participantKey: string
  userId?: string
  staffId?: string
  name: string
  email?: string
  role?: string
  department?: string
  responseStatus: 'pending' | 'accepted' | 'declined' | 'tentative'
  slotBlocked: boolean
  respondedAt?: string
}

export type MeetingType =
  | 'department'
  | 'academic_staff'
  | 'coordinator'
  | 'administrative'
  | 'principal'
  | 'individual'
  | 'internal_discussion'
  | 'other'

export type MeetingMode = 'in_person' | 'online' | 'hybrid'

export type HolidayCategory = 'public' | 'school' | 'festival' | 'vacation' | 'special' | 'campus'

export interface CalendarEvent {
  id: string
  tenantId: string
  schoolId: string
  title: string
  description?: string
  type: CalendarEventType
  category?: CalendarCategory
  startDate: string
  endDate: string
  startTime?: string
  endTime?: string
  allDay: boolean
  location?: string
  class?: string
  color?: string
  organizerId?: string
  organizerName?: string
  organizerEmail?: string
  audienceScopes?: CalendarAudienceScope[]
  audienceTargets?: CalendarAudienceTargets
  meetingType?: MeetingType | string
  meetingMode?: MeetingMode
  meetingLink?: string
  agenda?: string
  department?: string
  blockCalendar?: boolean
  isMandatoryBlocking?: boolean
  reminderMinutes?: number
  participants?: CalendarParticipant[]
  meetingStatus?: 'scheduled' | 'rescheduled' | 'cancelled' | 'completed'
  holidayCategory?: HolidayCategory
  campus?: string
  excludeFromWorkingDays?: boolean
  createdAt: string
  updatedAt: string
}

export interface CalendarOptionsResponse {
  departments: Array<{ id: string; name: string }>
  grades: string[]
  sections: Array<{ key: string; label: string; grade: string; section: string }>
  staff: Array<{
    id: string
    userId?: string
    name: string
    email?: string
    department?: string
    designation?: string
    staffCategory?: string
  }>
  students: Array<{
    id: string
    name: string
    class: string
    section: string
    rollNumber?: string
  }>
  parents: Array<{
    id: string
    name: string
    email?: string
    phone?: string
  }>
  users: Array<{
    id: string
    name: string
    email: string
    role: string
    department?: string
  }>
  permissions: {
    canBlockCalendars: boolean
    canMandatoryBlock: boolean
  }
}

export interface CalendarConflictCheckResponse {
  date: string
  startTime: string
  endTime: string
  hasConflicts: boolean
  busyCount: number
  participantStatuses: Array<{
    participantKey: string
    available: boolean
    conflicts: Array<{
      eventId: string
      title: string
      startTime?: string
      endTime?: string
    }>
  }>
  suggestedSlots: Array<{ startTime: string; endTime: string }>
}

export type CalendarMutationPayload = Partial<Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'>> & {
  title: string
  type: CalendarEventType
  startDate: string
  endDate: string
  allDay: boolean
}
