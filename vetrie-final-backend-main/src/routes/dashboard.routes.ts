import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../middleware/auth.js'
import { sendSuccess } from '../utils/response.js'
import { dashboardService } from '../services/dashboard.service.js'

const router = Router()

router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await dashboardService.getDashboard(req))
  } catch (err) {
    next(err)
  }
})

export default router
