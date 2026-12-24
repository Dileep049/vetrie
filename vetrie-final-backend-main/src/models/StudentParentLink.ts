import { model } from 'mongoose'
import { defineSchoolScopedSchema, ensureSchemaIndex } from './base.js'

export type ParentRelationshipType = 'father' | 'mother' | 'guardian' | 'other'

export interface IStudentParentLink {
  id: string
  tenantId: string
  schoolId: string
  studentId: string
  parentId: string
  relationship: ParentRelationshipType
  isPrimary: boolean
  notes?: string
  linkedBy?: string
  linkedAt: string
  createdAt: string
  updatedAt: string
}

const studentParentLinkSchema = defineSchoolScopedSchema(
  {
    studentId: { type: String, required: true, index: true },
    parentId: { type: String, required: true, index: true },
    relationship: {
      type: String,
      enum: ['father', 'mother', 'guardian', 'other'],
      default: 'guardian',
    },
    isPrimary: { type: Boolean, default: false },
    notes: String,
    linkedBy: String,
    linkedAt: { type: String, required: true },
  },
  'student_parent_links',
)

ensureSchemaIndex(studentParentLinkSchema, { schoolId: 1, studentId: 1, parentId: 1 }, { unique: true })

export const StudentParentLinkModel = model<IStudentParentLink>(
  'StudentParentLink',
  studentParentLinkSchema,
)
