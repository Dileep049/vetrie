import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IClassSubjectAssignment {
  id: string
  tenantId: string
  schoolId: string
  classId: string
  sectionId: string
  className: string
  sectionName: string
  subject: string
  teacherId: string
  teacherName: string
  createdAt: string
  updatedAt: string
}

const schema = defineSchoolScopedSchema(
  {
    classId: { type: String, required: true, index: true },
    sectionId: { type: String, required: true, index: true },
    className: { type: String, required: true },
    sectionName: { type: String, required: true },
    subject: { type: String, required: true },
    teacherId: { type: String, required: true, index: true },
    teacherName: { type: String, required: true },
  },
  'class_subject_assignments',
  [{ schoolId: 1, classId: 1, sectionId: 1, subject: 1 }],
)

schema.index(
  { schoolId: 1, classId: 1, sectionId: 1, subject: 1 },
  { unique: true },
)

export const ClassSubjectAssignmentModel = model<IClassSubjectAssignment>(
  'ClassSubjectAssignment',
  schema,
)
