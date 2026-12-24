import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { FeePaymentModel } from '../models/FeePayment.js'
import { ParentModel } from '../models/Parent.js'
import { AppError, paginate, parseListQuery, searchFilter, sortItems } from '../utils/response.js'
import { createEntityService } from './base/entity.service.js'

const FEE_VIEW_ROLES = new Set([
  'admin',
  'super_admin',
  'principal',
  'accounts',
  'accountant',
  'finance',
  'bursar',
  'cre',
  'crm',
  'student',
  'parent',
])

function assertFeeReadRole(req: AuthRequest) {
  const role = req.user?.role
  if (role && !FEE_VIEW_ROLES.has(role)) {
    throw new AppError(403, 'You do not have permission to view fee payment records')
  }
}

export async function resolveParentChildrenIds(req: AuthRequest): Promise<string[]> {
  if (req.user?.role !== 'parent') return []
  const tenantFilter = buildTenantFilter(req)
  const orConds: Record<string, unknown>[] = []
  if (req.user.parentId) orConds.push({ id: req.user.parentId })
  if (req.user.email) orConds.push({ email: req.user.email.toLowerCase() })
  if (orConds.length === 0) return []
  const parent = await ParentModel.findOne({ ...tenantFilter, $or: orConds })
    .select('childrenIds')
    .lean()
  return (parent?.childrenIds || []).filter(Boolean)
}

const base = createEntityService({
  model: FeePaymentModel,
  resource: 'payments',
  searchKeys: ['studentName', 'receiptNumber'],
})

export const feePaymentService = {
  ...base,

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    assertFeeReadRole(req)
    const { page, limit, search, sortBy, sortOrder, status, extra } = parseListQuery(query)
    const tenantFilter = buildTenantFilter(req)
    const filter: Record<string, unknown> = { ...tenantFilter, ...extra }
    if (status) filter.status = status

    if (req.user?.role === 'student') {
      if (!req.user.studentId) {
        return paginate([], page, limit)
      }
      filter.studentId = req.user.studentId
    } else if (req.user?.role === 'parent') {
      const childIds = await resolveParentChildrenIds(req)
      if (childIds.length === 0) {
        return paginate([], page, limit)
      }
      filter.studentId = { $in: childIds }
    }

    let items = (await FeePaymentModel.find(filter).lean()) as unknown as Record<string, unknown>[]
    items = searchFilter(items, search, ['studentName', 'receiptNumber'])
    items = sortItems(items, sortBy, sortOrder as 'asc' | 'desc')
    return paginate(items, page, limit)
  },

  async getById(req: AuthRequest, id: string) {
    assertFeeReadRole(req)
    const doc = (await base.getById(req, id)) as unknown as Record<string, unknown>
    if (req.user?.role === 'student' && req.user.studentId && doc.studentId !== req.user.studentId) {
      throw new AppError(403, 'You can only view your own fee payment records')
    }
    if (req.user?.role === 'parent') {
      const allowed = new Set(await resolveParentChildrenIds(req))
      if (!allowed.has(String(doc.studentId || ''))) {
        throw new AppError(403, 'You can only view fee payment records for your linked children')
      }
    }
    return doc
  },
}
