import { Router, type Request, type Response, type NextFunction } from 'express'
import { hrRequisitionService } from '../../services/hrRequisition.service.js'
import { sendSuccess } from '../../utils/response.js'
import { getPublicEnquiryLimiter } from '../../middleware/rateLimiter.js'

const router = Router()

function paramToken(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/offer-response/:token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await hrRequisitionService.getPublicOffer(paramToken(req.params.token)))
  } catch (err) {
    next(err)
  }
})

router.post(
  '/offer-response/:token',
  getPublicEnquiryLimiter(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await hrRequisitionService.submitPublicOffer(paramToken(req.params.token), req.body ?? {})
      const message = data.offerResponse === 'declined'
        ? 'Offer cancelled'
        : 'Offer accepted'
      sendSuccess(res, data, message)
    } catch (err) {
      next(err)
    }
  },
)

export default router
