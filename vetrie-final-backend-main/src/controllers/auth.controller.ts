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
const isProd = env.NODE_ENV === 'production'

function setRefreshCookie(res: Response, token: string) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  })
}

function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' })
}

export const authController = {
  async login(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { email, password } = req.body
      const result = await authService.login(email, password)
      setRefreshCookie(res, result.refreshToken)
      sendSuccess(res, { user: result.user, token: result.token }, 'Login successful')
    } catch (err) {
      next(err)
    }
  },

  async refresh(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const token = req.cookies?.[REFRESH_COOKIE] ?? req.body?.refreshToken
      if (!token) throw new AppError(401, 'Refresh token required', 'INVALID_REFRESH')
      const result = await authService.refresh(token)
      setRefreshCookie(res, result.refreshToken)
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
      clearRefreshCookie(res)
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
      setRefreshCookie(res, result.refreshToken)
      sendSuccess(res, { user: result.user, token: result.token }, 'Login successful')
    } catch (err) {
      next(err)
    }
  },

  async changePassword(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { currentPassword, newPassword } = req.body
      const result = await authService.changePassword(req.user!.sub, currentPassword, newPassword)
      setRefreshCookie(res, result.refreshToken)
      sendSuccess(res, { token: result.token }, 'Password updated successfully')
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
