import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IAttendanceHistoryEntry {
  changedAt: string
  changedBy: string
  fromStatus?: string
  toStatus: string
  reason?: string
  countInReport?: boolean
  remarks?: string
  changes?: string
}

export interface IAttendance {
  id: string
  tenantId: string
  schoolId: string
  date: string
  academicYear?: string
  termId?: string
  termName?: string
  class: string
  section: string
  studentId: string
  studentName: string
  rollNumber?: string
  /** Includes historical 'excused' for backward compatibility with older records */
  status: 'present' | 'absent' | 'late' | 'excused'
  absenceReason?: string
  absenceReasonOther?: string
  countInReport?: boolean
  lateReason?: string
  lateReasonOther?: string
  scheduledArrivalTime?: string
  actualArrivalTime?: string
  minutesLate?: number
  remarks?: string
  markedBy?: string
  updatedBy?: string
  history?: IAttendanceHistoryEntry[]
  createdAt: string
  updatedAt: string
}

const historyEntrySchema = {
  changedAt: { type: String, required: true },
  changedBy: { type: String, required: true },
  fromStatus: String,
  toStatus: { type: String, required: true },
  reason: String,
  countInReport: Boolean,
  remarks: String,
  changes: String,
}

const attendanceSchema = defineSchoolScopedSchema(
  {
    date: { type: String, required: true, index: true },
    academicYear: { type: String, index: true },
    termId: { type: String, index: true },
    termName: String,
    class: { type: String, required: true },
    section: { type: String, required: true },
    studentId: { type: String, required: true, index: true },
    studentName: { type: String, required: true },
    rollNumber: String,
    status: { type: String, required: true },
    absenceReason: String,
    absenceReasonOther: String,
    countInReport: { type: Boolean, default: true },
    lateReason: String,
    lateReasonOther: String,
    scheduledArrivalTime: String,
    actualArrivalTime: String,
    minutesLate: Number,
    remarks: String,
    markedBy: String,
    updatedBy: String,
    history: { type: [historyEntrySchema], default: [] },
  },
  'attendance',
  [{ class: 1, section: 1 }],
)

export const AttendanceModel = model<IAttendance>('Attendance', attendanceSchema)
