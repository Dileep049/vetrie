import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { ExamModel } from '../models/Exam.js'
import { AppError } from '../utils/response.js'
import { validateTeacherEligibility } from './academicMapping.service.js'
import { createEntityService } from './base/entity.service.js'

const base = createEntityService({
  model: ExamModel,
  resource: 'exams',
  searchKeys: ['title', 'subject', 'teacherName'],
})

function assertValidMaxMarks(value: unknown) {
  const max = Number(value)
  if (!Number.isFinite(max) || max <= 0) {
    throw new AppError(400, 'Maximum marks must be greater than zero')
  }
}

export const examService = {
  ...base,

  async create(req: AuthRequest, body: Record<string, unknown>) {
    assertValidMaxMarks(body.maxMarks)
    let resolvedTeacherName = body.teacherName ? String(body.teacherName) : undefined
    if (body.teacherId && body.class && body.subject) {
      const staff = await validateTeacherEligibility(
        buildTenantFilter(req),
        {
          teacherId: String(body.teacherId),
          className: String(body.class),
          sectionName: body.section ? String(body.section) : undefined,
          subject: String(body.subject),
          roleFilter: 'subject_teacher',
        },
      )
      resolvedTeacherName = `${staff.firstName} ${staff.lastName}`.trim()
    }
    return base.create(req, {
      ...body,
      ...(resolvedTeacherName ? { teacherName: resolvedTeacherName } : {}),
    })
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const existing = (await base.getById(req, id)) as Record<string, unknown>
    if (body.maxMarks !== undefined) assertValidMaxMarks(body.maxMarks)
    let resolvedTeacherName = body.teacherName ? String(body.teacherName) : undefined
    const teacherId = String(body.teacherId ?? existing.teacherId ?? '')
    const className = String(body.class ?? existing.class ?? '')
    const sectionName = body.section !== undefined ? String(body.section) : String(existing.section ?? '')
    const subject = String(body.subject ?? existing.subject ?? '')
    if ((body.teacherId || body.class || body.subject) && teacherId && className && subject) {
      const staff = await validateTeacherEligibility(
        { tenantId: existing.tenantId, schoolId: existing.schoolId },
        {
          teacherId,
          className,
          sectionName: sectionName || undefined,
          subject,
          roleFilter: 'subject_teacher',
        },
      )
      resolvedTeacherName = `${staff.firstName} ${staff.lastName}`.trim()
    }
    return base.update(req, id, {
      ...body,
      ...(resolvedTeacherName ? { teacherName: resolvedTeacherName } : {}),
    })
  },
}
