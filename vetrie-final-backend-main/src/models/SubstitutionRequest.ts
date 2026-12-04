import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type SubstitutionSource = 'leave' | 'staff_attendance' | 'manual'

export type SubstitutionStatus =
  | 'pending'
  | 'assigned'
  | 'acknowledged'
  | 'declined'
  | 'completed'
  | 'cancelled'
  | 'unassigned'

export interface ISubstitutionRequest {
  id: string
  tenantId: string
  schoolId: string
  date: string
  dayOfWeek: string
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
  createdAt: string
  updatedAt: string
}

const substitutionRequestSchema = defineSchoolScopedSchema(
  {
    date: { type: String, required: true, index: true },
    dayOfWeek: { type: String, required: true },
    period: { type: Number, required: true },
    startTime: String,
    endTime: String,
    academicYearId: { type: String, required: true },
    timetableVersionId: { type: String, required: true },
    originalSlotId: { type: String, required: true, index: true },
    absentTeacherId: { type: String, required: true, index: true },
    absentTeacherName: { type: String, required: true },
    classId: String,
    sectionId: String,
    class: { type: String, required: true },
    section: { type: String, required: true },
    subjectId: String,
    subject: { type: String, required: true },
    roomId: String,
    room: String,
    source: {
      type: String,
      enum: ['leave', 'staff_attendance', 'manual'],
      required: true,
    },
    sourceRefId: String,
    status: {
      type: String,
      enum: ['pending', 'assigned', 'acknowledged', 'declined', 'completed', 'cancelled', 'unassigned'],
      default: 'pending',
      index: true,
    },
    substituteTeacherId: { type: String, index: true },
    substituteTeacherName: String,
    assignedBy: String,
    assignedAt: String,
    acknowledgedAt: String,
    declineReason: String,
    notes: String,
  },
  'substitution_requests',
  [
    { schoolId: 1, date: 1, status: 1 },
    { schoolId: 1, substituteTeacherId: 1, date: 1 },
  ],
)

substitutionRequestSchema.index(
  { schoolId: 1, date: 1, originalSlotId: 1 },
  { unique: true },
)

export const SubstitutionRequestModel = model<ISubstitutionRequest>(
  'SubstitutionRequest',
  substitutionRequestSchema,
)
