import type { Request, Response, NextFunction } from 'express'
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
    const payload = verifyAccessToken(token)

    if (await isTokenBlacklisted(payload.jti)) {
      throw new AppError(401, 'Token has been revoked', 'TOKEN_REVOKED')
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
