import type { NextFunction, Response } from 'express'
import type { AuthRequest } from '../middleware/auth.js'
import { Role } from '../models/Role.js'
import { User } from '../models/User.js'
import { AppError } from './response.js'

const ACCOUNTS_TEAM_ROLES = new Set(['accounts', 'accountant'])
const EXPLICIT_FINANCE_EDIT_PERMISSIONS = new Set([
  'accounts.manage',
  'fees.manage',
  'accounts.record_fee',
  'fees.record_payment',
])

const CACHE_KEY = Symbol('accountsAuthAuthorized')

type CachedAuthRequest = AuthRequest & {
  [CACHE_KEY]?: boolean
}

export const APPLICATION_FINANCIAL_FIELDS = [
  'registrationFeeAmount',
  'registrationFeeDate',
  'registrationFeeMode',
  'registrationFeeReference',
  'registrationFeeRemarks',
  'registrationFeeRecordedBy',
  'registrationFeeConfirmed',
  'registrationFeeConfirmedBy',
  'registrationFeePaid',
  'registrationFeePaidAt',
  'registrationFeePaymentType',
  'registrationFeeReceipt',
  'registrationFeeStatus',
  'feePaymentStatus',
  'feeAmount',
  'feePaidDate',
  'feePaymentMode',
  'feePaymentReference',
  'feeConfirmedBy',
  'feeStatus',
  'feeDiscount',
  'discountAmount',
  'scholarshipAmount',
  'refundAmount',
] as const

export const STUDENT_FINANCIAL_FIELDS = [
  'feePlanId',
  'scholarships',
  'refunds',
] as const

export async function isAccountsTeamMember(req: AuthRequest): Promise<boolean> {
  const cachedReq = req as CachedAuthRequest
  if (typeof cachedReq[CACHE_KEY] === 'boolean') {
    return cachedReq[CACHE_KEY]
  }

  const userId = req.user?.sub
  if (!userId) {
    cachedReq[CACHE_KEY] = false
    return false
  }

  const user = await User.findOne({ id: userId })
    .select('id role roleId permissions isActive isAccountsAuthorized')
    .lean()

  if (!user || user.isActive === false) {
    cachedReq[CACHE_KEY] = false
    return false
  }

  const roleSlug = String(user.role || req.user?.role || '').toLowerCase()
  if (ACCOUNTS_TEAM_ROLES.has(roleSlug)) {
    cachedReq[CACHE_KEY] = true
    return true
  }

  // Never auto-grant fee editing via wildcard *.* to admin, principal, or super_admin.
  // Require explicit isAccountsAuthorized flag or explicit non-wildcard finance manage permission.
  if (user.isAccountsAuthorized === true) {
    cachedReq[CACHE_KEY] = true
    return true
  }

  const roleDoc = user.roleId ? await Role.findOne({ id: user.roleId }).select('permissions').lean() : null
  const combinedPermissions = [
    ...(Array.isArray(user.permissions) ? user.permissions : []),
    ...(Array.isArray(roleDoc?.permissions) ? roleDoc.permissions : []),
  ]

  const hasExplicitManagePermission = combinedPermissions.some((perm) =>
    EXPLICIT_FINANCE_EDIT_PERMISSIONS.has(String(perm || '').trim().toLowerCase()),
  )

  cachedReq[CACHE_KEY] = hasExplicitManagePermission
  return hasExplicitManagePermission
}

export async function assertAccountsTeam(
  req: AuthRequest,
  message = 'Only authorized Accounts Team members can create, record, or update fee details. You have view-only access.',
): Promise<void> {
  const allowed = await isAccountsTeamMember(req)
  if (!allowed) {
    throw new AppError(403, message, 'ACCOUNTS_TEAM_ONLY')
  }
}

export function requireAccountsTeamMiddleware(
  message = 'Only authorized Accounts Team members can create, record, or update fee details. You have view-only access.',
) {
  return async (req: AuthRequest, _res: Response, next: NextFunction): Promise<void> => {
    try {
      await assertAccountsTeam(req, message)
      next()
    } catch (err) {
      next(err)
    }
  }
}

export async function assertNoUnauthorizedFinancialFields(
  req: AuthRequest,
  body: Record<string, unknown>,
  fields: readonly string[],
  existingDoc?: Record<string, unknown> | null,
): Promise<void> {
  const touched = fields.filter((field) => {
    if (!Object.prototype.hasOwnProperty.call(body, field) || body[field] === undefined) {
      return false
    }
    if (!existingDoc) return true
    return JSON.stringify(body[field] ?? null) !== JSON.stringify(existingDoc[field] ?? null)
  })
  if (touched.length === 0) return
  const allowed = await isAccountsTeamMember(req)
  if (!allowed) {
    throw new AppError(
      403,
      'Only authorized Accounts Team members can create, record, or update fee details.',
      'ACCOUNTS_TEAM_ONLY',
    )
  }
}
