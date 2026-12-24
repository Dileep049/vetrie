import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface ICourseMaterial {
  id: string
  title: string
  type: 'note' | 'video' | 'link' | 'document'
  url?: string
  description?: string
  durationMinutes?: number
}

export interface ICourseAssessment {
  id: string
  title: string
  type: 'quiz' | 'assignment' | 'exam'
  maxMarks?: number
  dueDate?: string
  linkedId?: string
}

export interface ICourse {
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
  materials?: ICourseMaterial[]
  assessments?: ICourseAssessment[]
  status: 'draft' | 'published' | 'archived'
  chaptersCount: number
  durationMinutes: number
  createdAt: string
  updatedAt: string
}

const courseSchema = defineSchoolScopedSchema(
  {
    title: { type: String, required: true },
    description: { type: String, required: true },
    academicYear: String,
    subjectId: { type: String, index: true },
    subject: { type: String, required: true },
    classId: { type: String, index: true },
    class: { type: String, required: true },
    sectionId: String,
    section: { type: String, required: true },
    teacherId: { type: String, required: true },
    teacherName: { type: String, required: true },
    enrolledStudentIds: { type: [String], default: [] },
    materials: {
      type: [
        {
          id: String,
          title: String,
          type: { type: String, default: 'note' },
          url: String,
          description: String,
          durationMinutes: Number,
        },
      ],
      default: [],
    },
    assessments: {
      type: [
        {
          id: String,
          title: String,
          type: { type: String, default: 'assignment' },
          maxMarks: Number,
          dueDate: String,
          linkedId: String,
        },
      ],
      default: [],
    },
    status: { type: String, default: 'draft', index: true },
    chaptersCount: { type: Number, default: 0 },
    durationMinutes: { type: Number, default: 0 },
  },
  'courses',
)

export const CourseModel = model<ICourse>('Course', courseSchema)
