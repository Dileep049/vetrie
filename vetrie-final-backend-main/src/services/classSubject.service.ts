import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { ClassSubjectAssignmentModel } from '../models/ClassSubjectAssignment.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { withTimestamps } from '../models/base.js'
import { AppError } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'

const MANAGE_ROLES = new Set(['admin', 'super_admin', 'principal', 'hod', 'teacher'])

function assertCanManage(req: AuthRequest) {
  const role = req.user?.role
  if (!role || !MANAGE_ROLES.has(role)) {
    throw new AppError(403, 'Not allowed to manage subject allocations')
  }
}

export const classSubjectService = {
  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const tenantFilter = buildTenantFilter(req)
    const filter: Record<string, unknown> = { ...tenantFilter }
    if (query.classId) filter.classId = String(query.classId)
    if (query.sectionId) filter.sectionId = String(query.sectionId)
    if (query.class) filter.className = String(query.class)
    if (query.section) filter.sectionName = String(query.section)
    return ClassSubjectAssignmentModel.find(filter).sort({ subject: 1 }).lean()
  },

  async upsert(req: AuthRequest, body: Record<string, unknown>) {
    assertCanManage(req)
    const tenantFilter = buildTenantFilter(req)
    const classId = String(body.classId || '').trim()
    const sectionId = String(body.sectionId || '').trim()
    const subject = String(body.subject || '').trim()
    const teacherId = String(body.teacherId || '').trim()
    const teacherName = String(body.teacherName || '').trim()
    if (!classId || !sectionId || !subject || !teacherId) {
      throw new AppError(400, 'classId, sectionId, subject, and teacherId are required')
    }

    const cls = await SchoolClassModel.findOne({ id: classId, ...tenantFilter }).lean()
    if (!cls) throw new AppError(404, 'Class not found')
    const section = (cls.sections || []).find((s) => s.id === sectionId)
    if (!section) throw new AppError(404, 'Section not found')

    const existing = await ClassSubjectAssignmentModel.findOne({
      ...tenantFilter,
      classId,
      sectionId,
      subject,
    })

    const payload = withTimestamps(
      {
        id: existing?.id ?? `csa-${uuidv4().slice(0, 8)}`,
        tenantId: String(tenantFilter.tenantId || req.user?.tenantId || cls.tenantId),
        schoolId: String(tenantFilter.schoolId || req.user?.schoolId || cls.schoolId),
        classId,
        sectionId,
        className: cls.gradeLabel || cls.name,
        sectionName: section.name,
        subject,
        teacherId,
        teacherName: teacherName || 'Teacher',
      },
      existing || undefined,
    )

    if (existing) {
      await ClassSubjectAssignmentModel.updateOne({ id: existing.id }, { $set: payload })
    } else {
      await ClassSubjectAssignmentModel.create(payload)
    }
    await cacheDelPattern('cache:*/class-subjects*')
    return payload
  },

  async remove(req: AuthRequest, id: string) {
    assertCanManage(req)
    const tenantFilter = buildTenantFilter(req)
    const result = await ClassSubjectAssignmentModel.deleteOne({ id, ...tenantFilter })
    if (!result.deletedCount) throw new AppError(404, 'Subject assignment not found')
    await cacheDelPattern('cache:*/class-subjects*')
    return { id }
  },
}
