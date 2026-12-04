import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { sendSuccess } from '../../utils/response.js'
import { resultService } from '../../services/result.service.js'

const router = Router()

router.post('/results/:id/publish', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await resultService.publish(req, String(req.params.id))
    sendSuccess(res, result, 'Result published')
  } catch (err) {
    next(err)
  }
})

export default router
