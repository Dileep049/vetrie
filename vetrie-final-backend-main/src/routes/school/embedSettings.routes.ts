import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { publicEnquiryService } from '../../services/publicEnquiry.service.js'
import { requireSchoolScope } from '../../services/base/schoolScope.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { tenantId, schoolId } = await requireSchoolScope(req)
    const settings = await publicEnquiryService.getEmbedSettings(tenantId, schoolId)
    sendSuccess(res, settings)
  } catch (err) {
    next(err)
  }
})

router.put('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { tenantId, schoolId } = await requireSchoolScope(req)
    const settings = await publicEnquiryService.updateEmbedSettings(tenantId, schoolId, {
      embedEnabled: req.body?.embedEnabled,
      embedAllowedOrigins: req.body?.embedAllowedOrigins,
      embedTheme: req.body?.embedTheme,
    })
    sendSuccess(res, settings, 'Embed settings updated')
  } catch (err) {
    next(err)
  }
})

router.post('/regenerate-key', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { tenantId, schoolId } = await requireSchoolScope(req)
    const settings = await publicEnquiryService.regenerateEmbedKey(tenantId, schoolId)
    sendSuccess(res, settings, 'Embed key regenerated')
  } catch (err) {
    next(err)
  }
})

export default router
