import { randomBytes, randomInt } from 'crypto'
import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { StudentModel, type IStudent } from '../models/Student.js'
import { TenantModel } from '../models/Tenant.js'
import { User } from '../models/User.js'
import { Role } from '../models/Role.js'
import { SchoolModel } from '../models/School.js'
import { BRAND_NAME } from '../constants/brand.js'
import { withTimestamps } from '../models/base.js'
import { AppError } from '../utils/response.js'
import { hashPassword } from '../utils/password.js'
import { cacheGet, cacheSet, kvDel } from '../config/redis.js'
import { sendTenantEmail, isValidEmail } from './mail.service.js'
import { env } from '../config/env.js'
import { logger } from '../config/logger.js'
import {
  signAccessToken,
  signRefreshToken,
  storeRefreshToken,
} from '../utils/jwt.js'

const OTP_TTL_SECONDS = 600
const OTP_COOLDOWN_SECONDS = 60
const OTP_MAX_ATTEMPTS = 5
const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60

const LOGIN_ELIGIBLE_STATUSES = new Set(['active'])

interface OtpRecord {
  code: string
  attempts: number
  tenantId: string
  schoolId: string
  studentId: string
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase()
}

function otpKey(email: string) {
  return `otp:student:${normalizeEmail(email)}`
}

function otpCooldownKey(email: string) {
  return `otp:student:cooldown:${normalizeEmail(email)}`
}

export function generateOtpCode() {
  return String(randomInt(100000, 1000000))
}

export async function assertStudentEmailUnique(
  tenantId: string,
  schoolId: string,
  email: string,
  excludeStudentId?: string,
) {
  const normalized = normalizeEmail(email)
  const filter: Record<string, unknown> = {
    tenantId,
    schoolId,
    email: normalized,
  }
  if (excludeStudentId) filter.id = { $ne: excludeStudentId }

  const existing = await StudentModel.findOne(filter).select('id').lean()
  if (existing) {
    throw new AppError(400, 'A student with this email already exists in this school')
  }
}

export async function ensureStudentUser(student: Pick<
  IStudent,
  'id' | 'tenantId' | 'schoolId' | 'email' | 'firstName' | 'lastName'
>) {
  const email = student.email ? normalizeEmail(student.email) : ''
  if (!email || !isValidEmail(email)) {
    throw new AppError(400, 'A valid student email is required for portal access')
  }

  let user = await User.findOne({
    $or: [{ studentId: student.id }, { email }],
  })

  const roleDoc = await Role.findOne({ id: 'role-student' }).lean()
  const school = await SchoolModel.findOne({ id: student.schoolId }).select('name').lean()
  const schoolName = school?.name
  const now = new Date().toISOString()

  if (!user) {
    const passwordHash = await hashPassword(randomBytes(32).toString('hex'))
    user = await User.create({
      id: `usr-${uuidv4().slice(0, 8)}`,
      email,
      passwordHash,
      firstName: student.firstName,
      lastName: student.lastName,
      role: 'student',
      roleId: 'role-student',
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      schoolName,
      studentId: student.id,
      permissions: roleDoc?.permissions ?? [],
      isActive: true,
      createdAt: now,
      updatedAt: now,
    })
  } else {
    user.email = email
    user.firstName = student.firstName
    user.lastName = student.lastName
    user.studentId = student.id
    user.role = 'student'
    user.roleId = 'role-student'
    user.tenantId = student.tenantId
    user.schoolId = student.schoolId
    if (schoolName) user.schoolName = schoolName
    user.isActive = true
    user.updatedAt = now
    if (!user.permissions?.length && roleDoc?.permissions) {
      user.permissions = roleDoc.permissions
    }
    await user.save()
  }

  await StudentModel.updateOne(
    { id: student.id },
    { $set: { userId: user.id, email, updatedAt: now } },
  )

  return user
}

export async function resolveStudentIdForUser(user: {
  sub: string
  email?: string
  studentId?: string
  role?: string
}): Promise<string | null> {
  if (user.studentId) return user.studentId
  if (user.role !== 'student') return null

  const byUser = await User.findOne({ id: user.sub }).select('studentId email').lean()
  if (byUser?.studentId) return byUser.studentId

  const email = normalizeEmail(user.email || byUser?.email || '')
  if (!email) return null

  const student = await StudentModel.findOne({ email, status: { $in: [...LOGIN_ELIGIBLE_STATUSES] } })
    .select('id')
    .lean()
  return student?.id ?? null
}

function sanitizeUser(user: {
  id: string
  email: string
  firstName: string
  lastName: string
  avatar?: string
  avatarUrl?: string
  role: string
  roleId: string
  tenantId?: string
  schoolId?: string
  schoolName?: string
  studentId?: string
  permissions: string[]
  isActive: boolean
  lastLogin?: string
  createdAt: string
}) {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    avatar: user.avatar ?? user.avatarUrl,
    avatarUrl: user.avatarUrl ?? user.avatar,
    role: user.role,
    roleId: user.roleId,
    tenantId: user.tenantId,
    schoolId: user.schoolId,
    schoolName: user.schoolName,
    studentId: user.studentId,
    permissions: user.permissions,
    isActive: user.isActive,
    lastLogin: user.lastLogin,
    createdAt: user.createdAt,
  }
}

