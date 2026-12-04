import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IResult {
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
  status: 'draft' | 'published' | 'withheld'
  remarks?: string
  publishedAt?: string
  createdAt: string
  updatedAt: string
}

const resultSchema = defineSchoolScopedSchema(
  {
    examId: { type: String, required: true, index: true },
    examTitle: { type: String, required: true },
    subject: { type: String, required: true },
    class: { type: String, required: true },
    section: { type: String, required: true },
    studentId: { type: String, required: true, index: true },
    studentName: { type: String, required: true },
    rollNumber: { type: String, required: true },
    marksObtained: { type: Number, required: true },
    maxMarks: { type: Number, required: true },
    grade: { type: String, required: true },
    percentage: { type: Number, required: true },
    status: { type: String, default: 'draft', index: true },
    remarks: String,
    publishedAt: String,
  },
  'results',
  [{ status: 1 }],
)

export const ResultModel = model<IResult>('Result', resultSchema)
