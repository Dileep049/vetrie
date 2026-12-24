import { Router, type NextFunction, type Response } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import {
  getConfiguredSubjectsForScope,
  getEligibleStaffForAssignment,
  getEnrolledStudentsForCourseScope,
  type StaffAssignmentRoleFilter,
} from '../../services/academicMapping.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

router.get('/subjects', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const q = req.query as Record<string, unknown>
    const result = await getConfiguredSubjectsForScope(req, {
      academicYear: q.academicYear ? String(q.academicYear) : undefined,
      classId: q.classId ? String(q.classId) : undefined,
      className: q.className ? String(q.className) : (q.class ? String(q.class) : undefined),
      sectionId: q.sectionId ? String(q.sectionId) : undefined,
      sectionName: q.sectionName ? String(q.sectionName) : (q.section ? String(q.section) : undefined),
    })
    sendSuccess(res, result)
  } catch (err) {
    next(err)
  }
})

router.get('/teachers', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const q = req.query as Record<string, unknown>
    const result = await getEligibleStaffForAssignment(req, {
      subject: q.subject ? String(q.subject) : undefined,
      subjectId: q.subjectId ? String(q.subjectId) : undefined,
      classId: q.classId ? String(q.classId) : undefined,
      className: q.className ? String(q.className) : (q.class ? String(q.class) : undefined),
      sectionId: q.sectionId ? String(q.sectionId) : undefined,
      sectionName: q.sectionName ? String(q.sectionName) : (q.section ? String(q.section) : undefined),
      academicYear: q.academicYear ? String(q.academicYear) : undefined,
      campus: q.campus ? String(q.campus) : undefined,
      roleFilter: (q.roleFilter ? String(q.roleFilter) : 'subject_teacher') as StaffAssignmentRoleFilter,
    })
    sendSuccess(res, result)
  } catch (err) {
    next(err)
  }
})

router.get('/students', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const q = req.query as Record<string, unknown>
    const result = await getEnrolledStudentsForCourseScope(req, {
      academicYear: q.academicYear ? String(q.academicYear) : undefined,
      classId: q.classId ? String(q.classId) : undefined,
      className: q.className ? String(q.className) : (q.class ? String(q.class) : undefined),
      sectionId: q.sectionId ? String(q.sectionId) : undefined,
      sectionName: q.sectionName ? String(q.sectionName) : (q.section ? String(q.section) : undefined),
      subject: q.subject ? String(q.subject) : undefined,
    })
    sendSuccess(res, result)
  } catch (err) {
    next(err)
  }
})

export default router
