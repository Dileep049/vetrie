import { createEntityRouter } from '../../utils/entityRouter.js'
import { auditLogService } from '../../services/auditLog.service.js'

export default createEntityRouter(auditLogService)
