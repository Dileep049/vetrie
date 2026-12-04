import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IExam {
  id: string
  tenantId: string
  schoolId: string
  title: string
  subject: string
  examType: string
  class: string
  section: string
  examDate: string
  startTime: string
  endTime: string
  maxMarks: number
  room?: string
  teacherId: string
  teacherName: string
  status: string
  instructions?: string
  createdAt: string
  updatedAt: string
}

const examSchema = defineSchoolScopedSchema(
  {
    title: { type: String, required: true },
    subject: { type: String, required: true },
    examType: { type: String, required: true },
    class: { type: String, required: true },
    section: { type: String, required: true },
    examDate: { type: String, required: true, index: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    maxMarks: { type: Number, required: true },
    room: String,
    teacherId: { type: String, required: true },
    teacherName: { type: String, required: true },
    status: { type: String, default: 'scheduled', index: true },
    instructions: String,
  },
  'exams',
  [{ examDate: 1 }, { status: 1 }],
)

export const ExamModel = model<IExam>('Exam', examSchema)
