import { Router } from 'express'
import { requireRoles } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { auditLogService } from '../../services/auditLog.service.js'

const router = Router()
router.use(requireRoles('admin', 'super_admin'))
router.use(createEntityRouter(auditLogService))

export default router
