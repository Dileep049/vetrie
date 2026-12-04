import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type AssignmentSubmissionStatus = 'submitted' | 'late' | 'graded' | 'returned'

export interface IAssignmentSubmission {
  id: string
  tenantId: string
  schoolId: string
  assignmentId: string
  studentId: string
  studentName: string
  content?: string
  attachmentUrl?: string
  status: AssignmentSubmissionStatus
  marks?: number
  feedback?: string
  gradedBy?: string
  gradedByName?: string
  submittedAt: string
  gradedAt?: string
  createdAt: string
  updatedAt: string
}

const schema = defineSchoolScopedSchema(
  {
    assignmentId: { type: String, required: true, index: true },
    studentId: { type: String, required: true, index: true },
    studentName: { type: String, required: true },
    content: String,
    attachmentUrl: String,
    status: {
      type: String,
      enum: ['submitted', 'late', 'graded', 'returned'],
      default: 'submitted',
      index: true,
    },
    marks: Number,
    feedback: String,
    gradedBy: String,
    gradedByName: String,
    submittedAt: { type: String, required: true },
    gradedAt: String,
  },
  'assignment_submissions',
  [{ assignmentId: 1, studentId: 1 }],
)

schema.index({ assignmentId: 1, studentId: 1 }, { unique: true })

export const AssignmentSubmissionModel = model<IAssignmentSubmission>(
  'AssignmentSubmission',
  schema,
)
