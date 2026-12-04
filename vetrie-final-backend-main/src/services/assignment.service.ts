import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { AssignmentModel } from '../models/Assignment.js'
import { AssignmentSubmissionModel } from '../models/AssignmentSubmission.js'
import { StudentModel } from '../models/Student.js'
import { withTimestamps } from '../models/base.js'
import { AppError } from '../utils/response.js'
import { createEntityService } from './base/entity.service.js'
import { cacheDelPattern } from '../config/redis.js'

const GRADE_ROLES = new Set(['admin', 'super_admin', 'principal', 'hod', 'teacher'])

async function countRoster(
  tenantFilter: Record<string, unknown>,
  className: string,
  sectionName: string,
) {
  return StudentModel.countDocuments({
    ...tenantFilter,
    class: className,
    section: sectionName,
    status: { $nin: ['withdrawn', 'alumni', 'transferred'] },
  })
}

async function refreshSubmissionCount(assignmentId: string, tenantFilter: Record<string, unknown>) {
  const count = await AssignmentSubmissionModel.countDocuments({
    ...tenantFilter,
    assignmentId,
  })
  await AssignmentModel.updateOne(
    { id: assignmentId, ...tenantFilter },
    { $set: { submissionCount: count, updatedAt: new Date().toISOString() } },
  )
  return count
}

const base = createEntityService({
  model: AssignmentModel,
  resource: 'assignments',
  searchKeys: ['title', 'subject', 'teacherName'],
  beforeCreate: (data, req) => {
    data.instructions = data.instructions != null ? String(data.instructions) : data.description
    return data
  },
})

