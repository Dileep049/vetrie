import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type TimetableVersionStatus =
  | 'draft'
  | 'review'
  | 'approved'
  | 'published'
  | 'active'
  | 'superseded'
  | 'archived'

export interface ITimetableVersion {
  id: string
  tenantId: string
  schoolId: string
  academicYearId: string
  divisionId?: string
  name: string
  versionNumber: number
  status: TimetableVersionStatus
  effectiveFrom?: string
  effectiveTo?: string
  sourceVersionId?: string
  publishedBy?: string
  publishedAt?: string
  createdAt: string
  updatedAt: string
}

const timetableVersionSchema = defineSchoolScopedSchema(
  {
    academicYearId: { type: String, required: true, index: true },
    divisionId: { type: String, default: '' },
    name: { type: String, required: true },
    versionNumber: { type: Number, required: true, default: 1 },
    status: {
      type: String,
      enum: ['draft', 'review', 'approved', 'published', 'active', 'superseded', 'archived'],
      default: 'draft',
      index: true,
    },
    effectiveFrom: String,
    effectiveTo: String,
    sourceVersionId: String,
    publishedBy: String,
    publishedAt: String,
  },
  'timetable_versions',
  [{ schoolId: 1, academicYearId: 1, status: 1 }],
)

export const TimetableVersionModel = model<ITimetableVersion>(
  'TimetableVersion',
  timetableVersionSchema,
)
