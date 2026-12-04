import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { performanceAnalyticsService } from '../../services/performanceAnalytics.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await performanceAnalyticsService.getDashboard(req))
  } catch (err) {
    next(err)
  }
})

export default router
