import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type TimetableAuditAction =
  | 'version_created'
  | 'version_published'
  | 'slot_created'
  | 'slot_updated'
  | 'slot_deleted'

export interface ITimetableAuditLog {
  id: string
  tenantId: string
  schoolId: string
  timetableVersionId: string
  action: TimetableAuditAction
  actorId: string
  entityType: string
  entityId: string
  previousValues?: Record<string, unknown>
  newValues?: Record<string, unknown>
  reason?: string
  createdAt: string
  updatedAt: string
}

const timetableAuditLogSchema = defineSchoolScopedSchema(
  {
    timetableVersionId: { type: String, required: true, index: true },
    action: {
      type: String,
      enum: ['version_created', 'version_published', 'slot_created', 'slot_updated', 'slot_deleted'],
      required: true,
    },
    actorId: { type: String, required: true },
    entityType: { type: String, required: true },
    entityId: { type: String, required: true, index: true },
    previousValues: { type: Schema.Types.Mixed, default: undefined },
    newValues: { type: Schema.Types.Mixed, default: undefined },
    reason: String,
  },
  'timetable_audit_logs',
  [{ schoolId: 1, timetableVersionId: 1, createdAt: -1 }],
)

export const TimetableAuditLogModel = model<ITimetableAuditLog>(
  'TimetableAuditLog',
  timetableAuditLogSchema,
)
