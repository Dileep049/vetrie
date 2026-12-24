import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IStudentEnrollmentHistory {
  id: string
  tenantId: string
  schoolId: string
  studentId: string
  academicYearId?: string
  academicYear: string
  program?: string
  semester?: string
  classId?: string
  className: string
  sectionId?: string
  sectionName: string
  batch?: string
  classTeacherId?: string
  classTeacherName?: string
  classTeacherEmployeeId?: string
  coreSubjects: string[]
  electiveSubjects: string[]
  subjects: string[]
  status: 'active' | 'transferred' | 'promoted' | 'completed'
  effectiveFrom: string
  effectiveTo?: string
  changeType: 'initial' | 'update' | 'transfer' | 'promotion'
  changedBy?: string
  createdAt: string
  updatedAt: string
}

const schema = defineSchoolScopedSchema(
  {
    studentId: { type: String, required: true, index: true },
    academicYearId: String,
    academicYear: { type: String, required: true, index: true },
    program: String,
    semester: String,
    classId: String,
    className: { type: String, required: true },
    sectionId: String,
    sectionName: { type: String, required: true },
    batch: String,
    classTeacherId: String,
    classTeacherName: String,
    classTeacherEmployeeId: String,
    coreSubjects: { type: [String], default: [] },
    electiveSubjects: { type: [String], default: [] },
    subjects: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['active', 'transferred', 'promoted', 'completed'],
      default: 'active',
      index: true,
    },
    effectiveFrom: { type: String, required: true },
    effectiveTo: String,
    changeType: {
      type: String,
      enum: ['initial', 'update', 'transfer', 'promotion'],
      default: 'initial',
    },
    changedBy: String,
  },
  'student_enrollment_histories',
  [{ schoolId: 1, studentId: 1, status: 1 }],
)

export const StudentEnrollmentHistoryModel = model<IStudentEnrollmentHistory>(
  'StudentEnrollmentHistory',
  schema,
)
