import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { applicationService } from '../../services/application.service.js'
import { sendSuccess } from '../../utils/response.js'
import type {
  IAdmissionWorkflowConfig,
  IApplicationFormField,
  IRequiredDocumentConfig,
} from '../../models/ApplicationFormConfig.js'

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
    const requiredDocuments = req.body?.requiredDocuments as IRequiredDocumentConfig[] | undefined
    const workflowConfig = req.body?.workflowConfig as Partial<IAdmissionWorkflowConfig> | undefined
    const config = await applicationService.updateFormConfig(req, fields, {
      requiredDocuments,
      workflowConfig,
    })
    sendSuccess(res, config, 'Application configuration updated')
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
    sendSuccess(res, await applicationService.listApplications(req))
  } catch (err) {
    next(err)
  }
})

router.get('/:id/preview', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await applicationService.getApplicationPreview(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

router.post('/:id/preview-save', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await applicationService.saveApplicationPreview(
      req,
      paramId(req.params.id),
      req.body ?? {},
    )
    sendSuccess(
      res,
      result,
      req.body?.reconfirm ? 'Application details reconfirmed' : 'Application preview draft saved',
    )
  } catch (err) {
    next(err)
  }
})

router.get('/:id/documents', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await applicationService.getDocumentsPanel(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

router.get('/:id/documents/:docKey/download', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const file = await applicationService.resolvePrivateDocumentDownload(
      { req },
      paramId(req.params.id),
      paramId(req.params.docKey),
    )
    if (file.mimeType) res.setHeader('Content-Type', file.mimeType)
    if (String(req.query.download || '') === '1') {
      res.download(file.absPath, file.fileName)
      return
    }
    res.sendFile(file.absPath)
  } catch (err) {
    next(err)
  }
})

router.patch('/:id/documents/:docKey/verify', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await applicationService.reviewDocument(
      req,
      paramId(req.params.id),
      paramId(req.params.docKey),
      req.body ?? {},
    )
    sendSuccess(res, result, 'Document verification status updated')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/documents/confirm-verification', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await applicationService.confirmDocumentsVerification(
      req,
      paramId(req.params.id),
      req.body ?? {},
    )
    sendSuccess(res, result, 'All mandatory documents verified')
  } catch (err) {
    next(err)
  }
})

router.get('/:id/test-prerequisites', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await applicationService.getTestPrerequisites(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

router.post('/:id/tests/schedule', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await applicationService.scheduleAdmissionTest(
      req,
      paramId(req.params.id),
      req.body ?? {},
      'schedule',
    )
    sendSuccess(
      res,
      result,
      result.isDraft
        ? 'Admission test draft saved'
        : result.emailSent
          ? 'Admission test scheduled and parent notified'
          : 'Admission test scheduled',
    )
  } catch (err) {
    next(err)
  }
})

router.patch('/:id/tests/reschedule', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await applicationService.scheduleAdmissionTest(
      req,
      paramId(req.params.id),
      req.body ?? {},
      'reschedule',
    )
    sendSuccess(res, result, 'Admission test rescheduled')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/tests/cancel', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await applicationService.cancelAdmissionTest(
      req,
      paramId(req.params.id),
      req.body ?? {},
    )
    sendSuccess(res, result, 'Admission test cancelled')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/tests/publish-results', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await applicationService.publishTestResults(
      req,
      paramId(req.params.id),
      req.body ?? {},
    )
    sendSuccess(res, result, 'Admission test results published')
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
    sendSuccess(res, result, 'Registration fee confirmed by Accounts Team')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/send-application-link', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await applicationService.sendApplicationLink(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, result, 'Application link emailed to parent')
  } catch (err) {
    next(err)
  }
})

export default router
