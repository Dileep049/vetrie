import { Schema, model } from 'mongoose'
import { applyIdIndex, defaultSchemaOptions, idField, timestampFields } from './base.js'

export interface IStudentAccessAuditLog {
  id: string
  tenantId: string
  schoolId: string
  userId: string
  userName: string
  userRole: string
  studentId?: string
  module: string
  profileSection: string
  recordCategory?: string
  action:
    | 'view'
    | 'create'
    | 'edit'
    | 'delete'
    | 'approve'
    | 'download'
    | 'export'
    | 'print'
    | 'manage_permissions'
    | 'permission_denied'
  granted: boolean
  reason?: string
  metadata?: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

const schema = new Schema<IStudentAccessAuditLog>(
  {
    ...idField,
    tenantId: { type: String, index: true },
    schoolId: { type: String, index: true },
    userId: { type: String, required: true, index: true },
    userName: { type: String, required: true },
    userRole: { type: String, required: true },
    studentId: { type: String, index: true },
    module: { type: String, required: true },
    profileSection: { type: String, required: true, index: true },
    recordCategory: String,
    action: { type: String, required: true, index: true },
    granted: { type: Boolean, required: true, index: true },
    reason: String,
    metadata: { type: Schema.Types.Mixed, default: undefined },
    ...timestampFields,
  },
  { ...defaultSchemaOptions, collection: 'student_access_audit_logs' },
)

applyIdIndex(schema)
schema.index({ schoolId: 1, createdAt: -1 })
schema.index({ studentId: 1, createdAt: -1 })

export const StudentAccessAuditLogModel = model<IStudentAccessAuditLog>(
  'StudentAccessAuditLog',
  schema,
)
