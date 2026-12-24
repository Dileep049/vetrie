import { User } from '../models/User.js'
import { Role } from '../models/Role.js'
import { SchoolModel } from '../models/School.js'
import { SchoolSetupModel } from '../models/SchoolSetup.js'
import { resolveAvatarForAuthUser } from './avatar.service.js'
import { AppError } from '../utils/response.js'
import { comparePassword, hashPassword } from '../utils/password.js'
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  storeRefreshToken,
  revokeRefreshToken,
  revokeAllRefreshTokens,
  isRefreshTokenValid,
  blacklistToken,
} from '../utils/jwt.js'
import { env } from '../config/env.js'

const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60

function sanitizeUser(user: {
  id: string
  email: string
  firstName: string
  lastName: string
  avatar?: string
  avatarUrl?: string
  phone?: string
  alternatePhone?: string
  address?: string
  city?: string
  state?: string
  pincode?: string
  gender?: string
  dateOfBirth?: string
  department?: string
  designation?: string
  role: string
  roleId: string
  tenantId?: string
  schoolId?: string
  schoolName?: string
  studentId?: string
  parentId?: string
  isSetupCompleted?: boolean
  permissions: string[]
  isAccountsAuthorized?: boolean
  isActive: boolean
  lastLogin?: string
  createdAt: string
}) {
  const perms = Array.isArray(user.permissions) ? user.permissions.map((p) => String(p).toLowerCase()) : []
  const roleLower = String(user.role || '').toLowerCase()
  const isAccountsRole = roleLower === 'accounts' || roleLower === 'accountant'
  const hasExplicitFinancePerm = perms.some((p) =>
    ['accounts.manage', 'fees.manage', 'accounts.record_fee', 'fees.record_payment'].includes(p),
  )
  const canEditFees = isAccountsRole
    ? true
    : user.isAccountsAuthorized === true || hasExplicitFinancePerm

  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    avatar: user.avatar ?? user.avatarUrl,
    avatarUrl: user.avatarUrl ?? user.avatar,
    phone: user.phone,
    alternatePhone: user.alternatePhone,
    address: user.address,
    city: user.city,
    state: user.state,
    pincode: user.pincode,
    gender: user.gender,
    dateOfBirth: user.dateOfBirth,
    department: user.department,
    designation: user.designation,
    role: user.role,
    roleId: user.roleId,
    tenantId: user.tenantId,
    schoolId: user.schoolId,
    schoolName: user.schoolName,
    studentId: user.studentId,
    parentId: user.parentId,
    isSetupCompleted: user.isSetupCompleted,
    permissions: user.permissions,
    isAccountsAuthorized: canEditFees,
    canEditFees,
    isActive: user.isActive,
    lastLogin: user.lastLogin,
    createdAt: user.createdAt,
  }
}

async function resolveSetupCompleted(schoolId?: string): Promise<boolean | undefined> {
  if (!schoolId) return undefined
  const [school, setup] = await Promise.all([
    SchoolModel.findOne({ id: schoolId }, { isSetupCompleted: 1 }).lean(),
    SchoolSetupModel.findOne({ schoolId }, { status: 1 }).lean(),
  ])
  if (!school && !setup) return undefined
  return Boolean(school?.isSetupCompleted || setup?.status === 'completed')
}

