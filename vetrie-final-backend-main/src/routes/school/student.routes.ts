import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { studentService } from '../../services/student.service.js'
import { studentHealthService } from '../../services/studentHealth.service.js'
import { studentStatusService } from '../../services/studentStatus.service.js'
import { studentFinanceService } from '../../services/studentFinance.service.js'
import {
  getEnrollmentConfiguration,
  getSubjectRoster,
  reconcileStudentSynchronization,
} from '../../services/studentSynchronization.service.js'
import { AppError, sendSuccess } from '../../utils/response.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/filter-options', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await studentService.getFilterOptions(req))
  } catch (err) {
    next(err)
  }
})

router.get('/roster', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await getSubjectRoster(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.post('/sync/reconcile', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    if (!req.user || !['admin', 'super_admin', 'principal'].includes(req.user.role)) {
      throw new AppError(403, 'Only administrators or principals can run synchronization reconciliation')
    }
    const scope = {
      tenantId: req.user.tenantId,
      schoolId: req.user.schoolId,
    }
    sendSuccess(res, await reconcileStudentSynchronization(scope), 'Synchronization reconciliation complete')
  } catch (err) {
    next(err)
  }
})

router.get('/registration-sources/enquiries', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await studentService.listRegistrationEnquiries(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.get('/registration-sources/admissions', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await studentService.listRegistrationAdmissions(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.post('/check-matches', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await studentService.checkRegistrationMatches(req, req.body ?? {}))
  } catch (err) {
    next(err)
  }
})

router.post('/:id/parents', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const profile = await studentService.linkParent(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, profile, 'Parent linked to student', 201)
  } catch (err) {
    next(err)
  }
})

router.patch('/:id/parents/:linkId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const profile = await studentService.updateParentLink(
      req,
      paramId(req.params.id),
      paramId(req.params.linkId),
      req.body ?? {},
    )
    sendSuccess(res, profile, 'Parent link updated')
  } catch (err) {
    next(err)
  }
})

router.delete('/:id/parents/:linkId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const profile = await studentService.unlinkParent(
      req,
      paramId(req.params.id),
      paramId(req.params.linkId),
    )
    sendSuccess(res, profile, 'Parent unlinked from student')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/link-enquiry', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const profile = await studentService.linkEnquiry(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, profile, 'Enquiry linked to student')
  } catch (err) {
    next(err)
  }
})

router.get('/me/profile', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await studentService.getMyProfile(req))
  } catch (err) {
    next(err)
  }
})

router.get('/:id/profile', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await studentService.getProfile(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

router.get('/:id/enrollment-options', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(
      res,
      await getEnrollmentConfiguration(req, paramId(req.params.id), req.query as Record<string, unknown>),
    )
  } catch (err) {
    next(err)
  }
})

router.get('/:id/enrollments/history', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await studentService.getEnrollmentHistory(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

router.get('/:id/documents/:docKey/download', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const file = await studentService.getProtectedDocumentFile(
      req,
      paramId(req.params.id),
      paramId(req.params.docKey),
    )
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
    res.sendFile(file.filePath)
  } catch (err) {
    next(err)
  }
})

router.post('/:id/discipline', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const created = await studentService.addDisciplineIncident(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, created, 'Discipline incident recorded', 201)
  } catch (err) {
    next(err)
  }
})

router.patch('/:id/discipline/:eventId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const updated = await studentService.updateDisciplineIncident(
      req,
      paramId(req.params.id),
      paramId(req.params.eventId),
      req.body ?? {},
    )
    sendSuccess(res, updated, 'Discipline incident updated')
  } catch (err) {
    next(err)
  }
})

router.delete('/:id/discipline/:eventId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await studentService.deleteDisciplineIncident(
      req,
      paramId(req.params.id),
      paramId(req.params.eventId),
    )
    sendSuccess(res, null, 'Discipline incident deleted')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/academic-enrollment', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const profile = await studentService.enrollAcademics(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, profile, 'Academic enrollment saved')
  } catch (err) {
    next(err)
  }
})

router.patch('/:id/documents', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const profile = await studentService.updateDocuments(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, profile, 'Documents updated')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/timeline', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const event = await studentService.addTimelineEvent(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, event, 'Timeline event added', 201)
  } catch (err) {
    next(err)
  }
})

router.post('/:id/communication', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await studentService.recordCommunication(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, doc, 'Communication recorded')
  } catch (err) {
    next(err)
  }
})

