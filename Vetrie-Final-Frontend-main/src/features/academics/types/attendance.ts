export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused'

export interface AttendanceRecord {
  id: string
  tenantId: string
  schoolId: string
  date: string
  class: string
  section: string
  studentId: string
  studentName: string
  rollNumber?: string
  status: AttendanceStatus
  remarks?: string
  markedBy?: string
  createdAt: string
  updatedAt: string
}

export interface AttendanceSummary {
  date: string
  class: string
  section: string
  total: number
  present: number
  absent: number
  late: number
  excused: number
  percentage: number
}

export interface MarkAttendancePayload {
  tenantId: string
  schoolId: string
  date: string
  class: string
  section: string
  markedBy?: string
  records: {
    studentId: string
    studentName?: string
    rollNumber?: string
    status: AttendanceStatus
    remarks?: string
  }[]
}
