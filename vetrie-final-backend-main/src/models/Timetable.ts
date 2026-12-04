import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface ITimetableSlot {
  id: string
  tenantId: string
  schoolId: string
  timetableVersionId?: string
  academicYearId?: string
  classId?: string
  sectionId?: string
  subjectId?: string
  roomId?: string
  isLocked: boolean
  class: string
  section: string
  dayOfWeek: string
  period: number
  startTime: string
  endTime: string
  subject: string
  teacherId: string
  teacherName: string
  room?: string
  createdAt: string
  updatedAt: string
}

const timetableSchema = defineSchoolScopedSchema(
  {
    timetableVersionId: { type: String, index: true },
    academicYearId: { type: String, index: true },
    classId: { type: String, index: true },
    sectionId: { type: String, index: true },
    subjectId: { type: String, index: true },
    roomId: { type: String, index: true },
    isLocked: { type: Boolean, default: false },
    class: { type: String, required: true, index: true },
    section: { type: String, required: true },
    dayOfWeek: { type: String, required: true },
    period: { type: Number, required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    subject: { type: String, required: true },
    teacherId: { type: String, required: true },
    teacherName: { type: String, required: true },
    room: String,
  },
  'timetable',
  [
    { schoolId: 1, timetableVersionId: 1, dayOfWeek: 1, period: 1 },
    { schoolId: 1, timetableVersionId: 1, teacherId: 1, dayOfWeek: 1, period: 1 },
    { schoolId: 1, timetableVersionId: 1, roomId: 1, dayOfWeek: 1, period: 1 },
  ],
)

export const TimetableModel = model<ITimetableSlot>('TimetableSlot', timetableSchema)
