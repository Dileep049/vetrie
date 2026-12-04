import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface ISubstitutionDeliveryRecord {
  id: string
  tenantId: string
  schoolId: string
  substitutionRequestId: string
  date: string
  originalSlotId: string
  substituteTeacherId: string
  conducted: boolean
  topicsCovered?: string
  homeworkAssigned?: string
  notes?: string
  recordedAt: string
  createdAt: string
  updatedAt: string
}

const substitutionDeliveryRecordSchema = defineSchoolScopedSchema(
  {
    substitutionRequestId: { type: String, required: true },
    date: { type: String, required: true, index: true },
    originalSlotId: { type: String, required: true },
    substituteTeacherId: { type: String, required: true, index: true },
    conducted: { type: Boolean, default: true },
    topicsCovered: String,
    homeworkAssigned: String,
    notes: String,
    recordedAt: { type: String, required: true },
  },
  'substitution_delivery_records',
)

substitutionDeliveryRecordSchema.index(
  { substitutionRequestId: 1 },
  { unique: true },
)

export const SubstitutionDeliveryRecordModel = model<ISubstitutionDeliveryRecord>(
  'SubstitutionDeliveryRecord',
  substitutionDeliveryRecordSchema,
)
