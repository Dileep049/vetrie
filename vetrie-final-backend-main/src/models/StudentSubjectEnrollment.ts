import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type SubjectEnrollmentCategory = 'core' | 'elective'
export type SubjectEnrollmentStatus = 'active' | 'ended' | 'transferred'

export interface IStudentSubjectEnrollment {
  id: string
  tenantId: string
  schoolId: string
  studentId: string
  academicYearId?: string
  academicYear: string
  program?: string
  classId?: string
  className: string
  sectionId?: string
  sectionName: string
  subjectId?: string
  subjectName: string
  subjectCode?: string
  category: SubjectEnrollmentCategory
  status: SubjectEnrollmentStatus
  enrolledAt: string
  endedAt?: string
  endReason?: string
  enrolledBy?: string
  endedBy?: string
  createdAt: string
  updatedAt: string
}

const schema = defineSchoolScopedSchema(
  {
    studentId: { type: String, required: true, index: true },
    academicYearId: String,
    academicYear: { type: String, required: true, index: true },
    program: String,
    classId: { type: String, index: true },
    className: { type: String, required: true, index: true },
    sectionId: String,
    sectionName: { type: String, required: true },
    subjectId: { type: String, index: true },
    subjectName: { type: String, required: true, index: true },
    subjectCode: String,
    category: { type: String, enum: ['core', 'elective'], default: 'core' },
    status: {
      type: String,
      enum: ['active', 'ended', 'transferred'],
      default: 'active',
      index: true,
    },
    enrolledAt: { type: String, required: true },
    endedAt: String,
    endReason: String,
    enrolledBy: String,
    endedBy: String,
  },
  'student_subject_enrollments',
  [
    { schoolId: 1, studentId: 1, status: 1 },
    { schoolId: 1, academicYear: 1, className: 1, sectionName: 1, subjectName: 1, status: 1 },
  ],
)

schema.index(
  { schoolId: 1, studentId: 1, academicYear: 1, className: 1, sectionName: 1, subjectName: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } },
)

export const StudentSubjectEnrollmentModel = model<IStudentSubjectEnrollment>(
  'StudentSubjectEnrollment',
  schema,
)
