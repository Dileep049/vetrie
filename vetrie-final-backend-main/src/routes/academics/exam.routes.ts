import { Router } from 'express'
import { requireRoles } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { examService } from '../../services/exam.service.js'

const router = Router()
const guardWrite = requireRoles('admin', 'super_admin', 'principal', 'hod', 'teacher')

router.post('/', guardWrite)
router.put('/:id', guardWrite)
router.delete('/:id', guardWrite)

router.use(createEntityRouter(examService))

export default router
