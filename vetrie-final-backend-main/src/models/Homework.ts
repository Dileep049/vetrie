import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IHomework {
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
  status: string
  submissionCount: number
  totalStudents: number
  createdAt: string
  updatedAt: string
}

const homeworkSchema = defineSchoolScopedSchema(
  {
    title: { type: String, required: true },
    description: { type: String, required: true },
    subject: { type: String, required: true },
    class: { type: String, required: true },
    section: { type: String, required: true },
    teacherId: { type: String, required: true },
    teacherName: { type: String, required: true },
    assignedDate: { type: String, required: true },
    dueDate: { type: String, required: true, index: true },
    status: { type: String, default: 'assigned' },
    submissionCount: { type: Number, default: 0 },
    totalStudents: { type: Number, default: 0 },
  },
  'homework',
  [{ dueDate: 1 }],
)

export const HomeworkModel = model<IHomework>('Homework', homeworkSchema)
