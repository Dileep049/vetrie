export type ExamType = 'unit_test' | 'mid_term' | 'final' | 'practical' | 'oral'
export type ExamStatus = 'scheduled' | 'ongoing' | 'completed' | 'cancelled'

export interface Exam {
  id: string
  tenantId: string
  schoolId: string
  title: string
  subject: string
  examType: ExamType
  class: string
  section: string
  examDate: string
  startTime: string
  endTime: string
  maxMarks: number
  room?: string
  teacherId: string
  teacherName: string
  status: ExamStatus
  instructions?: string
  createdAt: string
  updatedAt: string
}
