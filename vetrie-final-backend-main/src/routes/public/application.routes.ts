import { Router, type Request, type Response, type NextFunction } from 'express'
import { applicationService } from '../../services/application.service.js'
import { sendSuccess } from '../../utils/response.js'
import { getPublicApplicationLimiter } from '../../middleware/rateLimiter.js'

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

router.patch(
  '/application/:token',
  getPublicApplicationLimiter(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await applicationService.savePublicApplicationDraft(
        paramId(req.params.token),
        req.body ?? {},
      )
      sendSuccess(res, result, 'Application draft saved')
    } catch (err) {
      next(err)
    }
  },
)

router.post(
  '/application/:token/documents',
  getPublicApplicationLimiter(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await applicationService.uploadPublicApplicationDocument(
        paramId(req.params.token),
        req.body ?? {},
      )
      sendSuccess(res, result, 'Document uploaded successfully', 201)
    } catch (err) {
      next(err)
    }
  },
)

router.get('/application/:token/documents/:docKey/download', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const file = await applicationService.resolvePrivateDocumentDownload(
      { token: paramId(req.params.token) },
      '',
      paramId(req.params.docKey),
    )
    if (file.mimeType) res.setHeader('Content-Type', file.mimeType)
    res.sendFile(file.absPath)
  } catch (err) {
    next(err)
  }
})

router.post(
  '/application/:token',
  getPublicApplicationLimiter(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await applicationService.submitPublicApplication(
        paramId(req.params.token),
        req.body ?? {},
        req.ip,
      )
      sendSuccess(res, result, 'Application submitted successfully', 201)
    } catch (err) {
      next(err)
    }
  },
)

export default router
