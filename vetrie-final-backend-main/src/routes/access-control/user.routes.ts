import { Router, type Response, type NextFunction } from 'express'
import { requireRoles, type AuthRequest } from '../../middleware/auth.js'
import { sendSuccess } from '../../utils/response.js'
import { userService } from '../../services/user.service.js'

const router = Router()
router.use(requireRoles('admin', 'super_admin'))

router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await userService.list(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await userService.create(req, req.body)
    sendSuccess(res, doc, 'User created', 201)
  } catch (err) {
    next(err)
  }
})

router.put('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await userService.update(req, String(req.params.id), req.body)
    sendSuccess(res, doc, 'User updated')
  } catch (err) {
    next(err)
  }
})

router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await userService.remove(req, String(req.params.id))
    sendSuccess(res, null, 'User deleted')
  } catch (err) {
    next(err)
  }
})

export default router
