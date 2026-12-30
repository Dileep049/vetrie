import { Router } from 'express'
import { requireRoles } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { payrollRunService } from '../../services/payrollRun.service.js'

const router = Router()
router.use(requireRoles('admin', 'hr', 'accounts', 'accountant', 'super_admin'))
router.use(createEntityRouter(payrollRunService))

export default router