router.get('/:id/health', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await studentHealthService.getHealth(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

router.get('/:id/health/attachments/download', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const file = await studentHealthService.getProtectedHealthAttachment(
      req,
      paramId(req.params.id),
      String(req.query.url || ''),
    )
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
    res.sendFile(file.filePath)
  } catch (err) {
    next(err)
  }
})

router.patch('/:id/health/summary', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const health = await studentHealthService.updateSummary(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, health, 'Health summary updated')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/health/vaccinations', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const health = await studentHealthService.addVaccination(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, health, 'Vaccination added', 201)
  } catch (err) {
    next(err)
  }
})

router.put('/:id/health/vaccinations/:vaccId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const health = await studentHealthService.updateVaccination(
      req,
      paramId(req.params.id),
      paramId(req.params.vaccId),
      req.body ?? {},
    )
    sendSuccess(res, health, 'Vaccination updated')
  } catch (err) {
    next(err)
  }
})

router.delete('/:id/health/vaccinations/:vaccId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const health = await studentHealthService.deleteVaccination(
      req,
      paramId(req.params.id),
      paramId(req.params.vaccId),
    )
    sendSuccess(res, health, 'Vaccination removed')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/health/checkups', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const health = await studentHealthService.addCheckup(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, health, 'Check-up added', 201)
  } catch (err) {
    next(err)
  }
})

router.put('/:id/health/checkups/:checkupId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const health = await studentHealthService.updateCheckup(
      req,
      paramId(req.params.id),
      paramId(req.params.checkupId),
      req.body ?? {},
    )
    sendSuccess(res, health, 'Check-up updated')
  } catch (err) {
    next(err)
  }
})

router.delete('/:id/health/checkups/:checkupId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const health = await studentHealthService.deleteCheckup(
      req,
      paramId(req.params.id),
      paramId(req.params.checkupId),
    )
    sendSuccess(res, health, 'Check-up removed')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/health/medical-records', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const health = await studentHealthService.addMedicalRecord(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, health, 'Medical record added', 201)
  } catch (err) {
    next(err)
  }
})

router.put('/:id/health/medical-records/:recordId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const health = await studentHealthService.updateMedicalRecord(
      req,
      paramId(req.params.id),
      paramId(req.params.recordId),
      req.body ?? {},
    )
    sendSuccess(res, health, 'Medical record updated')
  } catch (err) {
    next(err)
  }
})

router.delete('/:id/health/medical-records/:recordId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const health = await studentHealthService.deleteMedicalRecord(
      req,
      paramId(req.params.id),
      paramId(req.params.recordId),
    )
    sendSuccess(res, health, 'Medical record removed')
  } catch (err) {
    next(err)
  }
})

router.get('/:id/status', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await studentStatusService.getStatus(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

router.post('/:id/status/actions', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await studentStatusService.applyAction(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, result, 'Student status updated')
  } catch (err) {
    next(err)
  }
})

router.get('/:id/finance', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await studentFinanceService.getFinance(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

router.patch('/:id/finance/fee-plan', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await studentFinanceService.linkFeePlan(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, result, 'Fee plan linked')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/finance/scholarships', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await studentFinanceService.upsertScholarship(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, result, 'Scholarship saved', 201)
  } catch (err) {
    next(err)
  }
})

router.put('/:id/finance/scholarships/:scholarshipId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await studentFinanceService.upsertScholarship(
      req,
      paramId(req.params.id),
      req.body ?? {},
      paramId(req.params.scholarshipId),
    )
    sendSuccess(res, result, 'Scholarship updated')
  } catch (err) {
    next(err)
  }
})

router.delete('/:id/finance/scholarships/:scholarshipId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await studentFinanceService.deleteScholarship(
      req,
      paramId(req.params.id),
      paramId(req.params.scholarshipId),
    )
    sendSuccess(res, result, 'Scholarship removed')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/finance/refunds', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await studentFinanceService.addRefund(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, result, 'Refund recorded', 201)
  } catch (err) {
    next(err)
  }
})

router.patch('/:id/finance/refunds/:refundId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await studentFinanceService.updateRefund(
      req,
      paramId(req.params.id),
      paramId(req.params.refundId),
      req.body ?? {},
    )
    sendSuccess(res, result, 'Refund updated')
  } catch (err) {
    next(err)
  }
})

router.use(createEntityRouter(studentService))

export default router
