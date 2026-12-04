import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface ILeadershipMember {
  id: string
  staffId: string
  designation: string
}

export interface IDivision {
  id: string
  tenantId: string
  schoolId: string
  /** Id of the catalog division kind this division was created from. */
  kindId: string
  kind: string
  name: string
  code: string
  syllabuses: string[]
  seniorSpan?: 'to-10' | 'to-12'
  leadership: ILeadershipMember[]
  order: number
  customFields?: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

const divisionSchema = defineSchoolScopedSchema(
  {
    kindId: { type: String, default: '' },
    kind: { type: String, required: true },
    name: { type: String, required: true },
    code: { type: String, default: '' },
    syllabuses: { type: [String], default: [] },
    seniorSpan: { type: String, enum: ['to-10', 'to-12'] },
    leadership: { type: [{ id: String, staffId: String, designation: String }], default: [] },
    order: { type: Number, default: 0 },
    customFields: { type: Schema.Types.Mixed, default: {} },
  },
  'divisions',
)

export const DivisionModel = model<IDivision>('Division', divisionSchema)