export const authService = {
  async login(email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase()
    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash')
    if (!user) {
      throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS')
    }

    const valid = await comparePassword(password, user.passwordHash)
    if (!valid) {
      throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS')
    }

    if (!user.isActive) {
      throw new AppError(403, 'Your account is deactivated. Please contact your school administrator.', 'ACCOUNT_INACTIVE')
    }

    const role = await Role.findOne({ id: user.roleId }).lean()
    const permissions = role?.permissions ?? user.permissions

    user.lastLogin = new Date().toISOString()
    await user.save()

    const tokenPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
      schoolId: user.schoolId,
      studentId: user.studentId,
    }

    const accessToken = signAccessToken(tokenPayload)
    const { token: refreshToken, jti } = signRefreshToken(tokenPayload)
    await storeRefreshToken(user.id, jti, REFRESH_TTL_SECONDS)
    const isSetupCompleted = await resolveSetupCompleted(user.schoolId)

    return {
      user: sanitizeUser({ ...user.toObject(), permissions, isSetupCompleted }),
      token: accessToken,
      refreshToken,
    }
  },

  async refresh(refreshToken: string) {
    const payload = verifyRefreshToken(refreshToken)
    const valid = await isRefreshTokenValid(payload.sub, payload.jti)
    if (!valid) throw new AppError(401, 'Refresh token revoked')

    const user = await User.findOne({ id: payload.sub })
    if (!user || !user.isActive) throw new AppError(401, 'User not found')

    await revokeRefreshToken(user.id, payload.jti)
    await blacklistToken(payload.jti, REFRESH_TTL_SECONDS)

    const role = await Role.findOne({ id: user.roleId }).lean()
    const tokenPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
      schoolId: user.schoolId,
      studentId: user.studentId,
    }

    const accessToken = signAccessToken(tokenPayload)
    const { token: newRefresh, jti } = signRefreshToken(tokenPayload)
    await storeRefreshToken(user.id, jti, REFRESH_TTL_SECONDS)
    const isSetupCompleted = await resolveSetupCompleted(user.schoolId)
    const fallbackAvatar =
      user.role === 'student'
        ? await resolveAvatarForAuthUser({
            id: user.id,
            schoolId: user.schoolId,
            studentId: user.studentId,
            email: user.email,
            avatar: user.avatar,
            avatarUrl: user.avatarUrl,
          })
        : user.avatarUrl ?? user.avatar

    return {
      user: sanitizeUser({
        ...user.toObject(),
        avatar: fallbackAvatar,
        avatarUrl: fallbackAvatar,
        permissions: role?.permissions ?? user.permissions,
        isSetupCompleted,
      }),
      token: accessToken,
      refreshToken: newRefresh,
    }
  },

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await User.findOne({ id: userId }).select('+passwordHash')
    if (!user || !user.isActive) {
      throw new AppError(404, 'User not found')
    }

    const valid = await comparePassword(currentPassword, user.passwordHash)
    if (!valid) {
      throw new AppError(400, 'Current password is incorrect', 'INVALID_CURRENT_PASSWORD')
    }

    const reused = await comparePassword(newPassword, user.passwordHash)
    if (reused) {
      throw new AppError(400, 'New password must be different from your current password', 'PASSWORD_REUSED')
    }

    user.passwordHash = await hashPassword(newPassword)
    user.updatedAt = new Date().toISOString()
    await user.save()

    await revokeAllRefreshTokens(user.id)

    const tokenPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
      schoolId: user.schoolId,
      studentId: user.studentId,
    }

    const accessToken = signAccessToken(tokenPayload)
    const { token: refreshToken, jti } = signRefreshToken(tokenPayload)
    await storeRefreshToken(user.id, jti, REFRESH_TTL_SECONDS)

    return {
      token: accessToken,
      refreshToken,
    }
  },

  async logout(userId: string, accessJti?: string, refreshJti?: string) {
    await revokeAllRefreshTokens(userId)
    if (accessJti) await blacklistToken(accessJti, 900)
    if (refreshJti) await blacklistToken(refreshJti, REFRESH_TTL_SECONDS)
  },

  async getMe(userId: string) {
    const user = await User.findOne({ id: userId })
    if (!user) throw new AppError(404, 'User not found')
    const [role, isSetupCompleted, resolvedAvatar] = await Promise.all([
      Role.findOne({ id: user.roleId }).lean(),
      resolveSetupCompleted(user.schoolId),
      user.role === 'student'
        ? resolveAvatarForAuthUser({
            id: user.id,
            schoolId: user.schoolId,
            studentId: user.studentId,
            email: user.email,
            avatar: user.avatar,
            avatarUrl: user.avatarUrl,
          })
        : Promise.resolve(user.avatarUrl ?? user.avatar),
    ])
    return sanitizeUser({
      ...user.toObject(),
      avatar: resolvedAvatar,
      avatarUrl: resolvedAvatar,
      permissions: role?.permissions ?? user.permissions,
      isSetupCompleted,
    })
  },

  async createUserWithPassword(data: {
    id: string
    email: string
    password: string
    firstName: string
    lastName: string
    role: string
    roleId: string
    tenantId?: string
    schoolId?: string
    schoolName?: string
    permissions?: string[]
  }) {
    const passwordHash = await hashPassword(data.password)
    const now = new Date().toISOString()
    return User.create({
      ...data,
      email: data.email.toLowerCase(),
      passwordHash,
      permissions: data.permissions ?? [],
      isActive: true,
      createdAt: now,
      updatedAt: now,
    })
  },
}
