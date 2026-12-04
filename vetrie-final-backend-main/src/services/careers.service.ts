import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import {
  DEFAULT_HR_APPLICATION_FIELDS,
  DEFAULT_HR_REQUIRED_DOCS,
  HrApplicationFormConfigModel,
  type IHrApplicationFormField,
} from '../models/HrApplicationFormConfig.js'
import { HrRequisitionModel, type IHrCandidate, type IHrCandidateDocCheck } from '../models/HrRequisition.js'
import { JobModel } from '../models/Job.js'
import { SchoolModel } from '../models/School.js'
import { AppError } from '../utils/response.js'
import { findSchoolByEmbedKey, isOriginAllowed } from './publicEnquiry.service.js'
import { cacheDelPattern } from '../config/redis.js'

function normalizeFields(fields: unknown): IHrApplicationFormField[] {
  if (!Array.isArray(fields) || fields.length === 0) {
    return DEFAULT_HR_APPLICATION_FIELDS.map((f) => ({ ...f }))
  }
  return fields.map((raw, index) => {
    const field = raw as Record<string, unknown>
    return {
      key: String(field.key || `field_${index + 1}`),
      label: String(field.label || field.key || `Field ${index + 1}`),
      type: (['text', 'email', 'tel', 'date', 'select', 'textarea', 'number'].includes(String(field.type))
        ? String(field.type)
        : 'text') as IHrApplicationFormField['type'],
      enabled: field.enabled !== false,
      required: Boolean(field.required),
      options: Array.isArray(field.options) ? field.options.map(String) : undefined,
      order: Number(field.order) || index + 1,
    }
  }).sort((a, b) => a.order - b.order)
}

async function ensureFormConfig(tenantId: string, schoolId: string) {
  let config = await HrApplicationFormConfigModel.findOne({ tenantId, schoolId })
  if (!config) {
    const now = new Date().toISOString()
    config = await HrApplicationFormConfigModel.create({
      id: `hrfc-${uuidv4().slice(0, 8)}`,
      tenantId,
      schoolId,
      fields: DEFAULT_HR_APPLICATION_FIELDS.map((f) => ({ ...f })),
      requiredDocs: [...DEFAULT_HR_REQUIRED_DOCS],
      createdAt: now,
      updatedAt: now,
    })
  }
  return config
}

function buildDocChecklist(requiredDocs: string[]): IHrCandidateDocCheck[] {
  return requiredDocs.map((key) => ({
    key,
    label: key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
    status: 'pending' as const,
  }))
}

