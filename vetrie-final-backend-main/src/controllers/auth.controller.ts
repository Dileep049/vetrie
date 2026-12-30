import type { Response, NextFunction } from 'express'
import type { AuthRequest } from '../middleware/auth.js'
import { authService } from '../services/auth.service.js'
import { avatarService } from '../services/avatar.service.js'
import { selfProfileService } from '../services/selfProfile.service.js'
import { studentAuthService } from '../services/studentAuth.service.js'
import { AppError, sendSuccess } from '../utils/response.js'
import { verifyAccessToken, verifyRefreshToken } from '../utils/jwt.js'
import { env } from '../config/env.js'

const REFRESH_COOKIE = 'vetrie_refresh'

function isSecureCookieRequest(req: AuthRequest): boolean {
  const proto = req.headers['x-forwarded-proto']
  const isHttps = req.secure || (typeof proto === 'string' && proto.split(',')[0]?.trim() === 'https')
  return env.NODE_ENV === 'production' || isHttps
}

function getRefreshCookieOptions(req: AuthRequest) {
  const secure = isSecureCookieRequest(req)
  return {
    httpOnly: true,
    secure,
    sameSite: (secure ? 'none' : 'lax') as 'none' | 'lax',
    path: '/api/auth',
  }
}

function setRefreshCookie(req: AuthRequest, res: Response, token: string) {
  res.cookie(REFRESH_COOKIE, token, {
    ...getRefreshCookieOptions(req),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  })
}

function clearRefreshCookie(req: AuthRequest, res: Response) {
  res.clearCookie(REFRESH_COOKIE, getRefreshCookieOptions(req))
}

export const authController = {
  async verifySchoolCode(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const code = String(req.params.code || req.body?.schoolCode || '').trim()
      const result = await authService.verifySchoolCode(code)
      sendSuccess(res, result)
    } catch (err) {
      next(err)
    }
  },

  async verifySchoolAccess(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { email, password } = req.body
      const result = await authService.verifySchoolAccess(email, password)
      sendSuccess(res, result, 'School access verified')
    } catch (err) {
      next(err)
    }
  },

  async getSchoolPortal(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const slug = String(req.params.slug || '').trim()
      const portalToken =
        typeof req.query.token === 'string'
          ? req.query.token
          : typeof req.headers['x-school-portal-token'] === 'string'
            ? req.headers['x-school-portal-token']
            : undefined
      const result = await authService.getSchoolPortal(slug, portalToken)
      sendSuccess(res, result)
    } catch (err) {
      next(err)
    }
  },

  async login(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { email, password, schoolCode, schoolId, schoolSlug, expectedRole } = req.body
      const result = await authService.login(
        email,
        password,
        schoolCode,
        schoolId,
        schoolSlug,
        expectedRole,
      )
      setRefreshCookie(req, res, result.refreshToken)
      sendSuccess(res, { user: result.user, token: result.token }, 'Login successful')
    } catch (err) {
      next(err)
    }
  },

  async studentLogin(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { schoolCode, schoolId, schoolSlug, expectedRole, identifier, password } = req.body
      const result = await authService.studentLogin(
        schoolCode,
        identifier,
        password,
        schoolId,
        schoolSlug,
        expectedRole,
      )
      setRefreshCookie(req, res, result.refreshToken)
      sendSuccess(res, { user: result.user, token: result.token }, 'Login successful')
    } catch (err) {
      next(err)
    }
  },

  async verifySetupPasswordToken(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const token = String(req.query.token || '').trim()
      const result = await authService.verifyPasswordToken(token)
      sendSuccess(res, result)
    } catch (err) {
      next(err)
    }
  },

  async completePasswordSetup(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { token, newPassword } = req.body
      const result = await authService.completePasswordSetup(token, newPassword)
      sendSuccess(res, result, 'Password created successfully. You can now sign in.')
    } catch (err) {
      next(err)
    }
  },

  async forgotPassword(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { email, schoolCode } = req.body
      const result = await authService.requestPasswordReset(email, schoolCode)
      sendSuccess(res, result, result.message)
    } catch (err) {
      next(err)
    }
  },

  async refresh(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const token = req.cookies?.[REFRESH_COOKIE] ?? req.body?.refreshToken
      if (!token) throw new AppError(401, 'Refresh token required', 'INVALID_REFRESH')
      const result = await authService.refresh(token)
      setRefreshCookie(req, res, result.refreshToken)
      sendSuccess(res, { user: result.user, token: result.token })
    } catch (err) {
      next(err)
    }
  },

  async logout(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const header = req.headers.authorization
      let accessJti: string | undefined
      if (header?.startsWith('Bearer ')) {
        try {
          const payload = verifyAccessToken(header.slice(7))
          accessJti = payload.jti
        } catch {
          // ignore
        }
      }
      const refreshToken = req.cookies?.[REFRESH_COOKIE]
      let refreshJti: string | undefined
      if (refreshToken) {
        try {
          refreshJti = verifyRefreshToken(refreshToken).jti
        } catch {
          // ignore
        }
      }
      if (req.user) {
        await authService.logout(req.user.sub, accessJti, refreshJti)
      }
      clearRefreshCookie(req, res)
      sendSuccess(res, null, 'Logged out')
    } catch (err) {
      next(err)
    }
  },

  async me(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const user = await authService.getMe(req.user!.sub)
      sendSuccess(res, user)
    } catch (err) {
      next(err)
    }
  },

  async uploadAvatar(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const result = await avatarService.updateMyAvatar(req, (req.body || {}) as Record<string, unknown>)
      const user = await authService.getMe(req.user!.sub)
      sendSuccess(res, { ...result, user })
    } catch (err) {
      next(err)
    }
  },

  async removeAvatar(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const result = await avatarService.removeMyAvatar(req)
      const user = await authService.getMe(req.user!.sub)
      sendSuccess(res, { ...result, user })
    } catch (err) {
      next(err)
    }
  },

  async requestStudentOtp(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const result = await studentAuthService.requestOtp(req.body.email)
      sendSuccess(res, result, result.message)
    } catch (err) {
      next(err)
    }
  },

  async verifyStudentOtp(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const result = await studentAuthService.verifyOtp(req.body.email, req.body.code)
      setRefreshCookie(req, res, result.refreshToken)
      sendSuccess(res, { user: result.user, token: result.token }, 'Login successful')
    } catch (err) {
      next(err)
    }
  },

  async changePassword(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { currentPassword, newPassword } = req.body
      const result = await authService.changePassword(req.user!.sub, currentPassword, newPassword)
      setRefreshCookie(req, res, result.refreshToken)
      sendSuccess(res, { token: result.token, user: result.user }, 'Password updated successfully')
    } catch (err) {
      next(err)
    }
  },

  async getProfile(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const profile = await selfProfileService.getRichProfile(req.user!.sub)
      sendSuccess(res, profile)
    } catch (err) {
      next(err)
    }
  },

  async updateProfile(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const ipAddress =
        (typeof req.headers['x-forwarded-for'] === 'string'
          ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
          : undefined) ?? req.ip
      const profile = await selfProfileService.updateMyProfile(req.user!.sub, ipAddress, req.body ?? {})
      sendSuccess(res, profile, 'Profile updated successfully')
    } catch (err) {
      next(err)
    }
  },

  async getActivity(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const result = await selfProfileService.getMyActivity(req.user!.sub)
      sendSuccess(res, result)
    } catch (err) {
      next(err)
    }
  },
}
