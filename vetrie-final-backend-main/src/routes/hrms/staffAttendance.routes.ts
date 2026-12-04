import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { staffAttendanceService } from '../../services/staffAttendance.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

router.get('/session', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await staffAttendanceService.getSession(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.post('/mark', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const saved = await staffAttendanceService.markSession(req, req.body ?? {})
    sendSuccess(res, saved, 'Staff attendance saved')
  } catch (err) {
    next(err)
  }
})

router.get('/summary', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await staffAttendanceService.summary(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

export default router
