import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { careersService } from '../../services/careers.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

router.get('/form-config', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await careersService.getFormConfig(req))
  } catch (err) {
    next(err)
  }
})

router.put('/form-config', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await careersService.updateFormConfig(req, req.body ?? {}), 'Careers form saved')
  } catch (err) {
    next(err)
  }
})

export default router
