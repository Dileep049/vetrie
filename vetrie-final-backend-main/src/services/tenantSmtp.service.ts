import type { AuthRequest } from '../middleware/auth.js'
import { TenantModel, type ITenantSmtp } from '../models/Tenant.js'
import { BRAND_NAME } from '../constants/brand.js'
import { AppError } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import {
  sanitizeSmtp,
  sendTenantEmail,
  isValidEmail,
  normalizeSmtpHost,
} from './mail.service.js'

function resolveTenantId(req: AuthRequest): string {
  const fromUser = req.user?.tenantId
  const fromQuery = typeof req.query.tenantId === 'string' ? req.query.tenantId.trim() : undefined
  const tenantId = req.user?.role === 'super_admin' ? (fromQuery || fromUser) : fromUser
  if (!tenantId) throw new AppError(400, 'Tenant scope required')
  return tenantId
}

function assertSmtpReady(smtp: ITenantSmtp, { requireEnabled }: { requireEnabled: boolean }) {
  if (requireEnabled && !smtp.enabled) {
    throw new AppError(
      400,
      'Email sending is disabled. Turn on “Enable email sending” and save before testing.',
      'SMTP_DISABLED',
    )
  }
  if (!smtp.host?.trim()) throw new AppError(400, 'SMTP host is required', 'SMTP_INCOMPLETE')
  if (!smtp.username?.trim()) throw new AppError(400, 'SMTP username is required', 'SMTP_INCOMPLETE')
  if (!smtp.password?.trim()) throw new AppError(400, 'SMTP password is required', 'SMTP_INCOMPLETE')
  if (!smtp.fromEmail?.trim() || !isValidEmail(smtp.fromEmail)) {
    throw new AppError(
      400,
      'From email must be a valid email address (e.g. admissions@school.com)',
      'SMTP_INVALID_FROM',
    )
  }
}

export const tenantSmtpService = {
  async getSettings(req: AuthRequest) {
    const tenantId = resolveTenantId(req)
    const tenant = await TenantModel.findOne({ id: tenantId }).lean()
    if (!tenant) throw new AppError(404, 'Tenant not found')
    return sanitizeSmtp(tenant.smtp as ITenantSmtp | undefined)
  },

  async updateSettings(req: AuthRequest, body: Record<string, unknown>) {
    const tenantId = resolveTenantId(req)
    const tenant = await TenantModel.findOne({ id: tenantId })
    if (!tenant) throw new AppError(404, 'Tenant not found')

    const current = (tenant.smtp ?? {}) as Partial<ITenantSmtp>
    const nextPassword =
      typeof body.password === 'string' && body.password.trim()
        ? body.password.trim()
        : current.password ?? ''

    const port = Number(body.port ?? current.port ?? 587)
    const host = normalizeSmtpHost(String(body.host ?? current.host ?? ''))
    const fromEmail = String(body.fromEmail ?? current.fromEmail ?? '').trim()
    const enabled = Boolean(body.enabled)

    if (enabled) {
      assertSmtpReady(
        {
          enabled: true,
          host,
          port,
          secure: Boolean(body.secure ?? current.secure),
          username: String(body.username ?? current.username ?? '').trim(),
          password: nextPassword,
          fromEmail,
          fromName: String(body.fromName ?? current.fromName ?? '').trim() || undefined,
        },
        { requireEnabled: false },
      )
    } else if (fromEmail && !isValidEmail(fromEmail)) {
      throw new AppError(
        400,
        'From email must be a valid email address (e.g. admissions@school.com)',
        'SMTP_INVALID_FROM',
      )
    }

    tenant.smtp = {
      enabled,
      host,
      port: Number.isFinite(port) && port > 0 ? port : 587,
      // Port 465 requires secure; for 587 keep explicit user choice (default off)
      secure: port === 465 ? true : Boolean(body.secure ?? current.secure),
      username: String(body.username ?? current.username ?? '').trim(),
      password: nextPassword,
      fromEmail,
      fromName: String(body.fromName ?? current.fromName ?? '').trim() || undefined,
    }
    tenant.markModified('smtp')
    tenant.updatedAt = new Date().toISOString()
    await tenant.save()
    await cacheDelPattern('cache:*/smtp-settings*')
    return sanitizeSmtp(tenant.smtp)
  },

  async sendTest(req: AuthRequest, toEmail: string) {
    const tenantId = resolveTenantId(req)
    if (!toEmail || !isValidEmail(toEmail)) {
      throw new AppError(400, 'A valid test email address is required')
    }

    const tenant = await TenantModel.findOne({ id: tenantId }).lean()
    if (!tenant) throw new AppError(404, 'Tenant not found')
    const smtp = tenant.smtp as ITenantSmtp | undefined
    if (!smtp) {
      throw new AppError(400, 'Save SMTP settings before sending a test email', 'SMTP_INCOMPLETE')
    }
    assertSmtpReady(smtp, { requireEnabled: true })

    await sendTenantEmail({
      tenantId,
      to: toEmail,
      subject: `${BRAND_NAME} SMTP test`,
      html: `<p>This is a test email from your ${BRAND_NAME} tenant SMTP settings.</p>`,
      text: `This is a test email from your ${BRAND_NAME} tenant SMTP settings.`,
    })
    return { sent: true }
  },
}
