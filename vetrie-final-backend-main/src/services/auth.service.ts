import { randomBytes } from 'node:crypto'
import type { HydratedDocument } from 'mongoose'
import { User, type IUser } from '../models/User.js'
import { Role } from '../models/Role.js'
import { SchoolModel } from '../models/School.js'
import { SchoolSetupModel } from '../models/SchoolSetup.js'
import { StudentModel } from '../models/Student.js'
import { TenantModel } from '../models/Tenant.js'
import { BRAND_NAME } from '../constants/brand.js'
import { env, isSchoolDemoModeEnabled } from '../config/env.js'
import { logger } from '../config/logger.js'
import { resolveAvatarForAuthUser } from './avatar.service.js'
import { sendSystemEmail } from './mail.service.js'
import {
  fromSandboxSchoolId,
  schoolDemoService,
  toSandboxSchoolId,
  toSandboxTenantId,
} from './schoolDemo.service.js'
import { hashOneTimeToken, invalidateSuperAdminCaches } from './tenantProvisioning.service.js'
import { AppError } from '../utils/response.js'
import { comparePassword, hashPassword } from '../utils/password.js'
import { normalizeSchoolCode } from '../utils/schoolCode.js'
import {
  signAccessToken,
  signRefreshToken,
  signSchoolPortalToken,
  verifyRefreshToken,
  verifySchoolPortalToken,
  storeRefreshToken,
  revokeRefreshToken,
  revokeAllRefreshTokens,
  isRefreshTokenValid,
  blacklistToken,
} from '../utils/jwt.js'

const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60
const RESET_TTL_MS = 60 * 60 * 1000

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function roleMatchesExpected(actualRole: string, expectedRole?: string): boolean {
  const expected = String(expectedRole || '').trim().toLowerCase()
  if (!expected) return true
  const actual = String(actualRole || '').trim().toLowerCase()
  if (actual === expected) return true
  if (expected === 'accounts' && actual === 'accountant') return true
  if (expected === 'accountant' && actual === 'accounts') return true
  return false
}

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
  schoolCode?: string
  schoolSlug?: string
  studentId?: string
  parentId?: string
  isSetupCompleted?: boolean
  permissions: string[]
  isAccountsAuthorized?: boolean
  isActive: boolean
  isDemo?: boolean
  mustChangePassword?: boolean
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
    schoolCode: user.schoolCode,
    schoolSlug: user.schoolSlug,
    studentId: user.studentId,
    parentId: user.parentId,
    isSetupCompleted: user.isSetupCompleted,
    permissions: user.permissions,
    isAccountsAuthorized: canEditFees,
    canEditFees,
    isActive: user.isActive,
    isDemo: Boolean(user.isDemo),
    mustChangePassword: Boolean(user.mustChangePassword),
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

async function findActiveSchoolByCode(schoolCodeRaw: string) {
  const code = normalizeSchoolCode(schoolCodeRaw)
  if (!code) {
    throw new AppError(400, 'School Code is required', 'SCHOOL_CODE_REQUIRED')
  }
  const school = await SchoolModel.findOne({ code, isDemoSandbox: { $ne: true } }).lean()
  if (!school) {
    throw new AppError(404, 'Invalid school code. Please verify with your school administrator.', 'INVALID_SCHOOL_CODE')
  }
  const tenant = await TenantModel.findOne({ id: school.tenantId }).lean()
  if (school.status !== 'active' || (tenant && tenant.isActive === false)) {
    throw new AppError(403, 'This school account is currently inactive. Please contact your administrator.', 'SCHOOL_INACTIVE')
  }
  return { school, tenant }
}

