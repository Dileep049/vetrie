import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IFloor {
  id: string
  name: string
  level: number
}

export interface IBuilding {
  id: string
  name: string
  floors: IFloor[]
}

export interface ICampusBlock {
  id: string
  tenantId: string
  schoolId: string
  name: string
  /** Empty means shared across divisions. */
  divisionId: string
  buildings: IBuilding[]
  customFields?: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

const campusBlockSchema = defineSchoolScopedSchema(
  {
    name: { type: String, required: true },
    divisionId: { type: String, default: '' },
    buildings: {
      type: [
        {
          id: String,
          name: String,
          floors: { type: [{ id: String, name: String, level: Number }], default: [] },
        },
      ],
      default: [],
    },
    customFields: { type: Schema.Types.Mixed, default: {} },
  },
  'campus_blocks',
)

export const CampusBlockModel = model<ICampusBlock>('CampusBlock', campusBlockSchema)
