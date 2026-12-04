import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { applicationService } from '../../services/application.service.js'
import { sendSuccess } from '../../utils/response.js'
import type { IApplicationFormField } from '../../models/ApplicationFormConfig.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/form-config', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const config = await applicationService.getFormConfig(req)
    sendSuccess(res, config)
  } catch (err) {
    next(err)
  }
})

router.put('/form-config', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const fields = (req.body?.fields ?? []) as IApplicationFormField[]
    const config = await applicationService.updateFormConfig(req, fields)
    sendSuccess(res, config, 'Application form fields updated')
  } catch (err) {
    next(err)
  }
})

router.get('/merit-config', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const config = await applicationService.getMeritConfig(req)
    sendSuccess(res, config)
  } catch (err) {
    next(err)
  }
})

router.put('/merit-config', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const config = await applicationService.updateMeritConfig(req, req.body ?? {})
    sendSuccess(res, config, 'Merit criteria updated')
  } catch (err) {
    next(err)
  }
})

router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const items = await applicationService.listApplications(req)
    sendSuccess(res, { data: items, meta: { page: 1, limit: items.length, total: items.length, totalPages: 1 } })
  } catch (err) {
    next(err)
  }
})

router.post('/:id/stage-action', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await applicationService.applyStageAction(req, paramId(req.params.id), req.body ?? {})
    const message = result.emailSent
      ? 'Stage updated and notification emailed'
      : result.emailError
        ? `Stage updated, but email failed: ${result.emailError}`
        : 'Stage updated'
    sendSuccess(res, result, message)
  } catch (err) {
    next(err)
  }
})

router.post('/:id/record-registration-fee', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const admission = await applicationService.recordRegistrationFee(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, admission, 'Registration fee recorded')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/confirm-registration-fee', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await applicationService.confirmRegistrationFee(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, result, result.emailSent ? 'Fee confirmed and application link emailed' : 'Fee confirmed')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/send-application-link', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await applicationService.resendApplicationLink(req, paramId(req.params.id))
    sendSuccess(res, result, 'Application link emailed to parent')
  } catch (err) {
    next(err)
  }
})

export default router
