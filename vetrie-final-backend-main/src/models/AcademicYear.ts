import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface ITerm {
  id: string
  name: string
  start: string
  end: string
}

export interface IHoliday {
  id: string
  date: string
  name: string
  type?: string
}

export interface IAcademicYear {
  id: string
  tenantId: string
  schoolId: string
  label: string
  start?: string
  end?: string
  status: 'draft' | 'active' | 'closed'
  isCurrent: boolean
  terms: ITerm[]
  holidays: IHoliday[]
  /** Monday-first; true means the school is closed that day. */
  weekends: boolean[]
  customFields?: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

const academicYearSchema = defineSchoolScopedSchema(
  {
    label: { type: String, required: true },
    start: String,
    end: String,
    status: { type: String, enum: ['draft', 'active', 'closed'], default: 'draft', index: true },
    isCurrent: { type: Boolean, default: false },
    terms: {
      type: [{ id: String, name: String, start: String, end: String }],
      default: [],
    },
    holidays: {
      type: [{ id: String, date: String, name: String, type: { type: String, default: 'school' } }],
      default: [],
    },
    weekends: { type: [Boolean], default: [false, false, false, false, false, true, true] },
    customFields: { type: Schema.Types.Mixed, default: {} },
  },
  'academic_years',
  [{ schoolId: 1, label: 1 }],
)

export const AcademicYearModel = model<IAcademicYear>('AcademicYear', academicYearSchema)
