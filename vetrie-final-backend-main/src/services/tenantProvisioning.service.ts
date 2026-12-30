import { createHash, randomBytes } from 'node:crypto'
import { v4 as uuidv4 } from 'uuid'
import { z } from 'zod'
import { env } from '../config/env.js'
import { BRAND_NAME } from '../constants/brand.js'
import { cacheDelPattern, kvDel } from '../config/redis.js'
import { logger } from '../config/logger.js'
import { Role } from '../models/Role.js'
import { SchoolModel, type ISchool } from '../models/School.js'
import { SchoolSetupModel } from '../models/SchoolSetup.js'
import { TenantModel, type ITenant, type InvitationDeliveryStatus } from '../models/Tenant.js'
import { User } from '../models/User.js'
import { withTimestamps } from '../models/base.js'
import { runWithOptionalTransaction } from '../utils/dbTransaction.js'
import { revokeAllRefreshTokens } from '../utils/jwt.js'
import { hashPassword } from '../utils/password.js'
import { AppError } from '../utils/response.js'
import { generateUniqueSchoolCode } from '../utils/schoolCode.js'
import { strongPasswordSchema } from '../validators/auth.js'
import { sendSystemEmail } from './mail.service.js'
import { schoolDemoService } from './schoolDemo.service.js'
import { uploadService } from './upload.service.js'

const INVITATION_TTL_MS = 48 * 60 * 60 * 1000

const DEFAULT_ADMIN_PERMISSIONS = ['*.*']

export const provisionTenantSchema = z
  .object({
    organizationName: z.string().trim().min(2, 'Organization name is required').max(140),
    schoolName: z.string().trim().min(2, 'School name is required').max(160),
    logoBase64: z.string().trim().max(8_000_000).optional(),
    bannerImageBase64: z.string().trim().max(8_000_000).optional(),
    schoolLoginEmail: z.string().trim().email('Valid School Email Address is required').max(255),
    schoolPassword: strongPasswordSchema,
    confirmSchoolPassword: z.string().min(1, 'Confirm School Password is required').max(128),
    adminName: z.string().trim().min(2, 'School Admin name is required').max(120),
    adminEmail: z.string().trim().email('Valid Admin email is required').max(255),
    adminPassword: z.string().max(128).optional(),
    temporaryPassword: z.string().max(128).optional(),
    confirmPassword: z.string().min(1, 'Confirm Admin Password is required').max(128),
    mobileNumber: z.string().trim().min(7, 'Valid mobile number is required').max(30),
    country: z.string().trim().min(2, 'Country is required').max(100),
    countryCode: z.string().trim().max(20).optional(),
    state: z.string().trim().min(1, 'State is required').max(100),
    stateCode: z.string().trim().max(20).optional(),
    city: z.string().trim().min(1, 'City is required').max(100),
    cityId: z.string().trim().max(80).optional(),
    address: z.string().trim().min(3, 'School address is required').max(400),
    pincode: z.string().trim().max(20).optional(),
    isActive: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.schoolPassword !== data.confirmSchoolPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'School passwords do not match',
        path: ['confirmSchoolPassword'],
      })
    }
    const adminPw = data.adminPassword || data.temporaryPassword || ''
    const checkAdmin = strongPasswordSchema.safeParse(adminPw)
    if (!checkAdmin.success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: checkAdmin.error.issues[0]?.message || 'Valid Admin Password is required',
        path: ['adminPassword'],
      })
    }
    if (adminPw !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Admin passwords do not match',
        path: ['confirmPassword'],
      })
    }
  })

