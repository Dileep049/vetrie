import { Router, type NextFunction, type Response } from 'express'
import { requireRoles, type AuthRequest } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { courseService } from '../../services/course.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()
const COURSE_MANAGER_ROLES = ['admin', 'principal', 'hod', 'teacher']

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/:id/students', requireRoles(...COURSE_MANAGER_ROLES), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await courseService.getEnrolledStudents(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

router.post('/', requireRoles(...COURSE_MANAGER_ROLES))
router.put('/:id', requireRoles(...COURSE_MANAGER_ROLES))
router.patch('/:id', requireRoles(...COURSE_MANAGER_ROLES))
router.delete('/:id', requireRoles(...COURSE_MANAGER_ROLES))

router.use(createEntityRouter(courseService))

export default router
