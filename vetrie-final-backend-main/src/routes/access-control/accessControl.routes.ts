import { Router, type Response, type NextFunction } from 'express'
import { requireRoles, type AuthRequest } from '../../middleware/auth.js'
import { sendSuccess } from '../../utils/response.js'
import { accessControlService } from '../../services/accessControl.service.js'

const router = Router()
router.use(requireRoles('admin', 'super_admin'))

router.get('/stats', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await accessControlService.getStats(req))
  } catch (err) {
    next(err)
  }
})

router.get('/permissions', async (_req, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, accessControlService.listPermissions())
  } catch (err) {
    next(err)
  }
})

export default router
