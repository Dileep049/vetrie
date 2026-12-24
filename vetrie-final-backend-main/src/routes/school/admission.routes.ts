import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { sendSuccess } from '../../utils/response.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { admissionService } from '../../services/admission.service.js'

const router = Router()

router.get('/filter-options', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await admissionService.getFilterOptions(req))
  } catch (err) {
    next(err)
  }
})

router.get('/enquiry-options', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await admissionService.getEnquiryOptions(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.use(createEntityRouter(admissionService))

export default router
