import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { ClassSubjectAssignmentModel } from '../models/ClassSubjectAssignment.js'
import { GradebookMembershipModel } from '../models/GradebookMembership.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { withTimestamps } from '../models/base.js'
import { AppError } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { invalidateStudentSyncCaches } from './studentSynchronization.service.js'
import { getConfiguredSubjectsForScope, validateTeacherEligibility } from './academicMapping.service.js'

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

    const className = cls.gradeLabel || cls.name
    const subjScope = await getConfiguredSubjectsForScope(req, {
      academicYear: cls.academicYear,
      classId,
      className,
      sectionId,
      sectionName: section.name,
    })
    const matchedSubject = subjScope.subjects.find(
      (s) => s.name.trim().toLowerCase() === subject.toLowerCase(),
    )
    if (subjScope.subjects.length > 0 && !matchedSubject) {
      throw new AppError(
        400,
        `Subject "${subject}" is not configured for ${className} (${cls.academicYear})`,
      )
    }

    const teacherDoc = await validateTeacherEligibility(tenantFilter, {
      teacherId,
      subject: matchedSubject?.name || subject,
      subjectId: matchedSubject?.id,
      classId,
      className,
      sectionName: section.name,
      academicYear: cls.academicYear,
      roleFilter: 'subject_teacher',
    })

    const coTeacherIdsRaw = Array.isArray(body.coTeacherIds)
      ? [...new Set(body.coTeacherIds.map((id) => String(id || '').trim()).filter((id) => id && id !== teacherId))]
      : []
    const coTeacherNames: string[] = []
    for (const coId of coTeacherIdsRaw) {
      const coStaff = await validateTeacherEligibility(tenantFilter, {
        teacherId: coId,
        subject: matchedSubject?.name || subject,
        subjectId: matchedSubject?.id,
        classId,
        className,
        sectionName: section.name,
        academicYear: cls.academicYear,
        roleFilter: 'subject_teacher',
      })
      coTeacherNames.push(`${coStaff.firstName} ${coStaff.lastName}`.trim())
    }

    const resolvedSubjectName = matchedSubject?.name || subject
    const existing = await ClassSubjectAssignmentModel.findOne({
      ...tenantFilter,
      classId,
      sectionId,
      subject: resolvedSubjectName,
    })

    const resolvedTeacherName = `${teacherDoc.firstName} ${teacherDoc.lastName}`.trim() || teacherName || 'Teacher'

    const payload = withTimestamps(
      {
        id: existing?.id ?? `csa-${uuidv4().slice(0, 8)}`,
        tenantId: String(tenantFilter.tenantId || req.user?.tenantId || cls.tenantId),
        schoolId: String(tenantFilter.schoolId || req.user?.schoolId || cls.schoolId),
        academicYear: cls.academicYear,
        classId,
        sectionId,
        className,
        sectionName: section.name,
        subjectId: matchedSubject?.id,
        subject: resolvedSubjectName,
        teacherId,
        teacherName: resolvedTeacherName,
        coTeacherIds: coTeacherIdsRaw,
        coTeacherNames,
      },
      existing || undefined,
    )

    if (existing) {
      await ClassSubjectAssignmentModel.updateOne({ id: existing.id }, { $set: payload })
    } else {
      await ClassSubjectAssignmentModel.create(payload)
    }
    await GradebookMembershipModel.updateMany(
      {
        schoolId: payload.schoolId,
        classId,
        sectionId,
        subjectName: subject,
        status: 'active',
      },
      {
        $set: {
          teacherId,
          teacherName: teacherName || 'Teacher',
          updatedAt: new Date().toISOString(),
        },
      },
    )
    await invalidateStudentSyncCaches()
    return payload
  },

  async remove(req: AuthRequest, id: string) {
    assertCanManage(req)
    const tenantFilter = buildTenantFilter(req)
    const existing = await ClassSubjectAssignmentModel.findOne({ id, ...tenantFilter }).lean()
    if (!existing) throw new AppError(404, 'Subject assignment not found')
    await ClassSubjectAssignmentModel.deleteOne({ id, ...tenantFilter })
    await GradebookMembershipModel.updateMany(
      {
        schoolId: existing.schoolId,
        classId: existing.classId,
        sectionId: existing.sectionId,
        subjectName: existing.subject,
        status: 'active',
      },
      { $unset: { teacherId: '', teacherName: '' }, $set: { updatedAt: new Date().toISOString() } },
    )
    await cacheDelPattern('cache:*/class-subjects*')
    await invalidateStudentSyncCaches()
    return { id }
  },
}
