import { Router } from 'express'
import { requireRoles } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { inventoryService } from '../../services/inventory.service.js'

const router = Router()
router.use(requireRoles('admin', 'inventory', 'staff', 'principal', 'super_admin'))
router.use(createEntityRouter(inventoryService))

export default router
