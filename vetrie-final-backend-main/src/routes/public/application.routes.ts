import { Router, type Request, type Response, type NextFunction } from 'express'
import { applicationService } from '../../services/application.service.js'
import { sendSuccess } from '../../utils/response.js'
import { getPublicEnquiryLimiter } from '../../middleware/rateLimiter.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/application/:token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await applicationService.getPublicApplication(paramId(req.params.token))
    sendSuccess(res, data)
  } catch (err) {
    next(err)
  }
})

router.post(
  '/application/:token',
  getPublicEnquiryLimiter(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await applicationService.submitPublicApplication(paramId(req.params.token), req.body ?? {})
      sendSuccess(res, result, 'Application submitted successfully', 201)
    } catch (err) {
      next(err)
    }
  },
)

export default router
