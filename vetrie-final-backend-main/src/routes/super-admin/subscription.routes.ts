import { requireRoles } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { subscriptionService } from '../../services/subscription.service.js'
import { Router } from 'express'

const router = Router()
router.use(requireRoles('super_admin'))
router.use(createEntityRouter(subscriptionService))

export default router
