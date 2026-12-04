export type HomeworkStatus = 'assigned' | 'submitted' | 'graded' | 'overdue'

export interface Homework {
  id: string
  tenantId: string
  schoolId: string
  title: string
  description: string
  subject: string
  class: string
  section: string
  teacherId: string
  teacherName: string
  assignedDate: string
  dueDate: string
  status: HomeworkStatus
  submissionCount: number
  totalStudents: number
  createdAt: string
  updatedAt: string
}
