import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import {
  SchoolModel,
  type INotificationChannelFlags,
  type ISchoolNotificationSettings,
} from '../models/School.js'
import {
  NotificationModel,
  type NotificationEventType,
} from '../models/Notification.js'
import { User } from '../models/User.js'
import { AppError } from '../utils/response.js'
import { isValidEmail, sendTenantEmail } from './mail.service.js'
import { logger } from '../config/logger.js'

const DEFAULT_CHANNELS: INotificationChannelFlags = { inApp: true, email: true, sms: false }

export const DEFAULT_NOTIFICATION_SETTINGS: ISchoolNotificationSettings = {
  studentAbsent: { ...DEFAULT_CHANNELS },
  lowAttendance: { ...DEFAULT_CHANNELS },
  parentLeaveUpdates: { ...DEFAULT_CHANNELS },
  facultyReminders: { ...DEFAULT_CHANNELS },
  hrLeave: { ...DEFAULT_CHANNELS },
  hrExit: { ...DEFAULT_CHANNELS },
  hrHiring: { ...DEFAULT_CHANNELS },
  lowAttendanceThreshold: 75,
  facultyReminderHour: 10,
}

export type NotificationSettingKey =
  | 'studentAbsent'
  | 'lowAttendance'
  | 'parentLeaveUpdates'
  | 'facultyReminders'
  | 'hrLeave'
  | 'hrExit'
  | 'hrHiring'

function mergeChannel(raw?: Partial<INotificationChannelFlags> | null): INotificationChannelFlags {
  return {
    inApp: raw?.inApp !== false,
    email: raw?.email !== false,
    sms: false,
  }
}

export function resolveNotificationSettings(
  raw?: ISchoolNotificationSettings | null,
): ISchoolNotificationSettings {
  return {
    studentAbsent: mergeChannel(raw?.studentAbsent),
    lowAttendance: mergeChannel(raw?.lowAttendance),
    parentLeaveUpdates: mergeChannel(raw?.parentLeaveUpdates),
    facultyReminders: mergeChannel(raw?.facultyReminders),
    hrLeave: mergeChannel(raw?.hrLeave),
    hrExit: mergeChannel(raw?.hrExit),
    hrHiring: mergeChannel(raw?.hrHiring),
    lowAttendanceThreshold: Number(raw?.lowAttendanceThreshold) > 0
      ? Number(raw?.lowAttendanceThreshold)
      : 75,
    facultyReminderHour: Number.isFinite(Number(raw?.facultyReminderHour))
      ? Math.min(23, Math.max(0, Number(raw?.facultyReminderHour)))
      : 10,
  }
}

async function loadSchoolSettings(req: AuthRequest) {
  const schoolId = req.user?.schoolId
  if (!schoolId) throw new AppError(400, 'School context is required')
  const school = await SchoolModel.findOne({ id: schoolId }).lean()
  if (!school) throw new AppError(404, 'School not found')
  return { school, settings: resolveNotificationSettings(school.notificationSettings) }
}

async function safeSendEmail(options: Parameters<typeof sendTenantEmail>[0]) {
  try {
    await sendTenantEmail(options)
  } catch (err) {
    logger.warn('Notification email failed', { to: options.to, err })
  }
}

export const notificationService = {
  resolveNotificationSettings,

  async getSettings(req: AuthRequest) {
    const { settings } = await loadSchoolSettings(req)
    return settings
  },

  async updateSettings(req: AuthRequest, body: Record<string, unknown>) {
    const role = req.user?.role
    if (!role || !['admin', 'principal', 'super_admin'].includes(role)) {
      throw new AppError(403, 'You do not have permission to update notification settings')
    }
    const { school, settings } = await loadSchoolSettings(req)
    const next = resolveNotificationSettings({
      ...settings,
      ...(body as Partial<ISchoolNotificationSettings>),
    })
    if (body.lowAttendanceThreshold !== undefined) {
      const value = Number(body.lowAttendanceThreshold)
      if (!Number.isFinite(value) || value < 1 || value > 100) {
        throw new AppError(400, 'Low attendance threshold must be between 1 and 100')
      }
      next.lowAttendanceThreshold = value
    }
    if (body.facultyReminderHour !== undefined) {
      const value = Number(body.facultyReminderHour)
      if (!Number.isFinite(value) || value < 0 || value > 23) {
        throw new AppError(400, 'Faculty reminder hour must be between 0 and 23')
      }
      next.facultyReminderHour = value
    }
    await SchoolModel.updateOne(
      { id: school.id },
      { $set: { notificationSettings: next, updatedAt: new Date().toISOString() } },
    )
    return next
  },

  async listMine(req: AuthRequest) {
    if (!req.user) throw new AppError(401, 'Authentication required')
    const tenantFilter = buildTenantFilter(req)
    const items = await NotificationModel.find({
      ...tenantFilter,
      userId: req.user.sub,
      channel: 'in_app',
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean()
    const unreadCount = items.filter((n) => !n.readAt).length
    return { items, unreadCount }
  },

  async markRead(req: AuthRequest, id: string) {
    if (!req.user) throw new AppError(401, 'Authentication required')
    const tenantFilter = buildTenantFilter(req)
    const doc = await NotificationModel.findOne({ id, userId: req.user.sub, ...tenantFilter })
    if (!doc) throw new AppError(404, 'Notification not found')
    doc.readAt = new Date().toISOString()
    await doc.save()
    return doc.toObject()
  },

  async markAllRead(req: AuthRequest) {
    if (!req.user) throw new AppError(401, 'Authentication required')
    const tenantFilter = buildTenantFilter(req)
    await NotificationModel.updateMany(
      { ...tenantFilter, userId: req.user.sub, channel: 'in_app', readAt: { $exists: false } },
      { $set: { readAt: new Date().toISOString() } },
    )
    return this.listMine(req)
  },

  async hasAlert(params: {
    tenantId: string
    schoolId: string
    type: NotificationEventType
    sourceId: string
  }) {
    const existing = await NotificationModel.findOne({
      tenantId: params.tenantId,
      schoolId: params.schoolId,
      type: params.type,
      sourceId: params.sourceId,
    }).select('id').lean()
    return Boolean(existing)
  },

  async notifyUsers(params: {
    req?: AuthRequest
    tenantId: string
    schoolId: string
    settingKey: NotificationSettingKey
    users: Array<{ id: string; email?: string; role?: string }>
    type: NotificationEventType
    title: string
    message: string
    studentId?: string
    sourceType?: string
    sourceId?: string
  }) {
    const school = await SchoolModel.findOne({ id: params.schoolId }).lean()
    const settings = resolveNotificationSettings(school?.notificationSettings)
    const flags = settings[params.settingKey]
    const now = new Date().toISOString()

    for (const user of params.users) {
      if (!user.id) continue
      if (flags.inApp) {
        await NotificationModel.create({
          id: uuidv4(),
          tenantId: params.tenantId,
          schoolId: params.schoolId,
          userId: user.id,
          role: user.role,
          type: params.type,
          title: params.title,
          message: params.message,
          studentId: params.studentId,
          sourceType: params.sourceType,
          sourceId: params.sourceId,
          channel: 'in_app',
          createdAt: now,
          updatedAt: now,
        })
      }
      if (flags.email && user.email && isValidEmail(user.email)) {
        await safeSendEmail({
          tenantId: params.tenantId,
          to: user.email,
          subject: params.title,
          html: `<p>${params.message}</p>`,
          text: params.message,
        })
      }
    }
  },

  async findUsersByIds(ids: string[]) {
    if (!ids.length) return []
    return User.find({ id: { $in: ids } }).select('id email role').lean()
  },
}
