import { Router, type Response, type NextFunction } from 'express'
import { sendSuccess } from '../../utils/response.js'
import { superAdminService } from '../../services/superAdmin.service.js'

const router = Router()

router.get('/stats', async (_req, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await superAdminService.getStats())
  } catch (err) {
    next(err)
  }
})

export default router
