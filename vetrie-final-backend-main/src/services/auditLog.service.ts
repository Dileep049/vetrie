import { AuditLogModel } from '../models/AuditLog.js'
import { createEntityService } from './base/entity.service.js'

export const auditLogService = createEntityService({
  model: AuditLogModel,
  resource: 'audit_logs',
  searchKeys: ["userName","action","module"],
  })