export const updateTenantProvisionSchema = z
  .object({
    organizationName: z.string().trim().min(2, 'Organization name is required').max(140),
    schoolName: z.string().trim().min(2, 'School name is required').max(160),
    logoBase64: z.string().trim().max(8_000_000).optional(),
    removeLogo: z.boolean().optional(),
    bannerImageBase64: z.string().trim().max(8_000_000).optional(),
    removeBanner: z.boolean().optional(),
    schoolLoginEmail: z.string().trim().email('Valid School Email Address is required').max(255),
    schoolPassword: z.string().max(128).optional(),
    confirmSchoolPassword: z.string().max(128).optional(),
    adminName: z.string().trim().min(2, 'School Admin name is required').max(120),
    adminEmail: z.string().trim().email('Valid Admin email is required').max(255),
    adminPassword: z.string().max(128).optional(),
    temporaryPassword: z.string().max(128).optional(),
    confirmPassword: z.string().max(128).optional(),
    mobileNumber: z.string().trim().min(7, 'Valid mobile number is required').max(30),
    country: z.string().trim().min(2, 'Country is required').max(100),
    countryCode: z.string().trim().max(20).optional(),
    state: z.string().trim().min(1, 'State is required').max(100),
    stateCode: z.string().trim().max(20).optional(),
    city: z.string().trim().min(1, 'City is required').max(100),
    cityId: z.string().trim().max(80).optional(),
    address: z.string().trim().min(3, 'School address is required').max(400),
    pincode: z.string().trim().max(20).optional(),
    isActive: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    const sPw = data.schoolPassword ?? ''
    const sConfirm = data.confirmSchoolPassword ?? ''
    if (sPw || sConfirm) {
      const checkSchool = strongPasswordSchema.safeParse(sPw)
      if (!checkSchool.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: checkSchool.error.issues[0]?.message || 'Invalid school password',
          path: ['schoolPassword'],
        })
      }
      if (sPw !== sConfirm) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'School passwords do not match',
          path: ['confirmSchoolPassword'],
        })
      }
    }

    const pw = data.adminPassword ?? data.temporaryPassword ?? ''
    const confirm = data.confirmPassword ?? ''
    if (pw || confirm) {
      const check = strongPasswordSchema.safeParse(pw)
      if (!check.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: check.error.issues[0]?.message || 'Invalid admin password',
          path: ['adminPassword'],
        })
      }
      if (pw !== confirm) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Admin passwords do not match',
          path: ['confirmPassword'],
        })
      }
    }
  })

export const resetAdminPasswordSchema = z
  .object({
    temporaryPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirm password is required').max(128),
  })
  .refine((data) => data.temporaryPassword === data.confirmPassword, {
    message: 'Temporary passwords do not match',
    path: ['confirmPassword'],
  })

export type ProvisionTenantInput = z.infer<typeof provisionTenantSchema>

export function hashOneTimeToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex')
}

