import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IAttendance {
  id: string
  tenantId: string
  schoolId: string
  date: string
  class: string
  section: string
  studentId: string
  studentName: string
  rollNumber?: string
  status: 'present' | 'absent' | 'late' | 'excused'
  remarks?: string
  markedBy?: string
  createdAt: string
  updatedAt: string
}

const attendanceSchema = defineSchoolScopedSchema(
  {
    date: { type: String, required: true, index: true },
    class: { type: String, required: true },
    section: { type: String, required: true },
    studentId: { type: String, required: true, index: true },
    studentName: { type: String, required: true },
    rollNumber: String,
    status: { type: String, required: true },
    remarks: String,
    markedBy: String,
  },
  'attendance',
  [{ date: 1 }, { class: 1, section: 1 }],
)

export const AttendanceModel = model<IAttendance>('Attendance', attendanceSchema)
