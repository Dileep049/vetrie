import { Router, type NextFunction, type Response } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { studentAccessPolicyService } from '../../services/studentAccessSecurity.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

router.get('/policy', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await studentAccessPolicyService.getPolicy(req))
  } catch (err) {
    next(err)
  }
})

router.put('/policy', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const updated = await studentAccessPolicyService.updatePolicy(req, req.body ?? {})
    sendSuccess(res, updated, 'Student data access permissions saved')
  } catch (err) {
    next(err)
  }
})

router.post('/policy/reset', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const reset = await studentAccessPolicyService.resetPolicy(req)
    sendSuccess(res, reset, 'Student data access permissions reset to defaults')
  } catch (err) {
    next(err)
  }
})

router.post('/policy/preview', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const preview = await studentAccessPolicyService.previewEffectivePermissions(req, req.body ?? {})
    sendSuccess(res, preview)
  } catch (err) {
    next(err)
  }
})

router.get('/my-permissions', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const studentId = typeof req.query.studentId === 'string' ? req.query.studentId : undefined
    sendSuccess(res, await studentAccessPolicyService.getMyPermissions(req, studentId))
  } catch (err) {
    next(err)
  }
})

router.get('/audit-logs', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(
      res,
      await studentAccessPolicyService.listAuditLogs(req, req.query as Record<string, unknown>),
    )
  } catch (err) {
    next(err)
  }
})

export default router
