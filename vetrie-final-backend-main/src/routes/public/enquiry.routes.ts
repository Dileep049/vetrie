import { Router, type Request, type Response, type NextFunction } from 'express'
import { validateBody } from '../../middleware/validate.js'
import { publicEnquirySchema } from '../../validators/publicEnquiry.js'
import { publicEnquiryService } from '../../services/publicEnquiry.service.js'
import { sendSuccess } from '../../utils/response.js'
import { getPublicEnquiryLimiter } from '../../middleware/rateLimiter.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get(
  '/enquiries/config/:embedPublicKey',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const config = await publicEnquiryService.getConfig(paramId(req.params.embedPublicKey))
      sendSuccess(res, config)
    } catch (err) {
      next(err)
    }
  },
)

router.post(
  '/enquiries',
  getPublicEnquiryLimiter(),
  validateBody(publicEnquirySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const origin = typeof req.headers.origin === 'string' ? req.headers.origin : null
      const result = await publicEnquiryService.createEnquiry(req.body, origin)
      sendSuccess(res, result, 'Enquiry submitted successfully', 201)
    } catch (err) {
      next(err)
    }
  },
)

export default router
