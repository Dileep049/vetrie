import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { notificationService } from '../../services/notification.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await notificationService.listMine(req))
  } catch (err) {
    next(err)
  }
})

router.post('/read-all', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await notificationService.markAllRead(req), 'All notifications marked read')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/read', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await notificationService.markRead(req, paramId(req.params.id)), 'Notification marked read')
  } catch (err) {
    next(err)
  }
})

export default router
