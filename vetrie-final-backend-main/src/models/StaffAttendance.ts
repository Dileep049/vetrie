import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type StaffAttendanceStatus = 'present' | 'absent' | 'late' | 'half_day' | 'on_leave'

export interface IStaffAttendance {
  id: string
  tenantId: string
  schoolId: string
  date: string
  department?: string
  staffId: string
  staffName: string
  employeeId?: string
  status: StaffAttendanceStatus
  remarks?: string
  markedBy?: string
  createdAt: string
  updatedAt: string
}

const schema = defineSchoolScopedSchema(
  {
    date: { type: String, required: true, index: true },
    department: String,
    staffId: { type: String, required: true, index: true },
    staffName: { type: String, required: true },
    employeeId: String,
    status: { type: String, required: true },
    remarks: String,
    markedBy: String,
  },
  'staff_attendance',
  [{ date: 1 }, { staffId: 1, date: 1 }],
)

export const StaffAttendanceModel = model<IStaffAttendance>('StaffAttendance', schema)
