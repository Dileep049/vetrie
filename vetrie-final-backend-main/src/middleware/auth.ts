import type { Request, Response, NextFunction } from 'express'
import { isSchoolDemoModeEnabled } from '../config/env.js'
import { SchoolModel } from '../models/School.js'
import { TenantModel } from '../models/Tenant.js'
import { User } from '../models/User.js'
import { fromSandboxSchoolId } from '../services/schoolDemo.service.js'
import { AppError } from '../utils/response.js'
import {
  verifyAccessToken,
  isTokenBlacklisted,
  type TokenPayload,
} from '../utils/jwt.js'

export interface AuthRequest extends Request {
  user?: TokenPayload
}

export async function authenticate(
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const header = req.headers.authorization
    if (!header?.startsWith('Bearer ')) {
      throw new AppError(401, 'Authentication required', 'AUTH_REQUIRED')
    }

    const token = header.slice(7)
    const payload = verifyAccessToken(token) as TokenPayload & { iat?: number; purpose?: string }

    if (!payload.sub || payload.purpose === 'school_portal') {
      throw new AppError(401, 'Restricted school-selection session cannot access protected resources', 'INVALID_TOKEN')
    }

    if (await isTokenBlacklisted(payload.jti)) {
      throw new AppError(401, 'Token has been revoked', 'TOKEN_REVOKED')
    }

    const user = await User.findOne({ id: payload.sub })
      .select('isActive role tenantId schoolId tokenVersion isDemo demoSourceSchoolId')
      .lean()
    if (!user || !user.isActive) {
      throw new AppError(401, 'Account is inactive or no longer exists', 'ACCOUNT_INACTIVE')
    }

    if ((user.tokenVersion ?? 0) !== (payload.tv ?? 0)) {
      throw new AppError(401, 'Session has been invalidated. Please sign in again.', 'SESSION_REVOKED')
    }

    if (user.role !== 'super_admin') {
      const schoolId = user.schoolId || payload.schoolId
      const tenantId = user.tenantId || payload.tenantId
      if (!schoolId || !tenantId) {
        throw new AppError(403, 'School scope is missing', 'SCHOOL_REQUIRED')
      }

      if (user.isDemo || payload.demo) {
        if (!isSchoolDemoModeEnabled()) {
          throw new AppError(403, 'Demo mode is disabled.', 'DEMO_MODE_DISABLED')
        }
        const parentSchoolId = user.demoSourceSchoolId || payload.demoSourceSchoolId || fromSandboxSchoolId(schoolId)
        const parentSchool = await SchoolModel.findOne({
          id: parentSchoolId,
          isDemoSandbox: { $ne: true },
        })
          .select('status tenantId demoModeEnabled')
          .lean()
        const parentTenant = parentSchool
          ? await TenantModel.findOne({ id: parentSchool.tenantId }).select('isActive').lean()
          : null
        if (
          !parentSchool ||
          parentSchool.status !== 'active' ||
          parentSchool.demoModeEnabled === false ||
          !parentTenant ||
          parentTenant.isActive === false
        ) {
          throw new AppError(
            403,
            'This school demo sandbox is currently unavailable.',
            'DEMO_MODE_DISABLED',
          )
        }
        req.user = payload
        next()
        return
      }

      const [school, tenant] = await Promise.all([
        SchoolModel.findOne({ id: schoolId, tenantId, isDemoSandbox: { $ne: true } })
          .select('status')
          .lean(),
        TenantModel.findOne({ id: tenantId }).select('isActive').lean(),
      ])
      if (!school || school.status !== 'active' || !tenant || tenant.isActive === false) {
        throw new AppError(
          403,
          'This school account is currently inactive. Your session has been terminated.',
          'SCHOOL_INACTIVE',
        )
      }
    }

    req.user = payload
    next()
  } catch (err) {
    next(err)
  }
}

export function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization
  if (header?.startsWith('Bearer ')) {
    try {
      req.user = verifyAccessToken(header.slice(7))
    } catch {
      // ignore invalid token for optional auth
    }
  }
  next()
}

export function requireRoles(...roles: string[]) {
  return (req: AuthRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required'))
      return
    }
    if (req.user.role === 'super_admin') {
      next()
      return
    }
    if (!roles.includes(req.user.role)) {
      next(new AppError(403, 'Insufficient permissions', 'FORBIDDEN'))
      return
    }
    next()
  }
}
