import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { ParentModel } from '../models/Parent.js'
import { ResultModel } from '../models/Result.js'
import type { IResult } from '../models/Result.js'
import { AppError, paginate, parseListQuery, searchFilter, sortItems } from '../utils/response.js'
import { createEntityService } from './base/entity.service.js'
import { resolveStudentIdForUser } from './studentAuth.service.js'
import { upsertStudentTimelineEvent } from './studentTimeline.service.js'

const base = createEntityService({
  model: ResultModel,
  resource: 'results',
  searchKeys: ['studentName', 'examTitle', 'rollNumber'],
})

function actorLabel(req: AuthRequest) {
  return req.user?.email || req.user?.sub || 'System'
}

function validateMarks(body: Record<string, unknown>, existing?: Record<string, unknown>) {
  const obtained = body.marksObtained !== undefined ? Number(body.marksObtained) : Number(existing?.marksObtained)
  const max = body.maxMarks !== undefined ? Number(body.maxMarks) : Number(existing?.maxMarks)
  if (Number.isFinite(obtained) && Number.isFinite(max)) {
    if (obtained < 0) throw new AppError(400, 'Marks obtained cannot be negative')
    if (max <= 0) throw new AppError(400, 'Maximum marks must be greater than zero')
    if (obtained > max) throw new AppError(400, `Marks obtained (${obtained}) cannot exceed maximum marks (${max})`)
  }
}

async function resolveAllowedStudentIds(req: AuthRequest): Promise<string[] | null> {
  const role = req.user?.role
  if (role === 'student') {
    const sid = req.user ? await resolveStudentIdForUser(req.user) : null
    return sid ? [sid] : []
  }
  if (role === 'parent') {
    const parent = await ParentModel.findOne({
      ...buildTenantFilter(req),
      ...(req.user?.email ? { email: req.user.email.toLowerCase() } : {}),
    })
      .select('childrenIds')
      .lean()
    return parent?.childrenIds ?? []
  }
  return null
}

async function syncResultTimeline(req: AuthRequest, result: IResult) {
  if (result.status !== 'published') return

  await upsertStudentTimelineEvent({
    tenantId: result.tenantId,
    schoolId: result.schoolId,
    studentId: result.studentId,
    type: 'academic_progress',
    sourceId: result.id,
    title: `${result.subject} — ${result.marksObtained}/${result.maxMarks} (${result.grade})`,
    description: result.examTitle,
    occurredAt: result.publishedAt || result.updatedAt || result.createdAt,
    recordedBy: actorLabel(req),
    metadata: {
      resultId: result.id,
      examTitle: result.examTitle,
      subject: result.subject,
      grade: result.grade,
      marksObtained: result.marksObtained,
      maxMarks: result.maxMarks,
    },
  })
}

export const resultService = {
  ...base,

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const allowedIds = await resolveAllowedStudentIds(req)
    if (!allowedIds) return base.list(req, query)

    const { page, limit, search, sortBy, sortOrder, extra } = parseListQuery(query)
    const filter: Record<string, unknown> = {
      ...buildTenantFilter(req),
      ...extra,
      studentId: { $in: allowedIds },
      status: 'published',
    }
    let items = (await ResultModel.find(filter).lean()) as unknown as Record<string, unknown>[]
    items = searchFilter(items, search, ['studentName', 'examTitle', 'rollNumber'])
    items = sortItems(items, sortBy, sortOrder as 'asc' | 'desc')
    return paginate(items, page, limit)
  },

  async getById(req: AuthRequest, id: string) {
    const doc = (await base.getById(req, id)) as Record<string, unknown>
    const allowedIds = await resolveAllowedStudentIds(req)
    if (allowedIds) {
      if (String(doc.status || '') !== 'published' || !allowedIds.includes(String(doc.studentId || ''))) {
        throw new AppError(403, 'You do not have access to this result')
      }
    }
    return doc
  },

  async create(req: AuthRequest, body: Record<string, unknown>) {
    validateMarks(body)
    const created = await base.create(req, body)
    await syncResultTimeline(req, created as unknown as IResult)
    return created
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const existing = (await base.getById(req, id)) as Record<string, unknown>
    validateMarks(body, existing)
    const updated = await base.update(req, id, body)
    await syncResultTimeline(req, updated as unknown as IResult)
    return updated
  },

  async publish(req: AuthRequest, id: string) {
    const tenantFilter = buildTenantFilter(req)
    const result = await ResultModel.findOne({ id, ...tenantFilter })
    if (!result) throw new AppError(404, 'Result not found')
    result.status = 'published'
    result.publishedAt = new Date().toISOString()
    result.updatedAt = new Date().toISOString()
    await result.save()
    const doc = result.toObject() as IResult
    await syncResultTimeline(req, doc)
    return doc
  },
}
