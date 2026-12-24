import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { uploadService } from '../../services/upload.service.js'
import { studentService } from '../../services/student.service.js'
import { studentHealthService } from '../../services/studentHealth.service.js'
import { sendSuccess, AppError } from '../../utils/response.js'

const router = Router()

router.post('/student-photo', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await uploadService.saveStudentPhoto(req, req.body ?? {})
    sendSuccess(res, result, 'Photo uploaded', 201)
  } catch (err) {
    next(err)
  }
})

router.post('/student-document', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const body = req.body ?? {}
    const studentId = String(body.studentId || '').trim()
    if (!studentId) {
      throw new AppError(400, 'studentId is required')
    }
    await studentService.assertCanUploadDocument(req, studentId, String(body.documentType || 'other'))
    const result = await uploadService.saveStudentDocument(req, body)
    await studentService.applyUploadedDocument(req, studentId, result.documentType, result.url)
    sendSuccess(res, result, 'Document uploaded', 201)
  } catch (err) {
    next(err)
  }
})

router.post('/health-attachment', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const body = req.body ?? {}
    if (!studentHealthService.canManageHealth(req)) {
      throw new AppError(403, 'You do not have permission to upload health attachments')
    }
    const studentId = String(body.studentId || '').trim()
    if (studentId) {
      await studentHealthService.assertCanManageStudentHealth(req, studentId, 'create')
    }
    const result = await uploadService.saveHealthAttachment(req, body)
    sendSuccess(res, result, 'Health attachment uploaded', 201)
  } catch (err) {
    next(err)
  }
})

export default router
