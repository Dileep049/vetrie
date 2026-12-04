import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { ResultModel } from '../models/Result.js'
import type { IResult } from '../models/Result.js'
import { AppError } from '../utils/response.js'
import { createEntityService } from './base/entity.service.js'
import { upsertStudentTimelineEvent } from './studentTimeline.service.js'

const base = createEntityService({
  model: ResultModel,
  resource: 'results',
  searchKeys: ['studentName', 'examTitle', 'rollNumber'],
})

function actorLabel(req: AuthRequest) {
  return req.user?.email || req.user?.sub || 'System'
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

  async create(req: AuthRequest, body: Record<string, unknown>) {
    const created = await base.create(req, body)
    await syncResultTimeline(req, created as unknown as IResult)
    return created
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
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
