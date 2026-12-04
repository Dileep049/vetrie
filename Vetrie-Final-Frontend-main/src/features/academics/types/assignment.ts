export type AssignmentStatus = 'open' | 'closed' | 'graded'
export type AssignmentType = 'project' | 'lab' | 'essay' | 'presentation' | 'group_work'
export type SubmissionStatus = 'submitted' | 'late' | 'graded' | 'returned'

export interface Assignment {
  id: string
  tenantId: string
  schoolId: string
  title: string
  description: string
  subject: string
  assignmentType: AssignmentType
  class: string
  section: string
  teacherId: string
  teacherName: string
  assignedDate: string
  dueDate: string
  maxMarks: number
  status: AssignmentStatus
  submissionCount: number
  totalStudents: number
  classId?: string
  sectionId?: string
  instructions?: string
  attachmentUrl?: string
  createdAt: string
  updatedAt: string
}

export interface AssignmentSubmission {
  id: string
  tenantId: string
  schoolId: string
  assignmentId: string
  studentId: string
  studentName: string
  content?: string
  attachmentUrl?: string
  status: SubmissionStatus
  marks?: number
  feedback?: string
  gradedBy?: string
  gradedByName?: string
  submittedAt: string
  gradedAt?: string
  createdAt: string
  updatedAt: string
}

export interface MyAssignmentItem extends Assignment {
  mySubmission?: AssignmentSubmission | null
}
