import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface ICalendarEvent {
  id: string
  tenantId: string
  schoolId: string
  title: string
  description?: string
  type: string
  startDate: string
  endDate: string
  allDay: boolean
  location?: string
  class?: string
  color?: string
  createdAt: string
  updatedAt: string
}

const calendarSchema = defineSchoolScopedSchema(
  {
    title: { type: String, required: true },
    description: String,
    type: { type: String, required: true },
    startDate: { type: String, required: true, index: true },
    endDate: { type: String, required: true },
    allDay: { type: Boolean, default: false },
    location: String,
    class: String,
    color: String,
  },
  'calendar_events',
)

export const CalendarModel = model<ICalendarEvent>('CalendarEvent', calendarSchema)
