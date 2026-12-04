import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface ICourse {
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
    subject: { type: String, required: true },
    class: { type: String, required: true },
    section: { type: String, required: true },
    teacherId: { type: String, required: true },
    teacherName: { type: String, required: true },
    status: { type: String, default: 'draft', index: true },
    chaptersCount: { type: Number, default: 0 },
    durationMinutes: { type: Number, default: 0 },
  },
  'courses',
  [{ status: 1 }],
)

export const CourseModel = model<ICourse>('Course', courseSchema)
