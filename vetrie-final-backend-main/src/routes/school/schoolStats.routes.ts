import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { sendSuccess } from '../../utils/response.js'
import { schoolStatsService } from '../../services/schoolStats.service.js'

const router = Router()

router.get('/stats', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await schoolStatsService.getStats(req))
  } catch (err) {
    next(err)
  }
})

export default router
