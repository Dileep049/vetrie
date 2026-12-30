import { Router } from 'express'
import { requireRoles } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { roleService } from '../../services/role.service.js'

const router = Router()
router.get('/', requireRoles('admin', 'principal', 'hr', 'super_admin'))
router.get('/:id', requireRoles('admin', 'principal', 'hr', 'super_admin'))
router.post('/', requireRoles('admin', 'super_admin'))
router.put('/:id', requireRoles('admin', 'super_admin'))
router.patch('/:id', requireRoles('admin', 'super_admin'))
router.delete('/:id', requireRoles('admin', 'super_admin'))
router.use(createEntityRouter(roleService))

export default router
