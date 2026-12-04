export type ResultStatus = 'draft' | 'published' | 'withheld'

export interface ExamResult {
  id: string
  tenantId: string
  schoolId: string
  examId: string
  examTitle: string
  subject: string
  class: string
  section: string
  studentId: string
  studentName: string
  rollNumber: string
  marksObtained: number
  maxMarks: number
  grade: string
  percentage: number
  status: ResultStatus
  remarks?: string
  publishedAt?: string
  createdAt: string
  updatedAt: string
}
