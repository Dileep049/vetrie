import { Router } from 'express'
import { requireRoles } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { homeworkService } from '../../services/homework.service.js'

const router = Router()
const HOMEWORK_MANAGER_ROLES = ['admin', 'principal', 'hod', 'teacher']

router.post('/', requireRoles(...HOMEWORK_MANAGER_ROLES))
router.put('/:id', requireRoles(...HOMEWORK_MANAGER_ROLES))
router.patch('/:id', requireRoles(...HOMEWORK_MANAGER_ROLES))
router.delete('/:id', requireRoles(...HOMEWORK_MANAGER_ROLES))

router.use(createEntityRouter(homeworkService))

export default router
