import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type CapacityMode = 'fixed' | 'dynamic'

export interface IClassSection {
  id: string
  name: string
  classTeacherId?: string
  classTeacherName?: string
  classTeacherIds?: string[]
  coordinatorId?: string
  coordinatorName?: string
  capacity?: number
  capacityMode?: CapacityMode
  customFields?: Record<string, unknown>
}

export interface ISchoolClass {
  id: string
  tenantId: string
  schoolId: string
  name: string
  gradeLabel: string
  /** Legacy free-text label; kept in sync with the linked AcademicYear. */
  academicYear: string
  academicYearId?: string
  divisionId?: string
  capacityMode?: CapacityMode
  capacity?: number
  coordinatorId?: string
  order?: number
  sections: IClassSection[]
  status: 'active' | 'archived'
  customFields?: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

const schoolClassSchema = defineSchoolScopedSchema(
  {
    name: { type: String, required: true, index: true },
    gradeLabel: { type: String, required: true, index: true },
    academicYear: { type: String, required: true, index: true },
    academicYearId: { type: String, index: true },
    divisionId: { type: String, index: true },
    capacityMode: { type: String, enum: ['fixed', 'dynamic'], default: 'fixed' },
    capacity: Number,
    coordinatorId: String,
    order: { type: Number, default: 0 },
    sections: {
      type: [
        {
          id: { type: String, required: true },
          name: { type: String, required: true },
          classTeacherId: String,
          classTeacherName: String,
          classTeacherIds: { type: [String], default: [] },
          coordinatorId: String,
          coordinatorName: String,
          capacity: Number,
          capacityMode: { type: String, enum: ['fixed', 'dynamic'], default: 'fixed' },
          customFields: { type: Schema.Types.Mixed, default: {} },
        },
      ],
      default: [],
    },
    status: { type: String, enum: ['active', 'archived'], default: 'active', index: true },
    customFields: { type: Schema.Types.Mixed, default: {} },
  },
  'school_classes',
  [{ schoolId: 1, gradeLabel: 1, academicYear: 1 }],
)

export const SchoolClassModel = model<ISchoolClass>('SchoolClass', schoolClassSchema)
