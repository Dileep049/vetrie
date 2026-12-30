import { Router, type Request, type Response, type NextFunction } from 'express'
import { requireRoles, type AuthRequest } from '../../middleware/auth.js'
import { tenantSmtpService } from '../../services/tenantSmtp.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()
router.use(requireRoles('admin', 'super_admin'))

router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const settings = await tenantSmtpService.getSettings(req)
    sendSuccess(res, settings)
  } catch (err) {
    next(err)
  }
})

router.put('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const settings = await tenantSmtpService.updateSettings(req, req.body ?? {})
    sendSuccess(res, settings, 'SMTP settings saved')
  } catch (err) {
    next(err)
  }
})

router.post('/test', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const to = String(req.body?.to ?? req.user?.email ?? '')
    const result = await tenantSmtpService.sendTest(req, to)
    sendSuccess(res, result, 'Test email sent')
  } catch (err) {
    next(err)
  }
})

export default router
