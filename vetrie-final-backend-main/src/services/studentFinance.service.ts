import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { AdmissionModel } from '../models/Admission.js'
import { FeePaymentModel } from '../models/FeePayment.js'
import { FeeStructureModel } from '../models/FeeStructure.js'
import {
  StudentModel,
  type IStudent,
  type IStudentRefund,
  type IStudentScholarship,
  type StudentRefundStatus,
  type StudentScholarshipStatus,
  type StudentScholarshipType,
} from '../models/Student.js'
import { AppError } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { assertAccountsTeam, isAccountsTeamMember } from '../utils/accountsAuth.js'
import {
  evaluateSectionAccess,
  recordStudentAccessAudit,
} from './studentAccessSecurity.service.js'

const FINANCE_VIEW_ROLES = new Set([
  'admin',
  'principal',
  'hr',
  'hod',
  'accounts',
  'accountant',
  'super_admin',
  'crm',
  'cre',
  'counsellor',
])

const SCHOLARSHIP_TYPES = new Set<StudentScholarshipType>(['merit', 'need_based', 'sports', 'other'])
const SCHOLARSHIP_STATUSES = new Set<StudentScholarshipStatus>(['active', 'pending', 'expired', 'revoked'])
const REFUND_STATUSES = new Set<StudentRefundStatus>(['requested', 'approved', 'processed', 'rejected'])

function actorLabel(req: AuthRequest) {
  return req.user?.email || req.user?.sub || 'System'
}

export function canViewFinance(req: AuthRequest): boolean {
  const role = req.user?.role
  if (!role) return false
  if (FINANCE_VIEW_ROLES.has(role)) return true
  if (role === 'student' || role === 'parent') return true
  return false
}

export async function canManageFinance(req: AuthRequest): Promise<boolean> {
  return isAccountsTeamMember(req)
}

async function invalidateCaches() {
  await Promise.all([
    cacheDelPattern('cache:*/school/students*'),
    cacheDelPattern('cache:*/finance/payments*'),
  ])
}

function mapFeePayment(payment: Record<string, unknown>) {
  return {
    id: String(payment.id),
    studentId: String(payment.studentId),
    studentName: String(payment.studentName),
    class: String(payment.class),
    section: String(payment.section),
    feeName: String(payment.feeName),
    totalAmount: Number(payment.totalAmount) || 0,
    paidAmount: Number(payment.paidAmount) || 0,
    dueAmount: Number(payment.dueAmount) || 0,
    status: String(payment.status || 'pending'),
    dueDate: String(payment.dueDate),
    paidAt: payment.paidAt ? String(payment.paidAt) : undefined,
    paymentMethod: payment.paymentMethod ? String(payment.paymentMethod) : undefined,
    receiptNumber: payment.receiptNumber ? String(payment.receiptNumber) : undefined,
    createdAt: String(payment.createdAt),
    updatedAt: String(payment.updatedAt),
  }
}

function mapFeeStructure(structure: Record<string, unknown>) {
  return {
    id: String(structure.id),
    name: String(structure.name),
    class: String(structure.class),
    amount: Number(structure.amount) || 0,
    academicYear: String(structure.academicYear),
    dueDate: String(structure.dueDate),
    status: String(structure.status || 'active'),
  }
}

function buildOutstandingSummary(payments: ReturnType<typeof mapFeePayment>[]) {
  const totalDue = payments.reduce((sum, p) => sum + p.dueAmount, 0)
  const totalPaid = payments.reduce((sum, p) => sum + p.paidAmount, 0)
  const totalBilled = payments.reduce((sum, p) => sum + p.totalAmount, 0)
  const overdueCount = payments.filter((p) => p.status === 'overdue' && p.dueAmount > 0).length
  const pendingCount = payments.filter((p) => p.dueAmount > 0).length
  return { totalDue, totalPaid, totalBilled, overdueCount, pendingCount }
}

function admissionScholarshipHints(admission: Record<string, unknown> | null) {
  if (!admission) return null
  const counselling = (admission.counselling || {}) as Record<string, unknown>
  const discussed = Boolean(counselling.scholarshipDiscussed)
  const recommended = Boolean(counselling.scholarshipRecommendation)
  if (!discussed && !recommended) return null
  return {
    scholarshipDiscussed: discussed,
    scholarshipRecommendation: recommended,
    admissionId: admission.id ? String(admission.id) : undefined,
  }
}

async function loadStudent(
  req: AuthRequest,
  studentId: string,
  action: 'view' | 'create' | 'edit' | 'delete' = 'view',
) {
  const tenantFilter = buildTenantFilter(req)
  const student = await StudentModel.findOne({ id: studentId, ...tenantFilter })
  if (!student) throw new AppError(404, 'Student not found')
  const check = await evaluateSectionAccess(req, {
    section: 'finance',
    action,
    student: student.toObject() as IStudent,
  })
  if (!check.allowed) {
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_finance',
      profileSection: 'finance',
      action: 'permission_denied',
      granted: false,
      reason: check.reason,
    })
    throw new AppError(403, check.reason || 'You do not have permission to view finance information')
  }
  return { student, tenantFilter }
}

