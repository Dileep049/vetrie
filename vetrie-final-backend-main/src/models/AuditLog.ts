import { Schema, model } from 'mongoose'
import { applyIdIndex, defaultSchemaOptions, idField, timestampFields } from './base.js'

export interface IAuditLog {
  id: string
  tenantId: string
  schoolId?: string
  userId: string
  userName: string
  action: string
  module: string
  details: string
  ipAddress?: string
  createdAt: string
  updatedAt: string
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    ...idField,
    tenantId: { type: String, index: true },
    schoolId: { type: String, index: true },
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    action: { type: String, required: true },
    module: { type: String, required: true },
    details: { type: String, required: true },
    ipAddress: String,
    ...timestampFields,
  },
  { ...defaultSchemaOptions, collection: 'audit_logs' },
)

applyIdIndex(auditLogSchema)
auditLogSchema.index({ createdAt: -1 })
auditLogSchema.index({ tenantId: 1, schoolId: 1 })

export const AuditLogModel = model<IAuditLog>('AuditLog', auditLogSchema)
