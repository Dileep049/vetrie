import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type GradebookMembershipStatus = 'active' | 'archived'

export interface IGradebookMembership {
  id: string
  tenantId: string
  schoolId: string
  studentId: string
  studentName: string
  admissionNumber?: string
  rollNumber?: string
  academicYear: string
  classId?: string
  className: string
  sectionId?: string
  sectionName: string
  subjectId?: string
  subjectName: string
  subjectCode?: string
  teacherId?: string
  teacherName?: string
  category: 'core' | 'elective'
  status: GradebookMembershipStatus
  enrollmentId?: string
  joinedAt: string
  archivedAt?: string
  createdAt: string
  updatedAt: string
}

const schema = defineSchoolScopedSchema(
  {
    studentId: { type: String, required: true, index: true },
    studentName: { type: String, required: true },
    admissionNumber: String,
    rollNumber: String,
    academicYear: { type: String, required: true, index: true },
    classId: String,
    className: { type: String, required: true, index: true },
    sectionId: String,
    sectionName: { type: String, required: true },
    subjectId: { type: String, index: true },
    subjectName: { type: String, required: true, index: true },
    subjectCode: String,
    teacherId: { type: String, index: true },
    teacherName: String,
    category: { type: String, enum: ['core', 'elective'], default: 'core' },
    status: { type: String, enum: ['active', 'archived'], default: 'active', index: true },
    enrollmentId: String,
    joinedAt: { type: String, required: true },
    archivedAt: String,
  },
  'gradebook_memberships',
  [{ schoolId: 1, className: 1, sectionName: 1, subjectName: 1, status: 1 }],
)

schema.index(
  { schoolId: 1, studentId: 1, academicYear: 1, className: 1, sectionName: 1, subjectName: 1 },
  { unique: true },
)

export const GradebookMembershipModel = model<IGradebookMembership>(
  'GradebookMembership',
  schema,
)