export const careersService = {
  async getFormConfig(req: AuthRequest) {
    const schoolId = req.user?.schoolId
    const tenantId = req.user?.tenantId
    if (!schoolId || !tenantId) throw new AppError(400, 'School context is required')
    const config = await ensureFormConfig(tenantId, schoolId)
    return config.toObject()
  },

  async updateFormConfig(req: AuthRequest, body: Record<string, unknown>) {
    const role = req.user?.role
    if (!role || !['admin', 'hr', 'super_admin'].includes(role)) {
      throw new AppError(403, 'Only HR/admin can update the careers application form')
    }
    const schoolId = req.user?.schoolId
    const tenantId = req.user?.tenantId
    if (!schoolId || !tenantId) throw new AppError(400, 'School context is required')
    const config = await ensureFormConfig(tenantId, schoolId)
    if (body.fields !== undefined) config.fields = normalizeFields(body.fields)
    if (body.requiredDocs !== undefined) {
      config.requiredDocs = Array.isArray(body.requiredDocs)
        ? body.requiredDocs.map(String).filter(Boolean)
        : [...DEFAULT_HR_REQUIRED_DOCS]
    }
    config.updatedAt = new Date().toISOString()
    await config.save()
    return config.toObject()
  },

  async getPublicConfig(embedPublicKey: string) {
    const school = await findSchoolByEmbedKey(embedPublicKey)
    const config = await ensureFormConfig(school.tenantId, school.id)
    const jobs = await JobModel.find({
      tenantId: school.tenantId,
      schoolId: school.id,
      status: 'open',
    })
      .sort({ postedAt: -1 })
      .limit(50)
      .lean()

    // Only list jobs created by website/both post_job (JobModel rows). Walk-in posts never create Job rows.
    const requisitions = await HrRequisitionModel.find({
      tenantId: school.tenantId,
      schoolId: school.id,
      jobPostingId: { $in: jobs.map((j) => j.id) },
      postingChannel: { $in: ['website', 'both'] },
      status: { $in: ['screening', 'interview', 'job_posted', 'final_selection'] },
      applyToken: { $exists: true, $ne: '' },
    }).select('id jobPostingId designation department applyToken closingDate postingChannel').lean()

    const byJob = new Map(requisitions.map((r) => [r.jobPostingId, r]))

    return {
      schoolName: school.name,
      schoolLogo: school.logo,
      enabled: Boolean(school.embedEnabled),
      theme: school.embedTheme || {},
      fields: (config.fields || []).filter((f) => f.enabled).sort((a, b) => a.order - b.order),
      requiredDocs: config.requiredDocs || [],
      jobs: jobs
        .filter((job) => byJob.has(job.id))
        .map((job) => {
          const reqn = byJob.get(job.id)!
          return {
            id: job.id,
            title: job.title,
            department: job.department,
            description: job.description,
            positions: job.positions,
            postedAt: job.postedAt,
            closingDate: job.closingDate || reqn.closingDate,
            requisitionId: reqn.id,
            applyToken: reqn.applyToken,
          }
        }),
    }
  },

  async getPublicJobByToken(applyToken: string) {
    const token = applyToken.trim()
    if (!token) throw new AppError(400, 'Apply token is required')
    const requisition = await HrRequisitionModel.findOne({ applyToken: token }).lean()
    if (!requisition) throw new AppError(404, 'This job application link is invalid or closed')
    if (!['screening', 'interview', 'job_posted', 'final_selection'].includes(requisition.status)) {
      throw new AppError(400, 'This position is no longer accepting applications')
    }
    const school = await SchoolModel.findOne({ id: requisition.schoolId }).lean()
    const config = await ensureFormConfig(requisition.tenantId, requisition.schoolId)
    return {
      schoolName: school?.name || 'School',
      schoolLogo: school?.logo,
      theme: school?.embedTheme || {},
      requisitionId: requisition.id,
      designation: requisition.designation,
      department: requisition.department,
      jobDescription: requisition.jobDescription || requisition.justification,
      closingDate: requisition.closingDate,
      fields: (config.fields || []).filter((f) => f.enabled).sort((a, b) => a.order - b.order),
      requiredDocs: config.requiredDocs || [],
    }
  },

  async submitPublicApplication(
    body: Record<string, unknown>,
    origin?: string | null,
  ) {
    const embedPublicKey = String(body.embedPublicKey || '').trim()
    const applyToken = String(body.applyToken || '').trim()
    const jobPostingId = String(body.jobPostingId || '').trim()

    let requisition = applyToken
      ? await HrRequisitionModel.findOne({ applyToken })
      : null

    let school = null as Awaited<ReturnType<typeof findSchoolByEmbedKey>> | null
    if (embedPublicKey) {
      school = await findSchoolByEmbedKey(embedPublicKey)
      if (!isOriginAllowed(school, origin)) {
        throw new AppError(403, 'Origin is not allowed for this embed')
      }
    }

    if (!requisition && jobPostingId) {
      const filter: Record<string, unknown> = { jobPostingId }
      if (school) {
        filter.tenantId = school.tenantId
        filter.schoolId = school.id
      }
      requisition = await HrRequisitionModel.findOne({
        ...filter,
        status: { $in: ['screening', 'interview', 'job_posted', 'final_selection'] },
      })
    }

    if (!requisition) throw new AppError(404, 'Open job posting not found')
    if (school && (requisition.schoolId !== school.id || requisition.tenantId !== school.tenantId)) {
      throw new AppError(403, 'Job does not belong to this school embed')
    }

    const config = await ensureFormConfig(requisition.tenantId, requisition.schoolId)
    const enabledFields = (config.fields || []).filter((f) => f.enabled)
    const answers = (body.answers && typeof body.answers === 'object'
      ? body.answers
      : body) as Record<string, unknown>

    for (const field of enabledFields) {
      if (!field.required) continue
      const value = answers[field.key]
      if (value === undefined || value === null || String(value).trim() === '') {
        throw new AppError(400, `${field.label} is required`)
      }
    }

    const fullName = String(answers.fullName || answers.name || '').trim()
    const email = String(answers.email || '').trim().toLowerCase()
    const phone = String(answers.phone || '').trim()
    if (!fullName) throw new AppError(400, 'Full name is required')
    if (!email) throw new AppError(400, 'Email is required')

    const existing = (requisition.candidates || []).find(
      (c) => c.email && c.email.toLowerCase() === email,
    )
    if (existing) {
      throw new AppError(400, 'An application with this email already exists for this role')
    }

    const candidate: IHrCandidate = {
      id: `cand-${uuidv4().slice(0, 8)}`,
      name: fullName,
      email,
      phone: phone || undefined,
      source: 'website',
      shortlisted: false,
      coverNote: answers.coverNote ? String(answers.coverNote) : undefined,
      yearsOfExperience: answers.yearsOfExperience != null ? Number(answers.yearsOfExperience) : undefined,
      highestQualification: answers.highestQualification
        ? String(answers.highestQualification)
        : undefined,
      expectedCtc: answers.expectedCtc != null ? Number(answers.expectedCtc) : undefined,
      resumeUrl: body.resumeUrl ? String(body.resumeUrl) : undefined,
      documentChecklist: buildDocChecklist(config.requiredDocs || DEFAULT_HR_REQUIRED_DOCS),
      appliedAt: new Date().toISOString(),
      screeningNotes: answers.coverNote ? String(answers.coverNote) : 'Applied via careers portal',
    }

    requisition.candidates = [...(requisition.candidates || []), candidate]
    if (requisition.status === 'job_posted') requisition.status = 'screening'
    requisition.updatedAt = new Date().toISOString()
    await requisition.save()
    await cacheDelPattern('cache:*/hrms*')

    return {
      candidateId: candidate.id,
      requisitionId: requisition.id,
      designation: requisition.designation,
      message: 'Application submitted successfully',
    }
  },

  async listOpenJobsForSchool(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const jobs = await JobModel.find({ ...tenantFilter, status: 'open' }).sort({ postedAt: -1 }).lean()
    return jobs
  },
}