async function findActiveSchoolByTarget(target: {
  schoolCode?: string
  schoolId?: string
  schoolSlug?: string
}) {
  if (target.schoolId?.trim()) {
    const school = await SchoolModel.findOne({
      id: target.schoolId.trim(),
      isDemoSandbox: { $ne: true },
    }).lean()
    if (!school) {
      throw new AppError(404, 'Selected school was not found.', 'SCHOOL_NOT_FOUND')
    }
    const tenant = await TenantModel.findOne({ id: school.tenantId }).lean()
    if (school.status !== 'active' || (tenant && tenant.isActive === false)) {
      throw new AppError(403, 'This school account is currently inactive. Please contact your administrator.', 'SCHOOL_INACTIVE')
    }
    return { school, tenant }
  }
  if (target.schoolSlug?.trim()) {
    const clean = target.schoolSlug.trim()
    const school = await SchoolModel.findOne({
      isDemoSandbox: { $ne: true },
      $or: [
        { slug: new RegExp(`^${escapeRegex(clean)}$`, 'i') },
        { id: clean },
      ],
    }).lean()
    if (!school) {
      throw new AppError(404, 'Selected school was not found.', 'SCHOOL_NOT_FOUND')
    }
    const tenant = await TenantModel.findOne({ id: school.tenantId }).lean()
    if (school.status !== 'active' || (tenant && tenant.isActive === false)) {
      throw new AppError(403, 'This school account is currently inactive. Please contact your administrator.', 'SCHOOL_INACTIVE')
    }
    return { school, tenant }
  }
  if (target.schoolCode?.trim()) {
    return findActiveSchoolByCode(target.schoolCode)
  }
  return null
}

function serializePublicSchoolPortal(school: {
  id: string
  tenantId: string
  name: string
  slug: string
  code: string
  logo?: string
  address?: string
  city?: string
  state?: string
  country?: string
  phone?: string
  email?: string
  status: string
  branding?: { logoUrl?: string; campusImageUrl?: string }
  embedTheme?: { welcomeText?: string }
}) {
  return {
    id: school.id,
    tenantId: school.tenantId,
    name: school.name,
    slug: school.slug,
    code: school.code,
    logoUrl: school.branding?.logoUrl || school.logo || '',
    bannerImageUrl: school.branding?.campusImageUrl || '',
    welcomeMessage:
      school.embedTheme?.welcomeText?.trim() ||
      `A unified campus portal for ${school.name} staff, students, and families.`,
    address: school.address || '',
    city: school.city || '',
    state: school.state || '',
    country: school.country || '',
    phone: school.phone || '',
    email: school.email || '',
    status: school.status,
  }
}

async function assertUserScopeIsActive(user: {
  role: string
  tenantId?: string
  schoolId?: string
  isDemo?: boolean
  demoSourceSchoolId?: string
}) {
  if (user.role === 'super_admin') return null
  if (user.isDemo) {
    if (!isSchoolDemoModeEnabled()) {
      throw new AppError(403, 'Demo mode is disabled.', 'DEMO_MODE_DISABLED')
    }
    const parentId = user.demoSourceSchoolId || fromSandboxSchoolId(user.schoolId)
    if (!parentId) {
      throw new AppError(403, 'Demo school scope is missing.', 'DEMO_MODE_DISABLED')
    }
    const parentSchool = await SchoolModel.findOne({
      id: parentId,
      isDemoSandbox: { $ne: true },
    }).lean()
    const parentTenant = parentSchool
      ? await TenantModel.findOne({ id: parentSchool.tenantId }).lean()
      : null
    if (
      !parentSchool ||
      parentSchool.status !== 'active' ||
      parentSchool.demoModeEnabled === false ||
      !parentTenant ||
      parentTenant.isActive === false
    ) {
      throw new AppError(403, 'This school demo sandbox is currently unavailable.', 'DEMO_MODE_DISABLED')
    }
    return parentSchool
  }
  if (!user.schoolId || !user.tenantId) {
    throw new AppError(403, 'Your account is not linked to an active school.', 'SCHOOL_REQUIRED')
  }
  const [school, tenant] = await Promise.all([
    SchoolModel.findOne({
      id: user.schoolId,
      tenantId: user.tenantId,
      isDemoSandbox: { $ne: true },
    }).lean(),
    TenantModel.findOne({ id: user.tenantId }).lean(),
  ])
  if (!school || school.status !== 'active' || !tenant || tenant.isActive === false) {
    throw new AppError(403, 'This school account is currently inactive. Please contact your administrator.', 'SCHOOL_INACTIVE')
  }
  return school
}

