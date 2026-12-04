import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { sendSuccess } from '../../utils/response.js'
import { admissionService } from '../../services/admission.service.js'

const router = Router()

router.post('/admissions/:id/enroll', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const student = await admissionService.enroll(req, String(req.params.id), req.body)
    sendSuccess(res, student, 'Student enrolled')
  } catch (err) {
    next(err)
  }
})

export default router