function slugify(value: string): string {
  return (
    String(value || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'org'
  )
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return { firstName: 'School', lastName: 'Admin' }
  if (parts.length === 1) return { firstName: parts[0], lastName: '' }
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') }
}

async function generateUniqueSlug(model: 'tenant' | 'school', name: string): Promise<string> {
  const base = slugify(name)
  const coll = model === 'tenant' ? TenantModel : SchoolModel
  if (!(await coll.exists({ slug: base }))) return base
  for (let i = 2; i < 200; i += 1) {
    const candidate = `${base}-${i}`
    if (!(await coll.exists({ slug: candidate }))) return candidate
  }
  return `${base}-${uuidv4().slice(0, 6)}`
}

async function ensureAdminRole() {
  let roleDoc = await Role.findOne({ $or: [{ id: 'role-admin' }, { slug: 'admin' }] }).lean()
  if (roleDoc) return roleDoc

  const now = new Date().toISOString()
  roleDoc = (
    await Role.create({
      id: 'role-admin',
      name: 'School Admin',
      slug: 'admin',
      description: 'Full access to a tenant school across academics, staff, students, setup, and reports.',
      permissions: DEFAULT_ADMIN_PERMISSIONS,
      isSystem: true,
      createdAt: now,
      updatedAt: now,
    })
  ).toObject()
  return roleDoc
}

function buildInvitationEmailHtml(params: {
  organizationName: string
  schoolName: string
  schoolCode: string
  adminName: string
  adminEmail: string
  loginUrl: string
  setupUrl: string
}): { html: string; text: string; subject: string } {
  const {
    organizationName,
    schoolName,
    schoolCode,
    adminName,
    adminEmail,
    loginUrl,
    setupUrl,
  } = params

  const subject = `Welcome to ${BRAND_NAME} — Set Up Your School Account (${schoolCode})`
  const text = [
    `Hello ${adminName},`,
    '',
    `Your school account on ${BRAND_NAME} has been created.`,
    '',
    `Organization Name: ${organizationName}`,
    `School Name: ${schoolName}`,
    `School Code: ${schoolCode}`,
    `Admin Email: ${adminEmail}`,
    `Common Login URL: ${loginUrl}`,
    '',
    `Set your password using this single-use link (expires in 48 hours):`,
    setupUrl,
    '',
    `After setting your password, sign in on the common login page using School Code "${schoolCode}" and your email "${adminEmail}".`,
  ].join('\n')

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#f4f9fc;color:#071c3d;">
      <div style="background:linear-gradient(135deg,#061d35,#082b4c 52%,#008c95);padding:24px 28px;border-radius:16px 16px 0 0;color:#ffffff;">
        <p style="margin:0;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#a7f3f7;">${escapeHtml(BRAND_NAME)}</p>
        <h1 style="margin:8px 0 0;font-size:22px;line-height:1.3;">Welcome, ${escapeHtml(adminName)}</h1>
      </div>
      <div style="background:#ffffff;padding:28px;border:1px solid #d5e5f1;border-top:none;border-radius:0 0 16px 16px;">
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#284461;">
          Your school administrator account is ready on <strong>${escapeHtml(BRAND_NAME)}</strong>. Review your school details below and create your password to get started.
        </p>
        <table style="width:100%;border-collapse:collapse;background:#f4f9fc;border:1px solid #d5e5f1;border-radius:12px;margin:0 0 20px;">
          <tr><td style="padding:10px 14px;font-size:13px;color:#52677d;border-bottom:1px solid #e4eff7;">Organization Name</td><td style="padding:10px 14px;font-size:13px;font-weight:600;border-bottom:1px solid #e4eff7;">${escapeHtml(organizationName)}</td></tr>
          <tr><td style="padding:10px 14px;font-size:13px;color:#52677d;border-bottom:1px solid #e4eff7;">School Name</td><td style="padding:10px 14px;font-size:13px;font-weight:600;border-bottom:1px solid #e4eff7;">${escapeHtml(schoolName)}</td></tr>
          <tr><td style="padding:10px 14px;font-size:13px;color:#52677d;border-bottom:1px solid #e4eff7;">School Code</td><td style="padding:10px 14px;font-size:14px;font-weight:700;color:#007d91;border-bottom:1px solid #e4eff7;">${escapeHtml(schoolCode)}</td></tr>
          <tr><td style="padding:10px 14px;font-size:13px;color:#52677d;border-bottom:1px solid #e4eff7;">Admin Email</td><td style="padding:10px 14px;font-size:13px;font-weight:600;border-bottom:1px solid #e4eff7;">${escapeHtml(adminEmail)}</td></tr>
          <tr><td style="padding:10px 14px;font-size:13px;color:#52677d;">Common Login URL</td><td style="padding:10px 14px;font-size:13px;"><a href="${escapeHtml(loginUrl)}" style="color:#007d91;">${escapeHtml(loginUrl)}</a></td></tr>
        </table>
        <div style="text-align:center;margin:24px 0;">
          <a href="${escapeHtml(setupUrl)}" style="display:inline-block;background:linear-gradient(90deg,#082b4c,#008c95);color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:13px 28px;border-radius:10px;">
            Set Password
          </a>
        </div>
        <p style="margin:0;font-size:12px;line-height:1.5;color:#647d98;">
          This secure single-use link expires in 48 hours. Once your password is set, sign in at the common login page using School Code <strong>${escapeHtml(schoolCode)}</strong>.
        </p>
      </div>
    </div>
  `
  return { html, text, subject }
}

async function deliverInvitationEmail(params: {
  tenantId: string
  schoolId: string
  userId: string
  organizationName: string
  schoolName: string
  schoolCode: string
  adminName: string
  adminEmail: string
  rawToken: string
}): Promise<{ status: InvitationDeliveryStatus; error?: string; sentAt?: string; setupUrl: string }> {
  const baseUrl = env.FRONTEND_URL.replace(/\/$/, '')
  const loginUrl = `${baseUrl}/login`
  const setupUrl = `${baseUrl}/set-password?token=${encodeURIComponent(params.rawToken)}`
  const mail = buildInvitationEmailHtml({
    organizationName: params.organizationName,
    schoolName: params.schoolName,
    schoolCode: params.schoolCode,
    adminName: params.adminName,
    adminEmail: params.adminEmail,
    loginUrl,
    setupUrl,
  })

  let status: InvitationDeliveryStatus = 'sent'
  let errorMsg: string | undefined
  let sentAt: string | undefined

  try {
    await sendSystemEmail({
      tenantId: params.tenantId,
      to: params.adminEmail,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    })
    sentAt = new Date().toISOString()
  } catch (err) {
    status = 'failed'
    errorMsg = err instanceof Error ? err.message : 'Email delivery failed'
    logger.warn('School admin invitation email delivery failed', {
      tenantId: params.tenantId,
      schoolId: params.schoolId,
      adminEmail: params.adminEmail,
      error: errorMsg,
      ...(env.NODE_ENV !== 'production' ? { devSetupUrl: setupUrl } : {}),
    })
  }

  const now = new Date().toISOString()
  await Promise.all([
    User.updateOne(
      { id: params.userId },
      {
        $set: {
          invitationStatus: status,
          invitationSentAt: sentAt,
          invitationError: errorMsg,
          updatedAt: now,
        },
      },
    ),
    SchoolModel.updateOne(
      { id: params.schoolId },
      {
        $set: {
          invitationStatus: status,
          invitationSentAt: sentAt,
          invitationError: errorMsg,
          updatedAt: now,
        },
      },
    ),
    TenantModel.updateOne(
      { id: params.tenantId },
      {
        $set: {
          invitationStatus: status,
          invitationSentAt: sentAt,
          invitationError: errorMsg,
          updatedAt: now,
        },
      },
    ),
  ])

  return { status, error: errorMsg, sentAt, setupUrl }
}

export async function invalidateSuperAdminCaches() {
  await Promise.all([
    cacheDelPattern('cache:*/super-admin/*'),
    cacheDelPattern('cache:*/tenants*'),
    cacheDelPattern('cache:*/schools*'),
  ])
}

export async function revokeScopeSessions(scope: { tenantId?: string; schoolId?: string }) {
  const filter: Record<string, unknown> = {}
  if (scope.schoolId) filter.schoolId = scope.schoolId
  else if (scope.tenantId) filter.tenantId = scope.tenantId
  else return

  const users = await User.find(filter).select('id').lean()
  const nowMs = Date.now()
  if (users.length > 0) {
    await User.updateMany(filter, {
      $inc: { tokenVersion: 1 },
      $set: {
        updatedAt: new Date(nowMs).toISOString(),
      },
    })
    await Promise.all(users.map((u) => revokeAllRefreshTokens(u.id)))
  }

  if (scope.tenantId) await kvDel(`scope:tenant:${scope.tenantId}`)
  if (scope.schoolId) await kvDel(`scope:school:${scope.schoolId}`)
}

export const tenantProvisioningService = {
  async previewSchoolCode(schoolName: string) {
    const code = await generateUniqueSchoolCode(schoolName)
    return { schoolCode: code }
  },

  async provision(rawInput: unknown) {
    const parsed = provisionTenantSchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new AppError(400, parsed.error.issues[0]?.message || 'Invalid tenant details', 'VALIDATION_ERROR')
    }
    const input = parsed.data
    const normalizedEmail = input.adminEmail.trim().toLowerCase()
    const normalizedSchoolEmail = input.schoolLoginEmail.trim().toLowerCase()
    const resolvedAdminPw = (input.adminPassword || input.temporaryPassword || '').trim()

    const [existingUser, existingSchoolLogin, duplicateSchool] = await Promise.all([
      User.exists({ email: normalizedEmail }),
      SchoolModel.exists({ schoolLoginEmail: normalizedSchoolEmail }),
      SchoolModel.exists({
        name: new RegExp(`^${escapeRegex(input.schoolName)}$`, 'i'),
        city: new RegExp(`^${escapeRegex(input.city)}$`, 'i'),
        country: new RegExp(`^${escapeRegex(input.country)}$`, 'i'),
      }),
    ])
    if (existingUser) {
      throw new AppError(409, 'A user with this Admin Email already exists', 'DUPLICATE_ADMIN_EMAIL')
    }
    if (existingSchoolLogin) {
      throw new AppError(409, 'A school with this School Email Address already exists', 'DUPLICATE_SCHOOL_LOGIN_EMAIL')
    }
    if (duplicateSchool) {
      throw new AppError(409, 'A school with this name already exists in the selected city', 'DUPLICATE_SCHOOL')
    }

    const adminRole = await ensureAdminRole()
    const [tenantSlug, schoolSlug, schoolCode] = await Promise.all([
      generateUniqueSlug('tenant', input.organizationName),
      generateUniqueSlug('school', input.schoolName),
      generateUniqueSchoolCode(input.schoolName),
    ])

    const tenantId = `ten-${uuidv4().slice(0, 8)}`
    const schoolId = `sch-${uuidv4().slice(0, 8)}`
    const userId = `usr-${uuidv4().slice(0, 8)}`
    const setupId = `setup-${uuidv4().slice(0, 8)}`

    const { firstName, lastName } = splitName(input.adminName)
    const [schoolPasswordHash, adminPasswordHash] = await Promise.all([
      hashPassword(input.schoolPassword),
      hashPassword(resolvedAdminPw),
    ])
    const now = new Date().toISOString()

    const tenantPayload: ITenant = {
      id: tenantId,
      name: input.organizationName,
      slug: tenantSlug,
      domain: `${tenantSlug}.vetrie.app`,
      contactEmail: normalizedEmail,
      contactPhone: input.mobileNumber,
      country: input.country,
      countryCode: input.countryCode,
      state: input.state,
      stateCode: input.stateCode,
      city: input.city,
      cityId: input.cityId,
      address: input.address,
      pincode: input.pincode || '',
      primarySchoolId: schoolId,
      primarySchoolCode: schoolCode,
      primarySchoolName: input.schoolName,
      adminUserId: userId,
      adminName: input.adminName,
      invitationStatus: 'accepted',
      isActive: input.isActive,
      schoolCount: 1,
      createdAt: now,
      updatedAt: now,
    }

    const schoolPayload: ISchool = {
      id: schoolId,
      tenantId,
      tenantName: input.organizationName,
      name: input.schoolName,
      slug: schoolSlug,
      code: schoolCode,
      email: normalizedSchoolEmail,
      schoolLoginEmail: normalizedSchoolEmail,
      schoolPasswordHash,
      phone: input.mobileNumber,
      address: input.address,
      city: input.city,
      state: input.state,
      country: input.country,
      countryCode: input.countryCode,
      stateCode: input.stateCode,
      cityId: input.cityId,
      pincode: input.pincode || '',
      principalName: input.adminName,
      adminUserId: userId,
      adminName: input.adminName,
      invitationStatus: 'accepted',
      status: input.isActive ? 'active' : 'inactive',
      studentCount: 0,
      staffCount: 0,
      isSetupCompleted: false,
      createdAt: now,
      updatedAt: now,
    }

    let createdTenant = false
    let createdSchool = false
    let createdUser = false
    let createdSetup = false

    try {
      await runWithOptionalTransaction(async (session) => {
        const opts = session ? { session } : undefined
        await TenantModel.create([tenantPayload], opts)
        createdTenant = true
        await SchoolModel.create([schoolPayload], opts)
        createdSchool = true
        await User.create(
          [
            {
              id: userId,
              email: normalizedEmail,
              passwordHash: adminPasswordHash,
              firstName,
              lastName,
              phone: input.mobileNumber,
              address: input.address,
              city: input.city,
              state: input.state,
              pincode: input.pincode || '',
              role: 'admin',
              roleId: adminRole.id,
              tenantId,
              schoolId,
              schoolName: input.schoolName,
              permissions: adminRole.permissions ?? DEFAULT_ADMIN_PERMISSIONS,
              isActive: input.isActive,
              mustChangePassword: true,
              passwordSetupRequired: false,
              invitationStatus: 'accepted',
              createdAt: now,
              updatedAt: now,
            },
          ],
          opts,
        )
        createdUser = true
        await SchoolSetupModel.create(
          [
            withTimestamps({
              id: setupId,
              tenantId,
              schoolId,
              status: 'not_started',
              currentStepId: 'profile',
              lastCompletedStep: 0,
              stepStatus: {},
              stepOverrides: [],
              stepDrafts: {},
            }),
          ],
          opts,
        )
        createdSetup = true
      })

      if (input.logoBase64 || input.bannerImageBase64) {
        const updateSet: Record<string, unknown> = {
          updatedAt: new Date().toISOString(),
        }
        if (input.logoBase64) {
          const uploadedLogo = await uploadService.saveBrandingAsset(schoolId, {
            imageBase64: input.logoBase64,
          })
          updateSet.logo = uploadedLogo.url
          updateSet['branding.logoUrl'] = uploadedLogo.url
        }
        if (input.bannerImageBase64) {
          const uploadedBanner = await uploadService.saveBrandingAsset(schoolId, {
            imageBase64: input.bannerImageBase64,
          })
          updateSet['branding.campusImageUrl'] = uploadedBanner.url
        }
        await SchoolModel.updateOne({ id: schoolId }, { $set: updateSet })
      }
    } catch (err) {
      // Compensation rollback when MongoDB runs without replica-set transactions
      await Promise.allSettled([
        createdSetup ? SchoolSetupModel.deleteOne({ id: setupId }) : Promise.resolve(),
        createdUser ? User.deleteOne({ id: userId }) : Promise.resolve(),
        createdSchool ? SchoolModel.deleteOne({ id: schoolId }) : Promise.resolve(),
        createdTenant ? TenantModel.deleteOne({ id: tenantId }) : Promise.resolve(),
      ])
      throw err
    }

    await invalidateSuperAdminCaches()

    const [freshTenant, freshSchool] = await Promise.all([
      TenantModel.findOne({ id: tenantId }).lean(),
      SchoolModel.findOne({ id: schoolId }).select('-schoolPasswordHash').lean(),
    ])
    const { schoolPasswordHash: _omitted, ...safeSchoolFallback } = schoolPayload

    return {
      tenant: freshTenant ?? tenantPayload,
      school: freshSchool ?? safeSchoolFallback,
      schoolCode,
      userCount: 1,
      adminUser: {
        id: userId,
        email: normalizedEmail,
        firstName,
        lastName,
        role: 'admin',
        tenantId,
        schoolId,
        mustChangePassword: true,
      },
      invitationStatus: 'accepted' as const,
      mustChangePassword: true,
    }
  },

  async updateProvisionedAccount(tenantId: string, rawInput: unknown) {
    const parsed = updateTenantProvisionSchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new AppError(400, parsed.error.issues[0]?.message || 'Invalid school account details', 'VALIDATION_ERROR')
    }
    const input = parsed.data
    const normalizedEmail = input.adminEmail.trim().toLowerCase()
    const normalizedSchoolEmail = input.schoolLoginEmail.trim().toLowerCase()

    const tenant = await TenantModel.findOne({ id: tenantId }).lean()
    if (!tenant) {
      throw new AppError(404, 'Tenant organization not found', 'NOT_FOUND')
    }

    const school =
      (tenant.primarySchoolId ? await SchoolModel.findOne({ id: tenant.primarySchoolId }).lean() : null) ??
      (await SchoolModel.findOne({ tenantId }).sort({ createdAt: 1 }).lean())

    const adminUser =
      (tenant.adminUserId ? await User.findOne({ id: tenant.adminUserId }) : null) ??
      (school?.adminUserId ? await User.findOne({ id: school.adminUserId }) : null) ??
      (school
        ? await User.findOne({ tenantId, schoolId: school.id, role: 'admin' }).sort({ createdAt: 1 })
        : null)

    const [duplicateEmail, duplicateSchoolEmail, duplicateSchool] = await Promise.all([
      User.exists({
        email: normalizedEmail,
        ...(adminUser ? { id: { $ne: adminUser.id } } : {}),
      }),
      SchoolModel.exists({
        schoolLoginEmail: normalizedSchoolEmail,
        ...(school ? { id: { $ne: school.id } } : {}),
      }),
      SchoolModel.exists({
        ...(school ? { id: { $ne: school.id } } : {}),
        name: new RegExp(`^${escapeRegex(input.schoolName)}$`, 'i'),
        city: new RegExp(`^${escapeRegex(input.city)}$`, 'i'),
        country: new RegExp(`^${escapeRegex(input.country)}$`, 'i'),
      }),
    ])

    if (duplicateEmail) {
      throw new AppError(409, 'A user with this Admin Email already exists', 'DUPLICATE_ADMIN_EMAIL')
    }
    if (duplicateSchoolEmail) {
      throw new AppError(409, 'A school with this School Email Address already exists', 'DUPLICATE_SCHOOL_LOGIN_EMAIL')
    }
    if (duplicateSchool) {
      throw new AppError(409, 'A school with this name already exists in the selected city', 'DUPLICATE_SCHOOL')
    }

    const now = new Date().toISOString()
    const { firstName, lastName } = splitName(input.adminName)

    const schoolUpdateSet: Record<string, unknown> = {
      tenantName: input.organizationName,
      name: input.schoolName,
      email: normalizedSchoolEmail,
      schoolLoginEmail: normalizedSchoolEmail,
      phone: input.mobileNumber,
      address: input.address,
      city: input.city,
      state: input.state,
      country: input.country,
      countryCode: input.countryCode,
      stateCode: input.stateCode,
      cityId: input.cityId,
      pincode: input.pincode || '',
      principalName: input.adminName,
      adminName: input.adminName,
      status: input.isActive ? 'active' : 'inactive',
      updatedAt: now,
    }
    if (input.schoolPassword?.trim()) {
      schoolUpdateSet.schoolPasswordHash = await hashPassword(input.schoolPassword.trim())
    }

    if (school) {
      if (input.logoBase64) {
        const uploadedLogo = await uploadService.saveBrandingAsset(school.id, {
          imageBase64: input.logoBase64,
        })
        schoolUpdateSet.logo = uploadedLogo.url
        schoolUpdateSet['branding.logoUrl'] = uploadedLogo.url
      } else if (input.removeLogo) {
        schoolUpdateSet.logo = ''
        schoolUpdateSet['branding.logoUrl'] = ''
      }

      if (input.bannerImageBase64) {
        const uploadedBanner = await uploadService.saveBrandingAsset(school.id, {
          imageBase64: input.bannerImageBase64,
        })
        schoolUpdateSet['branding.campusImageUrl'] = uploadedBanner.url
      } else if (input.removeBanner) {
        schoolUpdateSet['branding.campusImageUrl'] = ''
      }

      await SchoolModel.updateOne({ id: school.id }, { $set: schoolUpdateSet })
    }

    await TenantModel.updateOne(
      { id: tenantId },
      {
        $set: {
          name: input.organizationName,
          contactEmail: normalizedEmail,
          contactPhone: input.mobileNumber,
          country: input.country,
          countryCode: input.countryCode,
          state: input.state,
          stateCode: input.stateCode,
          city: input.city,
          cityId: input.cityId,
          address: input.address,
          pincode: input.pincode || '',
          primarySchoolName: input.schoolName,
          adminName: input.adminName,
          isActive: input.isActive,
          updatedAt: now,
        },
      },
    )

    if (adminUser) {
      const userUpdateSet: Record<string, unknown> = {
        email: normalizedEmail,
        firstName,
        lastName,
        phone: input.mobileNumber,
        address: input.address,
        city: input.city,
        state: input.state,
        pincode: input.pincode || '',
        schoolName: input.schoolName,
        isActive: input.isActive,
        updatedAt: now,
      }
      const incObj: Record<string, number> = {}
      const updatedAdminPw = (input.adminPassword || input.temporaryPassword || '').trim()
      if (updatedAdminPw) {
        userUpdateSet.passwordHash = await hashPassword(updatedAdminPw)
        userUpdateSet.mustChangePassword = false
        userUpdateSet.passwordSetupRequired = false
        incObj.tokenVersion = 1
      }
      await User.updateOne(
        { id: adminUser.id },
        {
          $set: userUpdateSet,
          ...(Object.keys(incObj).length > 0 ? { $inc: incObj } : {}),
        },
      )
    }

    if (school && input.schoolName !== school.name) {
      await User.updateMany(
        { tenantId, schoolId: school.id, isDemo: { $ne: true } },
        { $set: { schoolName: input.schoolName, updatedAt: now } },
      )
    }

    if (school) {
      await schoolDemoService.syncDemoSandboxBranding(school.id).catch(() => undefined)
    }

    if (!input.isActive) {
      await revokeScopeSessions({ tenantId })
    }

    await invalidateSuperAdminCaches()
    return TenantModel.findOne({ id: tenantId }).lean()
  },

  async resetAdminPassword(
    target: { tenantId?: string; schoolId?: string },
    rawInput: unknown,
  ) {
    const parsed = resetAdminPasswordSchema.safeParse(rawInput)
    if (!parsed.success) {
      throw new AppError(400, parsed.error.issues[0]?.message || 'Invalid temporary password', 'VALIDATION_ERROR')
    }

    const school = target.schoolId
      ? await SchoolModel.findOne({ id: target.schoolId }).lean()
      : target.tenantId
        ? await SchoolModel.findOne({ tenantId: target.tenantId }).sort({ createdAt: 1 }).lean()
        : null

    if (!school) {
      throw new AppError(404, 'Linked school not found for this organization')
    }

    const adminUser =
      (school.adminUserId ? await User.findOne({ id: school.adminUserId }).select('+passwordHash') : null) ??
      (await User.findOne({
        schoolId: school.id,
        tenantId: school.tenantId,
        role: 'admin',
      })
        .sort({ createdAt: 1 })
        .select('+passwordHash'))

    if (!adminUser) {
      throw new AppError(404, 'School Admin account not found for this school')
    }

    const nowMs = Date.now()
    const nowIso = new Date(nowMs).toISOString()
    adminUser.passwordHash = await hashPassword(parsed.data.temporaryPassword)
    adminUser.mustChangePassword = true
    adminUser.passwordSetupRequired = false
    adminUser.tokenVersion = (adminUser.tokenVersion ?? 0) + 1
    adminUser.updatedAt = nowIso
    await adminUser.save()

    await revokeAllRefreshTokens(adminUser.id)
    await invalidateSuperAdminCaches()

    return {
      tenantId: school.tenantId,
      schoolId: school.id,
      schoolCode: school.code,
      schoolName: school.name,
      adminEmail: adminUser.email,
      mustChangePassword: true,
    }
  },

  async resendInvitation(target: { tenantId?: string; schoolId?: string }) {
    const school = target.schoolId
      ? await SchoolModel.findOne({ id: target.schoolId }).lean()
      : target.tenantId
        ? await SchoolModel.findOne({ tenantId: target.tenantId }).sort({ createdAt: 1 }).lean()
        : null

    if (!school) {
      throw new AppError(404, 'Linked school not found for this organization')
    }

    const tenant = await TenantModel.findOne({ id: school.tenantId }).lean()
    const adminUser =
      (school.adminUserId
        ? await User.findOne({ id: school.adminUserId })
        : null) ??
      (await User.findOne({
        schoolId: school.id,
        tenantId: school.tenantId,
        role: 'admin',
      }).sort({ createdAt: 1 }))

    if (!adminUser) {
      throw new AppError(404, 'School Admin account not found for this school')
    }

    const rawToken = randomBytes(32).toString('hex')
    const invitationTokenHash = hashOneTimeToken(rawToken)
    const invitationTokenExpiresAt = new Date(Date.now() + INVITATION_TTL_MS).toISOString()

    await User.updateOne(
      { id: adminUser.id },
      {
        $set: {
          invitationTokenHash,
          invitationTokenExpiresAt,
          passwordSetupRequired: adminUser.passwordSetupRequired ?? true,
          updatedAt: new Date().toISOString(),
        },
      },
    )

    const adminFullName = `${adminUser.firstName} ${adminUser.lastName}`.trim() || school.principalName || 'School Admin'
    const delivery = await deliverInvitationEmail({
      tenantId: school.tenantId,
      schoolId: school.id,
      userId: adminUser.id,
      organizationName: tenant?.name || school.tenantName || school.name,
      schoolName: school.name,
      schoolCode: school.code,
      adminName: adminFullName,
      adminEmail: adminUser.email,
      rawToken,
    })

    await invalidateSuperAdminCaches()

    return {
      tenantId: school.tenantId,
      schoolId: school.id,
      schoolCode: school.code,
      adminEmail: adminUser.email,
      invitationStatus: delivery.status,
      invitationSentAt: delivery.sentAt,
      invitationError: delivery.error,
      ...(env.NODE_ENV !== 'production' ? { devSetupUrl: delivery.setupUrl } : {}),
    }
  },
}
