import { Router, type Request, type Response, type NextFunction } from 'express'
import { careersService } from '../../services/careers.service.js'
import { sendSuccess } from '../../utils/response.js'
import { getPublicEnquiryLimiter } from '../../middleware/rateLimiter.js'
import { validateBody } from '../../middleware/validate.js'
import { publicCareersApplySchema } from '../../validators/publicCareers.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/careers/config/:embedPublicKey', async (req: Request, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await careersService.getPublicConfig(paramId(req.params.embedPublicKey)))
  } catch (err) {
    next(err)
  }
})

router.get('/careers/apply/:applyToken', async (req: Request, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await careersService.getPublicJobByToken(paramId(req.params.applyToken)))
  } catch (err) {
    next(err)
  }
})

router.post(
  '/careers/apply',
  getPublicEnquiryLimiter(),
  validateBody(publicCareersApplySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const origin = typeof req.headers.origin === 'string' ? req.headers.origin : null
      const result = await careersService.submitPublicApplication(req.body ?? {}, origin)
      sendSuccess(res, result, 'Application submitted', 201)
    } catch (err) {
      next(err)
    }
  },
)

export default router