async function buildFinancePayload(
  student: IStudent,
  payments: ReturnType<typeof mapFeePayment>[],
  linkedFeePlan: ReturnType<typeof mapFeeStructure> | null,
  applicableFeePlans: ReturnType<typeof mapFeeStructure>[],
  admissionHints: ReturnType<typeof admissionScholarshipHints>,
  req: AuthRequest,
) {
  const scholarships = [...(student.scholarships || [])].sort(
    (a, b) => new Date(b.startDate || b.academicYear).getTime() - new Date(a.startDate || a.academicYear).getTime(),
  )
  const refunds = [...(student.refunds || [])].sort(
    (a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime(),
  )

  return {
    studentId: student.id,
    class: student.class,
    section: student.section,
    academicYear: student.academicYear,
    feePlanId: student.feePlanId,
    linkedFeePlan,
    applicableFeePlans,
    payments,
    outstanding: buildOutstandingSummary(payments),
    scholarships,
    refunds,
    admissionScholarshipHints: admissionHints,
    canManageFinance: await canManageFinance(req),
    feesModulePath: '/fees',
  }
}

export const studentFinanceService = {
  canViewFinance,
  canManageFinance,

  async getFinance(req: AuthRequest, studentId: string) {
    const { student, tenantFilter } = await loadStudent(req, studentId, 'view')
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_finance',
      profileSection: 'finance',
      action: 'view',
      granted: true,
    })

    const [paymentsRaw, admission] = await Promise.all([
      FeePaymentModel.find({ studentId, ...tenantFilter }).sort({ dueDate: 1, createdAt: -1 }).lean(),
      student.admissionId
        ? AdmissionModel.findOne({ id: student.admissionId, ...tenantFilter }).lean()
        : AdmissionModel.findOne({ enrolledStudentId: studentId, ...tenantFilter }).lean(),
    ])

    const payments = paymentsRaw.map((p) => mapFeePayment(p as unknown as Record<string, unknown>))

    let linkedFeePlan: ReturnType<typeof mapFeeStructure> | null = null
    if (student.feePlanId) {
      const plan = await FeeStructureModel.findOne({ id: student.feePlanId, ...tenantFilter }).lean()
      if (plan) {
        linkedFeePlan = mapFeeStructure(plan as unknown as Record<string, unknown>)
      }
    }

    const planFilter: Record<string, unknown> = {
      ...tenantFilter,
      class: student.class,
      status: { $in: ['active', 'Active'] },
    }
    if (student.academicYear) {
      planFilter.academicYear = student.academicYear
    }
    const applicablePlansRaw = await FeeStructureModel.find(planFilter).sort({ name: 1 }).lean()
    const applicableFeePlans = applicablePlansRaw.map((p) =>
      mapFeeStructure(p as unknown as Record<string, unknown>),
    )

    return buildFinancePayload(
      student as IStudent,
      payments,
      linkedFeePlan,
      applicableFeePlans,
      admissionScholarshipHints(admission as Record<string, unknown> | null),
      req,
    )
  },

  async linkFeePlan(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    await assertAccountsTeam(req, 'Only authorized Accounts Team members can assign or change fee plans.')
    const { student, tenantFilter } = await loadStudent(req, studentId, 'edit')

    const feePlanId = body.feePlanId === null || body.feePlanId === ''
      ? undefined
      : String(body.feePlanId || '').trim()

    if (feePlanId) {
      const plan = await FeeStructureModel.findOne({ id: feePlanId, ...tenantFilter })
      if (!plan) throw new AppError(404, 'Fee plan not found')
    }

    student.feePlanId = feePlanId
    await student.save()
    await invalidateCaches()
    return this.getFinance(req, studentId)
  },

  async upsertScholarship(req: AuthRequest, studentId: string, body: Record<string, unknown>, scholarshipId?: string) {
    await assertAccountsTeam(req, 'Only authorized Accounts Team members can manage scholarships or concessions.')
    const { student } = await loadStudent(req, studentId, scholarshipId ? 'edit' : 'create')

    const name = String(body.name || '').trim()
    const type = String(body.type || 'other') as StudentScholarshipType
    const amount = Number(body.amount)
    const academicYear = String(body.academicYear || student.academicYear || '').trim()
    const status = String(body.status || 'active') as StudentScholarshipStatus

    if (!name) throw new AppError(400, 'Scholarship name is required')
    if (!Number.isFinite(amount) || amount < 0) throw new AppError(400, 'Valid scholarship amount is required')
    if (!academicYear) throw new AppError(400, 'Academic year is required')
    if (!SCHOLARSHIP_TYPES.has(type)) throw new AppError(400, 'Invalid scholarship type')
    if (!SCHOLARSHIP_STATUSES.has(status)) throw new AppError(400, 'Invalid scholarship status')

    const scholarships = [...(student.scholarships || [])]
    const percentage = body.percentage !== undefined && body.percentage !== ''
      ? Number(body.percentage)
      : undefined

    if (scholarshipId) {
      const index = scholarships.findIndex((s) => s.id === scholarshipId)
      if (index < 0) throw new AppError(404, 'Scholarship not found')
      scholarships[index] = {
        ...scholarships[index],
        name,
        type,
        amount,
        percentage: Number.isFinite(percentage) ? percentage : undefined,
        academicYear,
        status,
        startDate: body.startDate ? String(body.startDate) : scholarships[index].startDate,
        endDate: body.endDate ? String(body.endDate) : scholarships[index].endDate,
        notes: body.notes !== undefined ? String(body.notes || '') : scholarships[index].notes,
      }
    } else {
      scholarships.push({
        id: uuidv4(),
        name,
        type,
        amount,
        percentage: Number.isFinite(percentage) ? percentage : undefined,
        academicYear,
        status,
        startDate: body.startDate ? String(body.startDate) : undefined,
        endDate: body.endDate ? String(body.endDate) : undefined,
        notes: body.notes ? String(body.notes) : undefined,
        recordedBy: actorLabel(req),
      })
    }

    student.scholarships = scholarships
    await student.save()
    await invalidateCaches()
    return this.getFinance(req, studentId)
  },

  async deleteScholarship(req: AuthRequest, studentId: string, scholarshipId: string) {
    await assertAccountsTeam(req, 'Only authorized Accounts Team members can remove scholarships or concessions.')
    const { student } = await loadStudent(req, studentId, 'delete')
    const scholarships = (student.scholarships || []).filter((s) => s.id !== scholarshipId)
    if (scholarships.length === (student.scholarships || []).length) {
      throw new AppError(404, 'Scholarship not found')
    }
    student.scholarships = scholarships
    await student.save()
    await invalidateCaches()
    return this.getFinance(req, studentId)
  },

  async addRefund(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    await assertAccountsTeam(req, 'Only authorized Accounts Team members can record fee refunds.')
    const { student, tenantFilter } = await loadStudent(req, studentId, 'create')

    const amount = Number(body.amount)
    const reason = String(body.reason || '').trim()
    const feePaymentId = body.feePaymentId ? String(body.feePaymentId) : undefined

    if (!Number.isFinite(amount) || amount <= 0) throw new AppError(400, 'Valid refund amount is required')
    if (!reason) throw new AppError(400, 'Refund reason is required')

    if (feePaymentId) {
      const payment = await FeePaymentModel.findOne({ id: feePaymentId, studentId, ...tenantFilter })
      if (!payment) throw new AppError(404, 'Linked fee payment not found for this student')
    }

    const refund: IStudentRefund = {
      id: uuidv4(),
      feePaymentId,
      amount,
      reason,
      status: 'requested',
      reference: body.reference ? String(body.reference) : undefined,
      requestedAt: new Date().toISOString(),
      notes: body.notes ? String(body.notes) : undefined,
      recordedBy: actorLabel(req),
    }

    student.refunds = [...(student.refunds || []), refund]
    await student.save()
    await invalidateCaches()
    return this.getFinance(req, studentId)
  },

  async updateRefund(req: AuthRequest, studentId: string, refundId: string, body: Record<string, unknown>) {
    await assertAccountsTeam(req, 'Only authorized Accounts Team members can approve or update fee refunds.')
    const { student } = await loadStudent(req, studentId, 'edit')
    const refunds = [...(student.refunds || [])]
    const index = refunds.findIndex((r) => r.id === refundId)
    if (index < 0) throw new AppError(404, 'Refund not found')

    const nextStatus = body.status ? String(body.status) as StudentRefundStatus : refunds[index].status
    if (!REFUND_STATUSES.has(nextStatus)) throw new AppError(400, 'Invalid refund status')

    refunds[index] = {
      ...refunds[index],
      status: nextStatus,
      reference: body.reference !== undefined ? String(body.reference || '') : refunds[index].reference,
      notes: body.notes !== undefined ? String(body.notes || '') : refunds[index].notes,
      processedAt: nextStatus === 'processed'
        ? (body.processedAt ? String(body.processedAt) : new Date().toISOString())
        : refunds[index].processedAt,
    }

    student.refunds = refunds
    await student.save()
    await invalidateCaches()
    return this.getFinance(req, studentId)
  },
}
