import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { HomeworkModel } from '../models/Homework.js'
import { ParentModel } from '../models/Parent.js'
import { StudentModel } from '../models/Student.js'
import { AppError, paginate, parseListQuery, searchFilter, sortItems } from '../utils/response.js'
import { createEntityService } from './base/entity.service.js'
import { resolveStudentIdForUser } from './studentAuth.service.js'

const base = createEntityService({
  model: HomeworkModel,
  resource: 'homework',
  searchKeys: ['title', 'subject', 'teacherName'],
})

async function countClassRoster(req: AuthRequest, klass?: unknown, section?: unknown): Promise<number | undefined> {
  if (!klass) return undefined
  const filter: Record<string, unknown> = {
    ...buildTenantFilter(req),
    status: 'active',
    class: String(klass),
  }
  if (section) filter.section = String(section)
  return StudentModel.countDocuments(filter)
}

async function resolveScopedStudents(req: AuthRequest) {
  const role = req.user?.role
  if (role === 'student') {
    const sid = req.user ? await resolveStudentIdForUser(req.user) : null
    if (!sid) return []
    const s = await StudentModel.findOne({ id: sid, ...buildTenantFilter(req) }).select('class section').lean()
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
    return StudentModel.find({ ...tenantFilter, id: { $in: ids } }).select('class section').lean()
  }
  return null
}

export const homeworkService = {
  ...base,

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const scopedStudents = await resolveScopedStudents(req)
    if (!scopedStudents) return base.list(req, query)

    const { page, limit, search, sortBy, sortOrder, status, extra } = parseListQuery(query)
    const filter: Record<string, unknown> = { ...buildTenantFilter(req), ...extra }
    if (status) filter.status = status
    let items = (await HomeworkModel.find(filter).lean()) as unknown as Record<string, unknown>[]
    items = items.filter((hw) =>
      scopedStudents.some(
        (s) =>
          String(hw.class || '') === String(s.class || '') &&
          (!hw.section || String(hw.section) === String(s.section || '')),
      ),
    )
    items = searchFilter(items, search, ['title', 'subject', 'teacherName'])
    items = sortItems(items, sortBy, sortOrder as 'asc' | 'desc')
    return paginate(items, page, limit)
  },

  async getById(req: AuthRequest, id: string) {
    const doc = (await base.getById(req, id)) as Record<string, unknown>
    const scopedStudents = await resolveScopedStudents(req)
    if (
      scopedStudents &&
      !scopedStudents.some(
        (s) =>
          String(doc.class || '') === String(s.class || '') &&
          (!doc.section || String(doc.section) === String(s.section || '')),
      )
    ) {
      throw new AppError(403, 'You do not have access to this homework')
    }
    return doc
  },

  async create(req: AuthRequest, body: Record<string, unknown>) {
    const totalStudents = await countClassRoster(req, body.class, body.section)
    return base.create(req, {
      ...body,
      ...(totalStudents !== undefined ? { totalStudents } : {}),
    })
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const existing = (await base.getById(req, id)) as Record<string, unknown>
    const totalStudents = await countClassRoster(req, body.class ?? existing.class, body.section ?? existing.section)
    return base.update(req, id, {
      ...body,
      ...(totalStudents !== undefined ? { totalStudents } : {}),
    })
  },
}
