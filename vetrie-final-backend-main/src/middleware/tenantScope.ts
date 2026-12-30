import type { Response, NextFunction } from 'express'
import type { AuthRequest } from './auth.js'
import { AppError } from '../utils/response.js'

export function tenantScope(req: AuthRequest, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new AppError(401, 'Authentication required'))
    return
  }

  if (req.user.role === 'super_admin') {
    next()
    return
  }

  const headerTenant = req.headers['x-tenant-id']
  if (headerTenant && req.user.tenantId && String(headerTenant) !== req.user.tenantId) {
    next(new AppError(403, 'Tenant mismatch', 'TENANT_MISMATCH'))
    return
  }

  const headerSchool = req.headers['x-school-id']
  if (headerSchool && req.user.schoolId && String(headerSchool) !== req.user.schoolId) {
    next(new AppError(403, 'Cross-school access denied', 'CROSS_SCHOOL_ACCESS_DENIED'))
    return
  }

  if (req.query.tenantId && req.user.tenantId && String(req.query.tenantId) !== req.user.tenantId) {
    next(new AppError(403, 'Cross-tenant access denied', 'TENANT_MISMATCH'))
    return
  }

  if (req.query.schoolId && req.user.schoolId && String(req.query.schoolId) !== req.user.schoolId) {
    next(new AppError(403, 'Cross-school access denied', 'CROSS_SCHOOL_ACCESS_DENIED'))
    return
  }

  next()
}

export function buildTenantFilter(req: AuthRequest): Record<string, string> {
  if (!req.user) return {}
  if (req.user.role === 'super_admin') {
    const filter: Record<string, string> = {}
    if (req.query.tenantId) filter.tenantId = String(req.query.tenantId)
    if (req.query.schoolId) filter.schoolId = String(req.query.schoolId)
    return filter
  }
  const filter: Record<string, string> = {}
  if (req.user.tenantId) filter.tenantId = req.user.tenantId
  if (req.user.schoolId) filter.schoolId = req.user.schoolId
  return filter
}

/**
 * Scope to stamp on newly written school records. Regular users always get their
 * JWT scope; super admins may target a school through the query string or body.
 */
export function resolveSchoolScope(req: AuthRequest): { tenantId?: string; schoolId?: string } {
  if (!req.user) return {}
  if (req.user.role !== 'super_admin') {
    return { tenantId: req.user.tenantId, schoolId: req.user.schoolId }
  }
  const body = (req.body ?? {}) as Record<string, unknown>
  const pick = (key: 'tenantId' | 'schoolId') => {
    const fromQuery = req.query[key]
    if (fromQuery) return String(fromQuery)
    if (body[key]) return String(body[key])
    return undefined
  }
  return { tenantId: pick('tenantId'), schoolId: pick('schoolId') }
}
