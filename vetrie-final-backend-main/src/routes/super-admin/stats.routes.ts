import { Router, type Response, type NextFunction } from 'express'
import { requireRoles } from '../../middleware/auth.js'
import { sendSuccess } from '../../utils/response.js'
import { superAdminService } from '../../services/superAdmin.service.js'

const router = Router()
router.use(requireRoles('super_admin'))

router.get('/stats', async (_req, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await superAdminService.getStats())
  } catch (err) {
    next(err)
  }
})

export default router