export const assignmentService = {
  ...base,

  async create(req: AuthRequest, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const className = String(body.class || '').trim()
    const sectionName = String(body.section || '').trim()
    if (className && sectionName) {
      body.totalStudents = await countRoster(tenantFilter, className, sectionName)
    }
    body.submissionCount = 0
    return base.create(req, body)
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const existing = await base.getById(req, id) as Record<string, unknown>
    const className = String(body.class ?? existing.class ?? '').trim()
    const sectionName = String(body.section ?? existing.section ?? '').trim()
    if (className && sectionName && (body.class || body.section)) {
      body.totalStudents = await countRoster(tenantFilter, className, sectionName)
    }
    return base.update(req, id, body)
  },

  async listMine(req: AuthRequest) {
    const user = req.user
    if (!user) throw new AppError(401, 'Unauthorized')
    const tenantFilter = buildTenantFilter(req)

    let student = user.studentId
      ? await StudentModel.findOne({ ...tenantFilter, id: user.studentId }).lean()
      : null
    if (!student) {
      student = await StudentModel.findOne({
        ...tenantFilter,
        $or: [{ userId: user.sub }, { email: user.email }],
      }).lean()
    }
    if (!student) throw new AppError(404, 'Student profile not found')

    const assignments = await AssignmentModel.find({
      ...tenantFilter,
      class: student.class,
      section: student.section,
      status: { $in: ['open', 'closed', 'graded'] },
    })
      .sort({ dueDate: 1 })
      .lean()

    const submissions = await AssignmentSubmissionModel.find({
      ...tenantFilter,
      studentId: student.id,
      assignmentId: { $in: assignments.map((a) => a.id) },
    }).lean()
    const byAssignment = new Map(submissions.map((s) => [s.assignmentId, s]))

    return {
      student: {
        id: student.id,
        name: `${student.firstName} ${student.lastName}`,
        class: student.class,
        section: student.section,
      },
      items: assignments.map((a) => ({
        ...a,
        mySubmission: byAssignment.get(a.id) || null,
      })),
    }
  },

  async submit(req: AuthRequest, assignmentId: string, body: Record<string, unknown>) {
    const user = req.user
    if (!user) throw new AppError(401, 'Unauthorized')
    const tenantFilter = buildTenantFilter(req)
    const assignment = await AssignmentModel.findOne({ id: assignmentId, ...tenantFilter })
    if (!assignment) throw new AppError(404, 'Assignment not found')
    if (assignment.status === 'closed') throw new AppError(400, 'Assignment is closed')

    let student = user.studentId
      ? await StudentModel.findOne({ ...tenantFilter, id: user.studentId }).lean()
      : null
    if (!student) {
      student = await StudentModel.findOne({
        ...tenantFilter,
        $or: [{ userId: user.sub }, { email: user.email }],
      }).lean()
    }
    if (!student || student.class !== assignment.class || student.section !== assignment.section) {
      throw new AppError(403, 'You are not enrolled in this class section')
    }
    const content = body.content != null ? String(body.content).trim() : ''
    const attachmentUrl = body.attachmentUrl ? String(body.attachmentUrl).trim() : ''
    if (!content && !attachmentUrl) {
      throw new AppError(400, 'Provide submission content or attachment URL')
    }

    const now = new Date().toISOString()
    const due = assignment.dueDate ? new Date(assignment.dueDate) : null
    const isLate = due ? new Date(now) > due : false
    const status = isLate ? 'late' : 'submitted'

    const existing = await AssignmentSubmissionModel.findOne({
      ...tenantFilter,
      assignmentId,
      studentId: student.id,
    })

    if (existing && (existing.status === 'graded' || existing.status === 'returned')) {
      throw new AppError(400, 'Graded submissions cannot be resubmitted')
    }

    const payload = withTimestamps(
      {
        id: existing?.id ?? `asub-${uuidv4().slice(0, 8)}`,
        tenantId: assignment.tenantId,
        schoolId: assignment.schoolId,
        assignmentId,
        studentId: student.id,
        studentName: `${student.firstName} ${student.lastName}`,
        content: content || undefined,
        attachmentUrl: attachmentUrl || undefined,
        status,
        submittedAt: now,
        marks: existing?.marks,
        feedback: existing?.feedback,
        gradedBy: existing?.gradedBy,
        gradedByName: existing?.gradedByName,
        gradedAt: existing?.gradedAt,
      },
      existing || undefined,
    )

    if (existing) {
      await AssignmentSubmissionModel.updateOne({ id: existing.id }, { $set: payload })
    } else {
      await AssignmentSubmissionModel.create(payload)
    }

    await refreshSubmissionCount(assignmentId, tenantFilter)
    await cacheDelPattern('cache:*/assignments*')
    return payload
  },

  async getMySubmission(req: AuthRequest, assignmentId: string) {
    const user = req.user
    if (!user) throw new AppError(401, 'Unauthorized')
    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({
      ...tenantFilter,
      $or: [{ userId: user.sub }, { email: user.email }],
    }).lean()
    if (!student) throw new AppError(404, 'Student profile not found')
    const submission = await AssignmentSubmissionModel.findOne({
      ...tenantFilter,
      assignmentId,
      studentId: student.id,
    }).lean()
    return submission
  },

  async listSubmissions(req: AuthRequest, assignmentId: string) {
    const role = req.user?.role
    if (!role || !GRADE_ROLES.has(role)) {
      throw new AppError(403, 'Not allowed to view submissions')
    }
    const tenantFilter = buildTenantFilter(req)
    const assignment = await AssignmentModel.findOne({ id: assignmentId, ...tenantFilter }).lean()
    if (!assignment) throw new AppError(404, 'Assignment not found')
    const submissions = await AssignmentSubmissionModel.find({
      ...tenantFilter,
      assignmentId,
    })
      .sort({ submittedAt: -1 })
      .lean()
    return { assignment, submissions }
  },

  async gradeSubmission(
    req: AuthRequest,
    submissionId: string,
    body: Record<string, unknown>,
  ) {
    const role = req.user?.role
    if (!role || !GRADE_ROLES.has(role)) {
      throw new AppError(403, 'Not allowed to grade submissions')
    }
    const tenantFilter = buildTenantFilter(req)
    const submission = await AssignmentSubmissionModel.findOne({ id: submissionId, ...tenantFilter })
    if (!submission) throw new AppError(404, 'Submission not found')

    const marks = body.marks != null && body.marks !== '' ? Number(body.marks) : undefined
    if (marks != null && !Number.isFinite(marks)) throw new AppError(400, 'Invalid marks')

    const assignment = await AssignmentModel.findOne({
      id: submission.assignmentId,
      ...tenantFilter,
    }).lean()
    if (assignment && marks != null && marks > Number(assignment.maxMarks)) {
      throw new AppError(400, `Marks cannot exceed ${assignment.maxMarks}`)
    }

    const status = String(body.status || 'graded')
    if (!['graded', 'returned'].includes(status)) {
      throw new AppError(400, 'Status must be graded or returned')
    }

    submission.marks = marks
    submission.feedback = body.feedback != null ? String(body.feedback) : submission.feedback
    submission.status = status as typeof submission.status
    submission.gradedBy = req.user?.sub
    submission.gradedByName = req.user?.email
    submission.gradedAt = new Date().toISOString()
    submission.updatedAt = new Date().toISOString()
    await submission.save()
    await cacheDelPattern('cache:*/assignments*')
    return submission.toObject()
  },
}
