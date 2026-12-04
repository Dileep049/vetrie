import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IAssignment {
  id: string
  tenantId: string
  schoolId: string
  title: string
  description: string
  subject: string
  assignmentType: string
  class: string
  section: string
  teacherId: string
  teacherName: string
  assignedDate: string
  dueDate: string
  maxMarks: number
  status: string
  submissionCount: number
  totalStudents: number
  classId?: string
  sectionId?: string
  instructions?: string
  attachmentUrl?: string
  createdAt: string
  updatedAt: string
}

const assignmentSchema = defineSchoolScopedSchema(
  {
    title: { type: String, required: true },
    description: { type: String, required: true },
    subject: { type: String, required: true },
    assignmentType: { type: String, required: true },
    class: { type: String, required: true },
    section: { type: String, required: true },
    teacherId: { type: String, required: true },
    teacherName: { type: String, required: true },
    assignedDate: { type: String, required: true },
    dueDate: { type: String, required: true, index: true },
    maxMarks: { type: Number, required: true },
    status: { type: String, default: 'open' },
    submissionCount: { type: Number, default: 0 },
    totalStudents: { type: Number, default: 0 },
    classId: String,
    sectionId: String,
    instructions: String,
    attachmentUrl: String,
  },
  'assignments',
  [{ dueDate: 1 }],
)

export const AssignmentModel = model<IAssignment>('Assignment', assignmentSchema)
