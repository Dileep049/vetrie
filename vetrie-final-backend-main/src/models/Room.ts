import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IRoom {
  id: string
  tenantId: string
  schoolId: string
  number: string
  code?: string
  name?: string
  kind: string
  blockId: string
  buildingId?: string
  floorId?: string
  gradeId?: string
  sectionId?: string
  capacity?: number
  isSpecial: boolean
  customFields?: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

const roomSchema = defineSchoolScopedSchema(
  {
    number: { type: String, required: true },
    code: String,
    name: String,
    kind: { type: String, default: 'classroom' },
    blockId: { type: String, required: true, index: true },
    buildingId: String,
    floorId: String,
    gradeId: String,
    sectionId: String,
    capacity: Number,
    isSpecial: { type: Boolean, default: false },
    customFields: { type: Schema.Types.Mixed, default: {} },
  },
  'rooms',
)

export const RoomModel = model<IRoom>('Room', roomSchema)
