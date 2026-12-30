import { Router, type Response, type NextFunction } from 'express'
import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../../middleware/auth.js'
import { buildTenantFilter } from '../../middleware/tenantScope.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { feePaymentService, resolveParentChildrenIds } from '../../services/feePayment.service.js'
import { FeePaymentModel } from '../../models/FeePayment.js'
import { TransactionModel } from '../../models/Transaction.js'
import { AuditLogModel } from '../../models/AuditLog.js'
import { SchoolModel } from '../../models/School.js'
import { StudentModel } from '../../models/Student.js'
import { BRAND_NAME } from '../../constants/brand.js'
import { assertAccountsTeam, requireAccountsTeamMiddleware } from '../../utils/accountsAuth.js'
import { AppError, sendSuccess } from '../../utils/response.js'
import { cacheDelPattern } from '../../config/redis.js'
import { runWithOptionalTransaction } from '../../utils/dbTransaction.js'

const router = Router()

const protectFeeMutation = requireAccountsTeamMiddleware(
  'Only authorized Accounts Team members can create, record, or update fee payments. You have view-only access.',
)

router.post('/:id/record-payment', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await assertAccountsTeam(req)
    const id = String(req.params.id || '')
    const tenantFilter = buildTenantFilter(req)
    const existing = await FeePaymentModel.findOne({ id, ...tenantFilter })
    if (!existing) throw new AppError(404, 'Fee payment record not found')

    const amount = Number(req.body?.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new AppError(400, 'Payment amount must be greater than zero')
    }

    const totalAmount = Number(existing.totalAmount || 0)
    const currentPaid = Number(existing.paidAmount || 0)
    const nextPaid = Math.min(totalAmount > 0 ? totalAmount : currentPaid + amount, currentPaid + amount)
    const nextDue = Math.max(0, totalAmount - nextPaid)
    const nextStatus = nextDue <= 0 ? 'paid' : 'partial'
    const paidAt = req.body?.paymentDate
      ? String(req.body.paymentDate).trim()
      : new Date().toISOString().slice(0, 10)
    const paymentMethod = req.body?.paymentMethod ? String(req.body.paymentMethod).trim() : (existing.paymentMethod || 'online')
    const receiptNumber =
      (req.body?.receiptNumber && String(req.body.receiptNumber).trim()) ||
      existing.receiptNumber ||
      `RCPT-${Date.now().toString().slice(-6)}-${uuidv4().slice(0, 4).toUpperCase()}`
    const now = new Date().toISOString()

    const updated = await runWithOptionalTransaction(async (session) => {
      existing.paidAmount = nextPaid
      existing.dueAmount = nextDue
      existing.status = nextStatus
      existing.paidAt = paidAt
      existing.paymentMethod = paymentMethod
      existing.receiptNumber = receiptNumber
      existing.updatedAt = now
      await existing.save(session ? { session } : undefined)

      await TransactionModel.create(
        [
          {
            id: `txn-${uuidv4().slice(0, 8)}`,
            tenantId: existing.tenantId,
            schoolId: existing.schoolId,
            type: 'income',
            category: 'Fee Payment',
            description: `${existing.feeName || 'Fee'} payment - ${existing.studentName || existing.studentId}`,
            amount,
            date: paidAt,
            reference: receiptNumber,
            paymentMethod,
            status: 'completed',
            createdBy: req.user?.email || 'Accounts Team',
            createdAt: now,
            updatedAt: now,
          },
        ],
        session ? { session } : undefined,
      )

      await AuditLogModel.create(
        [
          {
            id: `aud-${uuidv4().slice(0, 8)}`,
            tenantId: existing.tenantId,
            schoolId: existing.schoolId,
            userId: req.user?.sub || 'system',
            userName: req.user?.email || 'Accounts Team',
            action: 'fee_payment.recorded',
            module: 'finance',
            details: `Recorded payment of ${amount} (${paymentMethod}) for ${existing.studentName || existing.studentId} [Receipt: ${receiptNumber}]`,
            ipAddress: req.ip || '127.0.0.1',
            timestamp: now,
          },
        ],
        session ? { session } : undefined,
      )

      return existing.toObject()
    })

    await cacheDelPattern('cache:*/fee_payments*')
    await cacheDelPattern('cache:*/transactions*')
    await cacheDelPattern('cache:*/finance*')

    sendSuccess(res, updated, 'Fee payment recorded')
  } catch (err) {
    next(err)
  }
})

router.get('/:id/receipt', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id || '')
    const tenantFilter = buildTenantFilter(req)
    const payment = await FeePaymentModel.findOne({ id, ...tenantFilter }).lean()
    if (!payment) throw new AppError(404, 'Fee payment record not found')

    if (req.user?.role === 'student' && req.user.studentId && payment.studentId !== req.user.studentId) {
      throw new AppError(403, 'You can only view your own fee receipts')
    }
    if (req.user?.role === 'parent') {
      const allowedChildren = new Set(await resolveParentChildrenIds(req))
      if (!allowedChildren.has(payment.studentId)) {
        throw new AppError(403, 'You can only view fee receipts for your linked children')
      }
    }
    const ALLOWED_RECEIPT_ROLES = new Set([
      'admin', 'super_admin', 'principal', 'accounts', 'accountant', 'finance', 'bursar', 'cre', 'crm', 'student', 'parent',
    ])
    if (req.user?.role && !ALLOWED_RECEIPT_ROLES.has(req.user.role)) {
      throw new AppError(403, 'You do not have permission to view fee receipts')
    }

    const [school, student] = await Promise.all([
      payment.schoolId
        ? SchoolModel.findOne({ id: payment.schoolId })
            .select('name code address city state country phone email logo branding')
            .lean()
        : null,
      payment.studentId ? StudentModel.findOne({ id: payment.studentId }).select('admissionNumber class section').lean() : null,
    ])

    const schoolInfo = school
      ? {
          name: school.name,
          code: school.code,
          address: [school.address, school.city, school.state, school.country].filter(Boolean).join(', '),
          phone: school.phone ?? '',
          email: school.email ?? '',
          logoUrl: school.branding?.logoUrl || school.logo || '',
        }
      : { name: `${BRAND_NAME} School`, logoUrl: '' }

    sendSuccess(res, {
      receiptNumber: payment.receiptNumber || `RCPT-${payment.id.toUpperCase()}`,
      paymentId: payment.id,
      studentId: payment.studentId,
      studentName: payment.studentName,
      admissionNumber: student?.admissionNumber,
      class: student?.class || payment.class,
      section: student?.section,
      feeType: payment.feeName,
      totalAmount: payment.totalAmount,
      paidAmount: payment.paidAmount,
      dueAmount: payment.dueAmount,
      status: payment.status,
      paymentMethod: payment.paymentMethod,
      paidAt: payment.paidAt,
      dueDate: payment.dueDate,
      school: schoolInfo,
      generatedAt: new Date().toISOString(),
    })
  } catch (err) {
    next(err)
  }
})

router.post('/', protectFeeMutation)
router.put('/:id', protectFeeMutation)
router.delete('/:id', protectFeeMutation)

router.use(createEntityRouter(feePaymentService))

export default router
