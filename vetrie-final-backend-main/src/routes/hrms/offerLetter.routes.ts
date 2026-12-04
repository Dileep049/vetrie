import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { requireRoles } from '../../middleware/auth.js'
import { offerLetterTemplateService } from '../../services/offerLetterTemplate.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

router.get(
  '/',
  requireRoles('hr', 'admin', 'super_admin'),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      sendSuccess(res, await offerLetterTemplateService.getTemplate(req))
    } catch (err) {
      next(err)
    }
  },
)

router.put(
  '/',
  requireRoles('hr', 'admin', 'super_admin'),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const doc = await offerLetterTemplateService.updateTemplate(req, req.body ?? {})
      sendSuccess(res, doc, 'Offer letter template saved')
    } catch (err) {
      next(err)
    }
  },
)

export default router
