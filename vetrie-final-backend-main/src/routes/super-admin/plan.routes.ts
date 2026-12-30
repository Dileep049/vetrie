import { requireRoles } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { planService } from '../../services/plan.service.js'
import { Router } from 'express'

const router = Router()
router.use(requireRoles('super_admin'))
router.use(createEntityRouter(planService))

export default router