export const authService = {
  async verifySchoolAccess(email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase()
    const school = await SchoolModel.findOne({
      isDemoSandbox: { $ne: true },
      $or: [
        { schoolLoginEmail: normalizedEmail },
        { schoolLoginEmail: { $exists: false }, email: normalizedEmail },
      ],
    })
      .select('+schoolPasswordHash')
      .lean()

    if (!school || !school.schoolPasswordHash) {
      throw new AppError(401, 'Invalid school email or password', 'INVALID_CREDENTIALS')
    }

    const valid = await comparePassword(password, school.schoolPasswordHash)
    if (!valid) {
      throw new AppError(401, 'Invalid school email or password', 'INVALID_CREDENTIALS')
    }

    const tenant = await TenantModel.findOne({ id: school.tenantId }).lean()
    if (school.status !== 'active' || !tenant || tenant.isActive === false) {
      throw new AppError(403, 'This school account is currently inactive. Please contact your administrator.', 'SCHOOL_INACTIVE')
    }

    const portalToken = signSchoolPortalToken({
      tenantId: school.tenantId,
      schoolId: school.id,
      schoolSlug: school.slug,
      schoolCode: school.code,
    })

    return {
      portalToken,
      school: serializePublicSchoolPortal(school),
    }
  },

  async getSchoolPortal(slugOrId: string, portalToken?: string) {
    const clean = String(slugOrId || '').trim()
    if (!clean) {
      throw new AppError(400, 'School identifier is required', 'SCHOOL_SLUG_REQUIRED')
    }
    const target = await findActiveSchoolByTarget({ schoolSlug: clean })
    if (!target) {
      throw new AppError(404, 'Selected school was not found.', 'SCHOOL_NOT_FOUND')
    }

    let verifiedViaAccessStep = false
    if (portalToken?.trim()) {
      try {
        const decoded = verifySchoolPortalToken(portalToken.trim())
        verifiedViaAccessStep = decoded.schoolId === target.school.id && decoded.tenantId === target.school.tenantId
      } catch {
        verifiedViaAccessStep = false
      }
    }

    const demoModeEnabled = schoolDemoService.isEnabledForSchool(target.school)
    const demoAccounts = demoModeEnabled
      ? await schoolDemoService.ensureSchoolDemoSandbox(target.school)
      : []

    return {
      school: serializePublicSchoolPortal(target.school),
      verifiedViaAccessStep,
      demoModeEnabled,
      demoAccounts,
    }
  },

  async verifySchoolCode(schoolCodeRaw: string) {
    const { school } = await findActiveSchoolByCode(schoolCodeRaw)
    return {
      valid: true,
      schoolCode: school.code,
      schoolName: school.name,
      city: school.city,
      state: school.state,
    }
  },

  async login(
    email: string,
    password: string,
    schoolCode?: string,
    schoolId?: string,
    schoolSlug?: string,
    expectedRole?: string,
  ) {
    const normalizedEmail = email.trim().toLowerCase()
    const targetScope = await findActiveSchoolByTarget({ schoolCode, schoolId, schoolSlug })
    if (
      targetScope &&
      schoolDemoService.isEnabledForSchool(targetScope.school) &&
      schoolDemoService.isDemoEmailForSchool(normalizedEmail, targetScope.school)
    ) {
      await schoolDemoService.ensureSchoolDemoSandbox(targetScope.school)
    }

    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash')
    if (!user) {
      throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS')
    }

    if (user.isDemo && !isSchoolDemoModeEnabled()) {
      throw new AppError(403, 'Demo mode is disabled.', 'DEMO_MODE_DISABLED')
    }

    if (!user.role || !String(user.role).trim()) {
      throw new AppError(403, 'Account role is missing or invalid. Contact your school administrator.', 'INVALID_ROLE')
    }

    if (user.passwordSetupRequired) {
      throw new AppError(
        403,
        'Please set your password from the welcome invitation email before signing in.',
        'PASSWORD_SETUP_REQUIRED',
      )
    }

    const valid = await comparePassword(password, user.passwordHash)
    if (!valid) {
      throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS')
    }

    if (!user.isActive) {
      throw new AppError(403, 'Your account is deactivated. Please contact your school administrator.', 'ACCOUNT_INACTIVE')
    }

    let resolvedSchoolCode: string | undefined
    let resolvedSchoolSlug: string | undefined
    let resolvedSchoolName = user.schoolName

    if (targetScope) {
      if (user.role === 'super_admin') {
        throw new AppError(
          403,
          'Platform Super Admin accounts cannot sign in through a school-specific login page.',
          'SUPER_ADMIN_PORTAL_FORBIDDEN',
        )
      }
      if (user.isDemo) {
        if (user.demoSourceSchoolId !== targetScope.school.id) {
          throw new AppError(
            403,
            `This demo account does not belong to ${targetScope.school.name}.`,
            'SCHOOL_MISMATCH',
          )
        }
      } else if (user.schoolId !== targetScope.school.id || user.tenantId !== targetScope.school.tenantId) {
        throw new AppError(
          403,
          `This account does not belong to ${targetScope.school.name}.`,
          'SCHOOL_MISMATCH',
        )
      }
    }

    if (expectedRole?.trim() && !roleMatchesExpected(user.role, expectedRole)) {
      throw new AppError(
        403,
        `This account has the ${user.role} role and does not match the selected ${expectedRole} role card.`,
        'ROLE_MISMATCH',
      )
    }

    if (user.role !== 'super_admin') {
      const school = await assertUserScopeIsActive(user)
      resolvedSchoolCode = school?.code
      resolvedSchoolSlug = school?.slug
      resolvedSchoolName = school?.name ?? user.schoolName
    }

    const role = await Role.findOne({ id: user.roleId }).lean()
    const permissions = role?.permissions ?? user.permissions

    user.lastLogin = new Date().toISOString()
    if (resolvedSchoolName && user.schoolName !== resolvedSchoolName) {
      user.schoolName = resolvedSchoolName
    }
    await user.save()

    const tokenPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
      schoolId: user.schoolId,
      studentId: user.studentId,
      ...(user.isDemo
        ? {
            demo: true,
            demoSourceSchoolId: user.demoSourceSchoolId || targetScope?.school.id || fromSandboxSchoolId(user.schoolId),
          }
        : {}),
      tv: user.tokenVersion ?? 0,
    }

    const accessToken = signAccessToken(tokenPayload)
    const { token: refreshToken, jti } = signRefreshToken(tokenPayload)
    await storeRefreshToken(user.id, jti, REFRESH_TTL_SECONDS)
    const isSetupCompleted = user.isDemo ? true : await resolveSetupCompleted(user.schoolId)

    return {
      user: sanitizeUser({
        ...user.toObject(),
        schoolName: resolvedSchoolName,
        schoolCode: resolvedSchoolCode,
        schoolSlug: resolvedSchoolSlug,
        permissions,
        isSetupCompleted,
        mustChangePassword: Boolean(user.mustChangePassword),
      }),
      token: accessToken,
      refreshToken,
    }
  },

  async studentLogin(
    schoolCodeRaw: string | undefined,
    identifierRaw: string,
    password: string,
    schoolId?: string,
    schoolSlug?: string,
    expectedRole?: string,
  ) {
    const identifier = identifierRaw.trim()
    if (!identifier) {
      throw new AppError(400, 'Student Login ID, Admission Number, or Email is required', 'IDENTIFIER_REQUIRED')
    }

    const exactInsensitive = new RegExp(`^${escapeRegex(identifier)}$`, 'i')
    let school: Awaited<ReturnType<typeof assertUserScopeIsActive>> = null
    let user: HydratedDocument<IUser> | null = null
    let student: { id: string; userId?: string; email?: string; status?: string; tenantId?: string; schoolId?: string } | null = null

    const scopedTarget = await findActiveSchoolByTarget({
      schoolCode: schoolCodeRaw,
      schoolId,
      schoolSlug,
    })

    if (scopedTarget) {
      school = scopedTarget.school
      const isDemoStudentAttempt =
        schoolDemoService.isEnabledForSchool(school) &&
        schoolDemoService.isDemoEmailForSchool(identifier, school)

      if (isDemoStudentAttempt) {
        await schoolDemoService.ensureSchoolDemoSandbox(school)
        const demoTenantId = toSandboxTenantId(school.tenantId)
        const demoSchoolId = toSandboxSchoolId(school.id)
        user = await User.findOne({
          email: identifier.toLowerCase(),
          isDemo: true,
          demoSourceSchoolId: school.id,
          role: 'student',
        }).select('+passwordHash')
        student = await StudentModel.findOne({
          tenantId: demoTenantId,
          schoolId: demoSchoolId,
          email: identifier.toLowerCase(),
        }).lean()
      } else {
        student = await StudentModel.findOne({
          tenantId: school.tenantId,
          schoolId: school.id,
          $or: [
            { admissionNumber: exactInsensitive },
            { studentCode: exactInsensitive },
            { email: identifier.toLowerCase() },
          ],
        }).lean()

        const userLookupConditions: Array<Record<string, unknown>> = [
          {
            email: identifier.toLowerCase(),
            tenantId: school.tenantId,
            schoolId: school.id,
            role: 'student',
            isDemo: { $ne: true },
          },
        ]
        if (student?.userId) userLookupConditions.unshift({ id: student.userId })
        if (student?.id) userLookupConditions.unshift({ studentId: student.id })
        if (student?.email) {
          userLookupConditions.push({
            email: student.email.toLowerCase(),
            tenantId: school.tenantId,
            schoolId: school.id,
            role: 'student',
            isDemo: { $ne: true },
          })
        }
        user = await User.findOne({ $or: userLookupConditions }).select('+passwordHash')
      }
    } else {
      user = await User.findOne({ email: identifier.toLowerCase(), role: 'student' }).select('+passwordHash')
      if (!user) {
        const matchedStudents = await StudentModel.find({
          $or: [
            { admissionNumber: exactInsensitive },
            { studentCode: exactInsensitive },
            { email: identifier.toLowerCase() },
          ],
        })
          .limit(2)
          .lean()

        if (matchedStudents.length > 1) {
          throw new AppError(
            400,
            'Multiple student accounts match that identifier. Please sign in with your Student Email.',
            'AMBIGUOUS_STUDENT_IDENTIFIER',
          )
        }
        student = matchedStudents[0] ?? null
        if (student) {
          const conds: Array<Record<string, unknown>> = [{ studentId: student.id }]
          if (student.userId) conds.unshift({ id: student.userId })
          if (student.email) {
            conds.push({
              email: student.email.toLowerCase(),
              tenantId: student.tenantId,
              schoolId: student.schoolId,
              role: 'student',
            })
          }
          user = await User.findOne({ $or: conds }).select('+passwordHash')
        }
      } else {
        student = await StudentModel.findOne({
          $or: [
            ...(user.studentId ? [{ id: user.studentId }] : []),
            { userId: user.id },
            { email: user.email.toLowerCase(), tenantId: user.tenantId, schoolId: user.schoolId },
          ],
        }).lean()
      }

      if (user) {
        school = await assertUserScopeIsActive(user)
      }
    }

    const scopeValid = user?.isDemo
      ? isSchoolDemoModeEnabled() && Boolean(school && user.demoSourceSchoolId === school.id)
      : Boolean(school && user && user.schoolId === school.id && user.tenantId === school.tenantId)

    if (!user || user.role !== 'student' || !scopeValid || !school) {
      throw new AppError(401, 'Invalid student credentials', 'INVALID_CREDENTIALS')
    }

    if (expectedRole?.trim() && !roleMatchesExpected(user.role, expectedRole)) {
      throw new AppError(
        403,
        `This account has the ${user.role} role and does not match the selected ${expectedRole} role card.`,
        'ROLE_MISMATCH',
      )
    }

    if (student && student.status !== 'active') {
      throw new AppError(403, 'Student account is not active. Please contact your school.', 'STUDENT_INACTIVE')
    }
    if (!user.isActive) {
      throw new AppError(403, 'Your account is deactivated. Please contact your school administrator.', 'ACCOUNT_INACTIVE')
    }
    if (user.passwordSetupRequired) {
      throw new AppError(403, 'Please complete password setup before signing in.', 'PASSWORD_SETUP_REQUIRED')
    }

    const valid = await comparePassword(password, user.passwordHash)
    if (!valid) {
      throw new AppError(401, 'Invalid student credentials', 'INVALID_CREDENTIALS')
    }

    const role = await Role.findOne({ id: user.roleId }).lean()
    const permissions = role?.permissions ?? user.permissions
    user.lastLogin = new Date().toISOString()
    if (!user.studentId && student?.id) user.studentId = student.id
    await user.save()

    const tokenPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
      schoolId: user.schoolId,
      studentId: user.studentId ?? student?.id,
      ...(user.isDemo
        ? {
            demo: true,
            demoSourceSchoolId: user.demoSourceSchoolId || school.id,
          }
        : {}),
      tv: user.tokenVersion ?? 0,
    }

    const accessToken = signAccessToken(tokenPayload)
    const { token: refreshToken, jti } = signRefreshToken(tokenPayload)
    await storeRefreshToken(user.id, jti, REFRESH_TTL_SECONDS)

    return {
      user: sanitizeUser({
        ...user.toObject(),
        schoolCode: school.code,
        schoolSlug: school.slug,
        schoolName: school.name,
        permissions,
        mustChangePassword: Boolean(user.mustChangePassword),
      }),
      token: accessToken,
      refreshToken,
    }
  },

  async verifyPasswordToken(rawToken: string) {
    const token = String(rawToken || '').trim()
    if (!token) throw new AppError(400, 'Setup link is invalid or missing', 'INVALID_TOKEN')

    const tokenHash = hashOneTimeToken(token)
    const nowIso = new Date().toISOString()

    const user = await User.findOne({
      $or: [{ invitationTokenHash: tokenHash }, { passwordResetTokenHash: tokenHash }],
    })
      .select('+invitationTokenHash +passwordResetTokenHash')
      .lean()

    if (!user) {
      throw new AppError(400, 'This password link is invalid or has already been used.', 'TOKEN_INVALID')
    }

    const isInvite = user.invitationTokenHash === tokenHash
    const expiresAt = isInvite ? user.invitationTokenExpiresAt : user.passwordResetExpiresAt
    if (!expiresAt || expiresAt < nowIso) {
      throw new AppError(400, 'This password link has expired. Request a new invitation or password reset.', 'TOKEN_EXPIRED')
    }

    if (!user.isActive) {
      throw new AppError(403, 'This account has been deactivated.', 'ACCOUNT_INACTIVE')
    }

    const school = await assertUserScopeIsActive(user)
    const tenant = user.tenantId ? await TenantModel.findOne({ id: user.tenantId }).lean() : null

    return {
      valid: true,
      mode: isInvite ? ('invite' as const) : ('reset' as const),
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      schoolName: school?.name || user.schoolName || '',
      schoolCode: school?.code || '',
      organizationName: tenant?.name || school?.tenantName || '',
    }
  },

  async completePasswordSetup(rawToken: string, newPassword: string) {
    const token = String(rawToken || '').trim()
    if (!token) throw new AppError(400, 'Setup link is missing', 'INVALID_TOKEN')

    const tokenHash = hashOneTimeToken(token)
    const nowIso = new Date().toISOString()
    const user = await User.findOne({
      $or: [{ invitationTokenHash: tokenHash }, { passwordResetTokenHash: tokenHash }],
    }).select('+passwordHash +invitationTokenHash +passwordResetTokenHash')

    if (!user) {
      throw new AppError(400, 'This password link is invalid or has already been used.', 'TOKEN_INVALID')
    }

    const isInvite = user.invitationTokenHash === tokenHash
    const expiresAt = isInvite ? user.invitationTokenExpiresAt : user.passwordResetExpiresAt
    if (!expiresAt || expiresAt < nowIso) {
      throw new AppError(400, 'This password link has expired. Request a new invitation or password reset.', 'TOKEN_EXPIRED')
    }

    if (!user.isActive) {
      throw new AppError(403, 'This account has been deactivated.', 'ACCOUNT_INACTIVE')
    }

    const school = await assertUserScopeIsActive(user)

    user.passwordHash = await hashPassword(newPassword)
    user.mustChangePassword = false
    user.passwordSetupRequired = false
    user.invitationStatus = 'accepted'
    user.invitationTokenHash = undefined
    user.invitationTokenExpiresAt = undefined
    user.passwordResetTokenHash = undefined
    user.passwordResetExpiresAt = undefined
    user.tokenVersion = (user.tokenVersion ?? 0) + 1
    user.updatedAt = nowIso
    await user.save()

    await revokeAllRefreshTokens(user.id)

    if (school && (isInvite || school.invitationStatus === 'pending' || school.invitationStatus === 'sent')) {
      await Promise.all([
        SchoolModel.updateOne(
          { id: school.id },
          { $set: { invitationStatus: 'accepted', updatedAt: nowIso } },
        ),
        TenantModel.updateOne(
          { id: school.tenantId, adminUserId: user.id },
          { $set: { invitationStatus: 'accepted', updatedAt: nowIso } },
        ),
      ])
      await invalidateSuperAdminCaches()
    }

    return {
      email: user.email,
      schoolCode: school?.code || '',
      schoolName: school?.name || user.schoolName || '',
    }
  },

  async requestPasswordReset(emailRaw: string, schoolCodeRaw?: string) {
    const email = emailRaw.trim().toLowerCase()
    const genericMsg = 'If an eligible account matches those details, a password reset link has been sent.'

    const user = await User.findOne({ email })
    if (!user || !user.isActive) {
      return { sent: true, message: genericMsg }
    }

    if (user.role !== 'super_admin') {
      if (schoolCodeRaw?.trim()) {
        const expectedCode = normalizeSchoolCode(schoolCodeRaw)
        const school = await SchoolModel.findOne({ code: expectedCode }).lean()
        if (!school || school.id !== user.schoolId || school.status !== 'active') {
          return { sent: true, message: genericMsg }
        }
      }
      const school = user.schoolId ? await SchoolModel.findOne({ id: user.schoolId }).lean() : null
      const tenant = user.tenantId ? await TenantModel.findOne({ id: user.tenantId }).lean() : null
      if (!school || school.status !== 'active' || !tenant || tenant.isActive === false) {
        return { sent: true, message: genericMsg }
      }
    }

    const rawToken = randomBytes(32).toString('hex')
    const resetHash = hashOneTimeToken(rawToken)
    const expiresAt = new Date(Date.now() + RESET_TTL_MS).toISOString()
    await User.updateOne(
      { id: user.id },
      {
        $set: {
          passwordResetTokenHash: resetHash,
          passwordResetExpiresAt: expiresAt,
          updatedAt: new Date().toISOString(),
        },
      },
    )

    const baseUrl = env.FRONTEND_URL.replace(/\/$/, '')
    const resetUrl = `${baseUrl}/set-password?token=${encodeURIComponent(rawToken)}`
    const html = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;">
        <h2 style="color:#082b4c;">Reset Your ${escapeHtml(BRAND_NAME)} Password</h2>
        <p>Hello ${escapeHtml(user.firstName || 'User')},</p>
        <p>We received a request to reset the password for <strong>${escapeHtml(user.email)}</strong>.</p>
        <p style="margin:24px 0;">
          <a href="${escapeHtml(resetUrl)}" style="background:#008c95;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:700;">
            Reset Password
          </a>
        </p>
        <p style="font-size:12px;color:#52677d;">This link expires in 1 hour and can be used once.</p>
      </div>
    `
    try {
      await sendSystemEmail({
        tenantId: user.tenantId,
        to: user.email,
        subject: `Reset your ${BRAND_NAME} password`,
        html,
        text: `Reset your ${BRAND_NAME} password using this link (expires in 1 hour): ${resetUrl}`,
      })
    } catch (err) {
      logger.warn('Forgot-password email delivery skipped/failed', {
        email: user.email,
        error: err instanceof Error ? err.message : String(err),
        ...(env.NODE_ENV !== 'production' ? { devResetUrl: resetUrl } : {}),
      })
    }

    return {
      sent: true,
      message: genericMsg,
      ...(env.NODE_ENV !== 'production' ? { devResetUrl: resetUrl } : {}),
    }
  },

  async refresh(refreshToken: string) {
    const payload = verifyRefreshToken(refreshToken)
    const valid = await isRefreshTokenValid(payload.sub, payload.jti)
    if (!valid) throw new AppError(401, 'Refresh token revoked')

    const user = await User.findOne({ id: payload.sub })
    if (!user || !user.isActive) throw new AppError(401, 'User not found or inactive')

    if ((user.tokenVersion ?? 0) !== (payload.tv ?? 0)) {
      throw new AppError(401, 'Session has been invalidated. Please sign in again.', 'SESSION_REVOKED')
    }

    const school = await assertUserScopeIsActive(user)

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
      ...(user.isDemo
        ? {
            demo: true,
            demoSourceSchoolId: user.demoSourceSchoolId || school?.id || fromSandboxSchoolId(user.schoolId),
          }
        : {}),
      tv: user.tokenVersion ?? 0,
    }

    const accessToken = signAccessToken(tokenPayload)
    const { token: newRefresh, jti } = signRefreshToken(tokenPayload)
    await storeRefreshToken(user.id, jti, REFRESH_TTL_SECONDS)
    const isSetupCompleted = user.isDemo ? true : await resolveSetupCompleted(user.schoolId)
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
        schoolName: school?.name ?? user.schoolName,
        schoolCode: school?.code,
        schoolSlug: school?.slug,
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
    if (user.isDemo) {
      throw new AppError(403, 'Demo sandbox accounts cannot modify passwords.', 'DEMO_ACCOUNT_RESTRICTED')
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
    user.mustChangePassword = false
    user.passwordSetupRequired = false
    user.tokenVersion = (user.tokenVersion ?? 0) + 1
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
      tv: user.tokenVersion,
    }

    const accessToken = signAccessToken(tokenPayload)
    const { token: refreshToken, jti } = signRefreshToken(tokenPayload)
    await storeRefreshToken(user.id, jti, REFRESH_TTL_SECONDS)
    const [school, role, isSetupCompleted] = await Promise.all([
      user.schoolId ? SchoolModel.findOne({ id: user.schoolId }).lean() : Promise.resolve(null),
      Role.findOne({ id: user.roleId }).lean(),
      resolveSetupCompleted(user.schoolId),
    ])

    return {
      user: sanitizeUser({
        ...user.toObject(),
        schoolName: school?.name ?? user.schoolName,
        schoolCode: school?.code,
        schoolSlug: school?.slug,
        permissions: role?.permissions ?? user.permissions,
        isSetupCompleted,
        mustChangePassword: false,
      }),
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
    if (!user || !user.isActive) throw new AppError(404, 'User not found or inactive')
    const school = await assertUserScopeIsActive(user)
    const [role, isSetupCompleted, resolvedAvatar] = await Promise.all([
      Role.findOne({ id: user.roleId }).lean(),
      user.isDemo ? Promise.resolve(true) : resolveSetupCompleted(user.schoolId),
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
      schoolName: school?.name ?? user.schoolName,
      schoolCode: school?.code,
      schoolSlug: school?.slug,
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
