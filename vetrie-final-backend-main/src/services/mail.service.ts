import nodemailer from 'nodemailer'
import { TenantModel, type ITenantSmtp } from '../models/Tenant.js'
import { BRAND_NAME } from '../constants/brand.js'
import { env } from '../config/env.js'
import { AppError } from '../utils/response.js'
import { logger } from '../config/logger.js'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim())
}

/** Common host typos / aliases → correct SMTP host */
export function normalizeSmtpHost(host: string): string {
  const h = host.trim().toLowerCase()
  if (h === 'smtp.google.com' || h === 'gmail.com' || h === 'googlemail.com') {
    return 'smtp.gmail.com'
  }
  if (h === 'smtp.office365.com' || h === 'outlook.com' || h === 'hotmail.com') {
    return 'smtp.office365.com'
  }
  return host.trim()
}

export function sanitizeSmtp(smtp?: ITenantSmtp | null) {
  if (!smtp) {
    return {
      enabled: false,
      host: '',
      port: 587,
      secure: false,
      username: '',
      passwordSet: false,
      fromEmail: '',
      fromName: '',
    }
  }
  return {
    enabled: Boolean(smtp.enabled),
    host: smtp.host ?? '',
    port: smtp.port ?? 587,
    secure: Boolean(smtp.secure),
    username: smtp.username ?? '',
    passwordSet: Boolean(smtp.password),
    fromEmail: smtp.fromEmail ?? '',
    fromName: smtp.fromName ?? '',
  }
}

export function getPlatformSmtp(): ITenantSmtp | null {
  if (!env.SMTP_HOST?.trim() || !env.SMTP_USER?.trim() || !env.SMTP_PASS?.trim()) {
    return null
  }
  const fromEmail = env.SMTP_FROM_EMAIL?.trim() || env.SMTP_USER.trim()
  return {
    enabled: true,
    host: env.SMTP_HOST.trim(),
    port: Number(env.SMTP_PORT) || 587,
    secure: env.SMTP_SECURE === 'true',
    username: env.SMTP_USER.trim(),
    password: env.SMTP_PASS,
    fromEmail,
    fromName: env.SMTP_FROM_NAME?.trim() || BRAND_NAME,
  }
}

export async function getTenantSmtp(tenantId: string): Promise<ITenantSmtp | null> {
  const tenant = await TenantModel.findOne({ id: tenantId }).lean()
  return (tenant?.smtp as ITenantSmtp | undefined) ?? null
}

/**
 * Sends a transactional system email (invitations, password resets) using tenant SMTP
 * if enabled, falling back to platform SMTP env configuration when configured.
 */
export async function sendSystemEmail(options: {
  tenantId?: string
  to: string
  subject: string
  html: string
  text?: string
}) {
  const tenantSmtp = options.tenantId ? await getTenantSmtp(options.tenantId) : null
  const smtp = tenantSmtp?.enabled ? tenantSmtp : getPlatformSmtp()
  if (!smtp?.enabled) {
    throw new AppError(
      400,
      'Email transport is not configured (enable Tenant SMTP or configure platform SMTP_HOST/SMTP_USER/SMTP_PASS).',
      'SMTP_DISABLED',
    )
  }
  if (!smtp.host || !smtp.fromEmail || !smtp.username || !smtp.password) {
    throw new AppError(400, 'Incomplete SMTP configuration', 'SMTP_INCOMPLETE')
  }
  if (!isValidEmail(smtp.fromEmail)) {
    throw new AppError(400, `Invalid From email: ${smtp.fromEmail}`, 'SMTP_INVALID_FROM')
  }
  if (!isValidEmail(options.to)) {
    throw new AppError(400, `Invalid recipient email: ${options.to}`, 'SMTP_INVALID_TO')
  }

  const transporter = createTransport(smtp)
  try {
    await transporter.sendMail({
      from: smtp.fromName ? `"${smtp.fromName}" <${smtp.fromEmail}>` : smtp.fromEmail,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text,
    })
  } catch (err) {
    const detail = smtpErrorMessage(err)
    logger.error('System SMTP send failed', { err, tenantId: options.tenantId, to: options.to })
    throw new AppError(502, `Failed to send email: ${detail}`, 'SMTP_SEND_FAILED')
  }
}

function createTransport(smtp: ITenantSmtp) {
  const port = Number(smtp.port) || 587
  // Port 465 = implicit TLS; 587/25 = STARTTLS (secure must be false)
  const secure = port === 465 ? true : Boolean(smtp.secure)

  return nodemailer.createTransport({
    host: normalizeSmtpHost(smtp.host),
    port,
    secure,
    auth: {
      user: smtp.username,
      pass: smtp.password,
    },
    tls: {
      // Avoid local/dev cert chain failures blocking legitimate SMTP
      minVersion: 'TLSv1.2',
    },
    connectionTimeout: 20_000,
    greetingTimeout: 20_000,
    socketTimeout: 30_000,
  })
}

function smtpErrorMessage(err: unknown): string {
  if (!(err instanceof Error)) return 'Unknown SMTP error'
  const anyErr = err as Error & { response?: string; responseCode?: number; code?: string }
  const parts = [anyErr.message]
  if (anyErr.response) parts.push(String(anyErr.response))
  if (anyErr.code) parts.push(`(${anyErr.code})`)
  return parts.filter(Boolean).join(' — ')
}

export async function sendTenantEmail(options: {
  tenantId: string
  to: string
  subject: string
  html: string
  text?: string
}) {
  const smtp = await getTenantSmtp(options.tenantId)
  if (!smtp?.enabled) {
    throw new AppError(
      400,
      'Email sending is disabled. Open Settings → Email (SMTP), turn on “Enable email sending”, and save.',
      'SMTP_DISABLED',
    )
  }
  if (!smtp.host || !smtp.fromEmail || !smtp.username || !smtp.password) {
    throw new AppError(400, 'Incomplete SMTP settings for this tenant', 'SMTP_INCOMPLETE')
  }
  if (!isValidEmail(smtp.fromEmail)) {
    throw new AppError(
      400,
      `From email must be a full address (e.g. admissions@school.com), got “${smtp.fromEmail}”`,
      'SMTP_INVALID_FROM',
    )
  }
  if (!isValidEmail(options.to)) {
    throw new AppError(400, `Invalid recipient email: ${options.to}`, 'SMTP_INVALID_TO')
  }

  const transporter = createTransport(smtp)

  try {
    await transporter.sendMail({
      from: smtp.fromName ? `"${smtp.fromName}" <${smtp.fromEmail}>` : smtp.fromEmail,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text,
    })
  } catch (err) {
    const detail = smtpErrorMessage(err)
    logger.error('SMTP send failed', { err, tenantId: options.tenantId, to: options.to })
    throw new AppError(502, `Failed to send email: ${detail}`, 'SMTP_SEND_FAILED')
  }
}
