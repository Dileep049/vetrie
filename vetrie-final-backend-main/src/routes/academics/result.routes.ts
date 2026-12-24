import { Router } from 'express'
import { requireRoles } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { resultService } from '../../services/result.service.js'

const router = Router()
const RESULT_MANAGER_ROLES = ['admin', 'principal', 'hod', 'teacher']

router.post('/', requireRoles(...RESULT_MANAGER_ROLES))
router.put('/:id', requireRoles(...RESULT_MANAGER_ROLES))
router.patch('/:id', requireRoles(...RESULT_MANAGER_ROLES))
router.delete('/:id', requireRoles(...RESULT_MANAGER_ROLES))

router.use(createEntityRouter(resultService))

export default router
