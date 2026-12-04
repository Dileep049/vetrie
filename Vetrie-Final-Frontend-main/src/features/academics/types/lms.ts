export type CourseStatus = 'draft' | 'published' | 'archived'

export interface LMSCourse {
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
  status: CourseStatus
  chaptersCount: number
  durationMinutes: number
  createdAt: string
  updatedAt: string
}
