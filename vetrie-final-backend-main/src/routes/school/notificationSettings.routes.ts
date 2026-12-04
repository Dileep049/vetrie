import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { notificationService } from '../../services/notification.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await notificationService.getSettings(req))
  } catch (err) {
    next(err)
  }
})

router.patch('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await notificationService.updateSettings(req, req.body ?? {}), 'Notification settings saved')
  } catch (err) {
    next(err)
  }
})

export default router
