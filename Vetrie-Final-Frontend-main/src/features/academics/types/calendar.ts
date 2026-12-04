export type CalendarEventType =
  | 'holiday'
  | 'exam'
  | 'meeting'
  | 'event'
  | 'sports'
  | 'other'

export interface CalendarEvent {
  id: string
  tenantId: string
  schoolId: string
  title: string
  description?: string
  type: CalendarEventType
  startDate: string
  endDate: string
  allDay: boolean
  location?: string
  class?: string
  color?: string
  createdAt: string
  updatedAt: string
}
