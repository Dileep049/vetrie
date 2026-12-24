import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface ICalendarAudienceTargets {
  departments?: string[]
  grades?: string[]
  sections?: string[] // Format: "Grade 3::A"
  studentIds?: string[]
  parentIds?: string[]
  staffIds?: string[]
  userIds?: string[]
}

export interface ICalendarParticipant {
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

export interface ICalendarEvent {
  id: string
  tenantId: string
  schoolId: string
  title: string
  description?: string
  type: string
  category?: 'event' | 'meeting' | 'holiday'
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
  /** Multi-select audience scopes */
  audienceScopes?: string[]
  audienceTargets?: ICalendarAudienceTargets
  /** Meeting-specific fields (single shared record linked to participants) */
  meetingType?: string
  meetingMode?: 'in_person' | 'online' | 'hybrid'
  meetingLink?: string
  agenda?: string
  department?: string
  blockCalendar?: boolean
  isMandatoryBlocking?: boolean
  reminderMinutes?: number
  participants?: ICalendarParticipant[]
  meetingStatus?: 'scheduled' | 'rescheduled' | 'cancelled' | 'completed'
  /** Holiday-specific fields */
  holidayCategory?: 'public' | 'school' | 'festival' | 'vacation' | 'special' | 'campus'
  campus?: string
  excludeFromWorkingDays?: boolean
  createdAt: string
  updatedAt: string
}

const audienceTargetsSchema = {
  departments: { type: [String], default: undefined },
  grades: { type: [String], default: undefined },
  sections: { type: [String], default: undefined },
  studentIds: { type: [String], default: undefined },
  parentIds: { type: [String], default: undefined },
  staffIds: { type: [String], default: undefined },
  userIds: { type: [String], default: undefined },
}

const participantSchema = {
  participantKey: { type: String, required: true },
  userId: String,
  staffId: String,
  name: { type: String, required: true },
  email: String,
  role: String,
  department: String,
  responseStatus: {
    type: String,
    enum: ['pending', 'accepted', 'declined', 'tentative'],
    default: 'pending',
  },
  slotBlocked: { type: Boolean, default: true },
  respondedAt: String,
}

const calendarSchema = defineSchoolScopedSchema(
  {
    title: { type: String, required: true },
    description: String,
    type: { type: String, required: true },
    category: { type: String, enum: ['event', 'meeting', 'holiday'], index: true },
    startDate: { type: String, required: true, index: true },
    endDate: { type: String, required: true },
    startTime: String,
    endTime: String,
    allDay: { type: Boolean, default: false },
    location: String,
    class: String,
    color: String,
    organizerId: { type: String, index: true },
    organizerName: String,
    organizerEmail: String,
    audienceScopes: { type: [String], default: undefined },
    audienceTargets: { type: audienceTargetsSchema, default: undefined },
    meetingType: String,
    meetingMode: { type: String, enum: ['in_person', 'online', 'hybrid'] },
    meetingLink: String,
    agenda: String,
    department: String,
    blockCalendar: Boolean,
    isMandatoryBlocking: Boolean,
    reminderMinutes: Number,
    participants: { type: [participantSchema], default: undefined },
    meetingStatus: {
      type: String,
      enum: ['scheduled', 'rescheduled', 'cancelled', 'completed'],
    },
    holidayCategory: {
      type: String,
      enum: ['public', 'school', 'festival', 'vacation', 'special', 'campus'],
    },
    campus: String,
    excludeFromWorkingDays: Boolean,
  },
  'calendar_events',
)

export const CalendarModel = model<ICalendarEvent>('CalendarEvent', calendarSchema)
