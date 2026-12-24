export type CourseStatus = 'draft' | 'published' | 'archived'

export interface CourseMaterial {
  id: string
  title: string
  type: 'note' | 'video' | 'link' | 'document'
  url?: string
  description?: string
  durationMinutes?: number
}

export interface CourseAssessment {
  id: string
  title: string
  type: 'quiz' | 'assignment' | 'exam'
  maxMarks?: number
  dueDate?: string
  linkedId?: string
}

export interface LMSCourse {
  id: string
  tenantId: string
  schoolId: string
  title: string
  description: string
  academicYear?: string
  subjectId?: string
  subject: string
  classId?: string
  class: string
  sectionId?: string
  section: string
  teacherId: string
  teacherName: string
  enrolledStudentIds?: string[]
  materials?: CourseMaterial[]
  assessments?: CourseAssessment[]
  status: CourseStatus
  chaptersCount: number
  durationMinutes: number
  createdAt: string
  updatedAt: string
}
