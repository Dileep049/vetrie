import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { CourseModel } from '../models/Course.js'
import { ParentModel } from '../models/Parent.js'
import { StudentModel } from '../models/Student.js'
import { AppError, paginate, parseListQuery, searchFilter, sortItems } from '../utils/response.js'
import { createEntityService } from './base/entity.service.js'
import { resolveStudentIdForUser } from './studentAuth.service.js'
import {
  getEnrolledStudentsForCourseScope,
  validateCourseAssignmentPayload,
} from './academicMapping.service.js'

const base = createEntityService({
  model: CourseModel,
  resource: 'courses',
  searchKeys: ['title', 'subject', 'teacherName'],
})

async function resolveScopedStudents(req: AuthRequest) {
  const role = req.user?.role
  if (role === 'student') {
    const sid = req.user ? await resolveStudentIdForUser(req.user) : null
    if (!sid) return []
    const s = await StudentModel.findOne({ id: sid, ...buildTenantFilter(req) })
      .select('id class section')
      .lean()
    return s ? [s] : []
  }
  if (role === 'parent') {
    const tenantFilter = buildTenantFilter(req)
    const parent = await ParentModel.findOne({
      ...tenantFilter,
      ...(req.user?.email ? { email: req.user.email.toLowerCase() } : {}),
    })
      .select('childrenIds')
      .lean()
    const ids = parent?.childrenIds ?? []
    if (!ids.length) return []
    return StudentModel.find({ ...tenantFilter, id: { $in: ids } })
      .select('id class section')
      .lean()
  }
  return null
}

function isCourseVisibleToStudents(
  course: Record<string, unknown>,
  students: Array<{ id: string; class?: string; section?: string }>,
): boolean {
  if (String(course.status || '') !== 'published') return false
  const enrolledIds = Array.isArray(course.enrolledStudentIds) ? (course.enrolledStudentIds as string[]) : []
  for (const s of students) {
    if (enrolledIds.includes(s.id)) return true
    if (
      String(course.class || '') === String(s.class || '') &&
      (!course.section || String(course.section) === String(s.section || ''))
    ) {
      return true
    }
  }
  return false
}

export const courseService = {
  ...base,

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const scopedStudents = await resolveScopedStudents(req)
    if (!scopedStudents) return base.list(req, query)

    const { page, limit, search, sortBy, sortOrder, extra } = parseListQuery(query)
    const filter: Record<string, unknown> = { ...buildTenantFilter(req), ...extra, status: 'published' }
    let items = (await CourseModel.find(filter).lean()) as unknown as Record<string, unknown>[]
    items = items.filter((c) => isCourseVisibleToStudents(c, scopedStudents))
    items = searchFilter(items, search, ['title', 'subject', 'teacherName'])
    items = sortItems(items, sortBy, sortOrder as 'asc' | 'desc')
    return paginate(items, page, limit)
  },

  async getById(req: AuthRequest, id: string) {
    const doc = (await base.getById(req, id)) as Record<string, unknown>
    const scopedStudents = await resolveScopedStudents(req)
    if (scopedStudents && !isCourseVisibleToStudents(doc, scopedStudents)) {
      throw new AppError(403, 'You do not have access to this course')
    }
    return doc
  },

  async create(req: AuthRequest, body: Record<string, unknown>) {
    const validated = await validateCourseAssignmentPayload(req, body)
    return base.create(req, {
      ...body,
      academicYear: validated.academicYear,
      classId: validated.classId,
      sectionId: validated.sectionId,
      subjectId: validated.subjectId,
      subject: validated.subject,
      teacherId: validated.teacherId,
      teacherName: validated.teacherName,
      enrolledStudentIds: validated.enrolledStudentIds,
    })
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const existing = await CourseModel.findOne({ id, ...tenantFilter }).lean()
    if (!existing) throw new AppError(404, 'Course not found')

    const merged = {
      ...existing,
      ...body,
    }
    const validated = await validateCourseAssignmentPayload(req, merged)
    return base.update(req, id, {
      ...body,
      academicYear: validated.academicYear,
      classId: validated.classId,
      sectionId: validated.sectionId,
      subjectId: validated.subjectId,
      subject: validated.subject,
      teacherId: validated.teacherId,
      teacherName: validated.teacherName,
      enrolledStudentIds: validated.enrolledStudentIds,
    })
  },

  async getEnrolledStudents(req: AuthRequest, id: string) {
    const tenantFilter = buildTenantFilter(req)
    const course = await CourseModel.findOne({ id, ...tenantFilter }).lean()
    if (!course) throw new AppError(404, 'Course not found')
    return getEnrolledStudentsForCourseScope(req, {
      academicYear: course.academicYear,
      classId: course.classId,
      className: course.class,
      sectionId: course.sectionId,
      sectionName: course.section,
      subject: course.subject,
    })
  },
}