export const studentAuthService = {
  async requestOtp(emailRaw: string) {
    const email = normalizeEmail(emailRaw)
    if (!isValidEmail(email)) throw new AppError(400, 'Valid email is required')

    const cooldown = await cacheGet<string>(otpCooldownKey(email))
    if (cooldown) {
      throw new AppError(429, 'Please wait before requesting another code', 'OTP_COOLDOWN')
    }

    const student = await StudentModel.findOne({ email }).lean()
    if (!student) {
      throw new AppError(404, 'No student account found for this email')
    }
    if (!LOGIN_ELIGIBLE_STATUSES.has(student.status)) {
      throw new AppError(403, 'Student account is not active. Contact your school.')
    }

    const school = await SchoolModel.findOne({ id: student.schoolId, tenantId: student.tenantId }).lean()
    const tenant = await TenantModel.findOne({ id: student.tenantId }).lean()
    if (!school || school.status !== 'active' || !tenant || tenant.isActive === false) {
      throw new AppError(403, 'This school account is currently inactive. Please contact your administrator.', 'SCHOOL_INACTIVE')
    }

    const code = generateOtpCode()
    const record: OtpRecord = {
      code,
      attempts: 0,
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
    }
    await cacheSet(otpKey(email), record, OTP_TTL_SECONDS)
    await cacheSet(otpCooldownKey(email), '1', OTP_COOLDOWN_SECONDS)

    const html = `
      <p>Hello ${student.firstName},</p>
      <p>Your ${BRAND_NAME} student login code is:</p>
      <p style="font-size:24px;font-weight:bold;letter-spacing:4px">${code}</p>
      <p>This code expires in 10 minutes. Do not share it with anyone.</p>
    `

    try {
      await sendTenantEmail({
        tenantId: student.tenantId,
        to: email,
        subject: `Your ${BRAND_NAME} student login code`,
        html,
        text: `Your ${BRAND_NAME} login code is ${code}. It expires in 10 minutes.`,
      })
    } catch (err) {
      if (env.NODE_ENV === 'production') throw err
      logger.warn('SMTP unavailable — OTP logged for development', { email, code })
    }

    const response: { message: string; devOtp?: string } = {
      message: 'If this email is registered, a login code has been sent.',
    }
    if (env.NODE_ENV !== 'production') {
      response.devOtp = code
    }
    return response
  },

  async verifyOtp(emailRaw: string, codeRaw: string) {
    const email = normalizeEmail(emailRaw)
    const code = String(codeRaw || '').trim()
    if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
      throw new AppError(400, 'Valid email and 6-digit code are required')
    }

    const record = await cacheGet<OtpRecord>(otpKey(email))
    if (!record) throw new AppError(400, 'Code expired or not found. Request a new one.')

    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      await kvDel(otpKey(email))
      throw new AppError(429, 'Too many attempts. Request a new code.')
    }

    if (record.code !== code) {
      record.attempts += 1
      await cacheSet(otpKey(email), record, OTP_TTL_SECONDS)
      throw new AppError(401, 'Invalid code')
    }

    await kvDel(otpKey(email))

    const [student, school, tenant] = await Promise.all([
      StudentModel.findOne({ id: record.studentId, email }).lean(),
      SchoolModel.findOne({ id: record.schoolId, tenantId: record.tenantId }).lean(),
      TenantModel.findOne({ id: record.tenantId }).lean(),
    ])
    if (!student || !LOGIN_ELIGIBLE_STATUSES.has(student.status)) {
      throw new AppError(403, 'Student account is not active')
    }
    if (!school || school.status !== 'active' || !tenant || tenant.isActive === false) {
      throw new AppError(403, 'This school account is currently inactive. Please contact your administrator.', 'SCHOOL_INACTIVE')
    }

    const user = await ensureStudentUser(student)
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
      tv: user.tokenVersion ?? 0,
    }

    const accessToken = signAccessToken(tokenPayload)
    const { token: refreshToken, jti } = signRefreshToken(tokenPayload)
    await storeRefreshToken(user.id, jti, REFRESH_TTL_SECONDS)

    return {
      user: sanitizeUser({ ...user.toObject(), permissions }),
      token: accessToken,
      refreshToken,
    }
  },

  async assertStudentProfileAccess(req: AuthRequest, studentId: string) {
    if (req.user?.role !== 'student') return
    const ownId = await resolveStudentIdForUser(req.user)
    if (!ownId || ownId !== studentId) {
      throw new AppError(403, 'You can only view your own student profile')
    }
  },
}
