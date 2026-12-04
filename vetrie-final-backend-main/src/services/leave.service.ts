import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { LeaveModel, type ILeaveApprovalEntry } from '../models/Leave.js'
import { StaffModel } from '../models/Staff.js'
import { User } from '../models/User.js'
import { withTimestamps } from '../models/base.js'
import { AppError, parseListQuery, paginate, searchFilter, sortItems } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { createEntityService } from './base/entity.service.js'
import { notificationService } from './notification.service.js'
import { expandDateRange, syncAbsencesToSubstitutions } from './substitution.service.js'
import { logger } from '../config/logger.js'

const base = createEntityService({
  model: LeaveModel,
  resource: 'leaves',
  searchKeys: ['staffName', 'leaveType'],
})

function actorLabel(req: AuthRequest) {
  return req.user?.email || req.user?.sub || 'System'
}

function dayCount(start: string, end: string) {
  const a = new Date(`${start}T00:00:00.000Z`)
  const b = new Date(`${end}T00:00:00.000Z`)
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b < a) return 1
  return Math.floor((b.getTime() - a.getTime()) / 86400000) + 1
}

async function resolveStaffForUser(req: AuthRequest) {
  const tenantFilter = buildTenantFilter(req)
  const byId = await StaffModel.findOne({ id: req.user?.sub, ...tenantFilter }).lean()
  if (byId) return byId
  if (!req.user?.email) return null
  return StaffModel.findOne({ email: req.user.email, ...tenantFilter }).lean()
}

export const leaveService = {
  ...base,

  async apply(req: AuthRequest, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const self = await resolveStaffForUser(req)
    const staffId = String(body.staffId || self?.id || '').trim()
    if (!staffId) throw new AppError(400, 'Staff is required')
    const staff = await StaffModel.findOne({ id: staffId, ...tenantFilter }).lean()
    if (!staff) throw new AppError(404, 'Staff not found')

    if (req.user?.role === 'teacher' || req.user?.role === 'staff') {
      if (!self || self.id !== staffId) {
        throw new AppError(403, 'You can only apply leave for yourself')
      }
    }

    const leaveType = String(body.leaveType || 'casual')
    const startDate = String(body.startDate || '').trim()
    const endDate = String(body.endDate || body.startDate || '').trim()
    const reason = String(body.reason || '').trim()
    if (!startDate || !endDate) throw new AppError(400, 'Leave dates are required')
    if (!reason) throw new AppError(400, 'Reason is required')
    if ((leaveType === 'medical' || leaveType === 'sick') && !body.attachmentUrl) {
      throw new AppError(400, 'Supporting document is required for medical/sick leave')
    }

    const now = new Date().toISOString()
    const history: ILeaveApprovalEntry[] = [{
      id: uuidv4(),
      step: 'staff',
      action: 'submit',
      actorId: req.user?.sub,
      actorName: actorLabel(req),
      comment: reason,
      at: now,
    }]

    const doc = withTimestamps({
      id: `lv-${uuidv4().slice(0, 8)}`,
      tenantId: staff.tenantId,
      schoolId: staff.schoolId,
      staffId: staff.id,
      staffName: `${staff.firstName} ${staff.lastName || ''}`.trim(),
      leaveType,
      startDate,
      endDate,
      days: Number(body.days) || dayCount(startDate, endDate),
      reason,
      status: 'pending_manager',
      attachmentUrl: body.attachmentUrl ? String(body.attachmentUrl) : undefined,
      managerId: staff.reportingManagerId,
      managerName: staff.reportingManagerName,
      approvalHistory: history,
    })
    await LeaveModel.create(doc)

    const managers = await User.find({
      schoolId: staff.schoolId,
      role: { $in: ['hr', 'admin', 'principal', 'hod'] },
      isActive: true,
    }).select('id email role').lean()
    await notificationService.notifyUsers({
      tenantId: staff.tenantId,
      schoolId: staff.schoolId,
      settingKey: 'hrLeave',
      users: managers,
      type: 'hr_leave',
      title: 'Staff leave pending',
      message: `${doc.staffName} applied for ${leaveType} leave (${startDate} – ${endDate}).`,
      sourceType: 'staff_leave',
      sourceId: `submit:${doc.id}`,
    })

    await cacheDelPattern('cache:*/operations/leaves*')
    return doc
  },

  async applyAction(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const leave = await LeaveModel.findOne({ id, ...tenantFilter })
    if (!leave) throw new AppError(404, 'Leave request not found')

    const action = String(body.action || '')
    const comment = body.comment ? String(body.comment) : undefined
    const role = req.user?.role || ''
    const now = new Date().toISOString()
    const history = [...(leave.approvalHistory || [])]

    if (action === 'cancel') {
      const self = await resolveStaffForUser(req)
      if (self?.id !== leave.staffId && !['hr', 'admin', 'super_admin'].includes(role)) {
        throw new AppError(403, 'Only the applicant or HR can cancel')
      }
      if (!['pending_manager', 'pending', 'pending_hr'].includes(leave.status)) {
        throw new AppError(400, 'Only pending leave can be cancelled')
      }
      leave.status = 'cancelled'
      history.push({
        id: uuidv4(), step: 'staff', action: 'cancel',
        actorId: req.user?.sub, actorName: actorLabel(req), comment, at: now,
      })
    } else if (action === 'approve') {
      if (leave.status === 'pending_manager' || leave.status === 'pending') {
        if (!['hr', 'admin', 'principal', 'hod', 'super_admin'].includes(role)) {
          throw new AppError(403, 'Not allowed to approve as manager')
        }
        leave.status = 'pending_hr'
        history.push({
          id: uuidv4(), step: 'manager', action: 'approve',
          actorId: req.user?.sub, actorName: actorLabel(req), comment, at: now,
        })
      } else if (leave.status === 'pending_hr') {
        if (!['hr', 'admin', 'super_admin'].includes(role)) {
          throw new AppError(403, 'Only HR can complete leave approval')
        }
        leave.status = 'approved'
        leave.approvedBy = actorLabel(req)
        history.push({
          id: uuidv4(), step: 'hr', action: 'approve',
          actorId: req.user?.sub, actorName: actorLabel(req), comment, at: now,
        })
      } else {
        throw new AppError(400, 'Leave is not awaiting approval')
      }
    } else if (action === 'reject') {
      if (!['hr', 'admin', 'principal', 'hod', 'super_admin'].includes(role)) {
        throw new AppError(403, 'Not allowed to reject leave')
      }
      leave.status = 'rejected'
      leave.approvedBy = actorLabel(req)
      history.push({
        id: uuidv4(),
        step: leave.status === 'pending_hr' ? 'hr' : 'manager',
        action: 'reject',
        actorId: req.user?.sub, actorName: actorLabel(req), comment, at: now,
      })
    } else {
      throw new AppError(400, 'Action must be approve, reject, or cancel')
    }

    leave.approvalHistory = history
    leave.updatedAt = now
    await leave.save()
    await cacheDelPattern('cache:*/operations/leaves*')

    if (leave.status === 'approved') {
      try {
        await syncAbsencesToSubstitutions(
          { tenantId: leave.tenantId, schoolId: leave.schoolId },
          {
            teacherId: leave.staffId,
            dates: expandDateRange(leave.startDate, leave.endDate),
            source: 'leave',
            sourceRefId: leave.id,
          },
        )
      } catch (err) {
        logger.warn('Failed to sync approved leave to substitution requests', err)
      }
    }

    const staff = await StaffModel.findOne({ id: leave.staffId, ...tenantFilter }).lean()
    if (staff) {
      const users = await User.find({
        $or: [{ email: staff.email.toLowerCase() }],
        role: { $in: ['teacher', 'staff', 'hr'] },
      }).select('id email role').lean()
      if (leave.status === 'approved' || leave.status === 'rejected') {
        await notificationService.notifyUsers({
          tenantId: leave.tenantId,
          schoolId: leave.schoolId,
          settingKey: 'hrLeave',
          users,
          type: leave.status === 'approved' ? 'leave_approved' : 'leave_rejected',
          title: leave.status === 'approved' ? 'Leave approved' : 'Leave rejected',
          message: `Your ${leave.leaveType} leave (${leave.startDate} – ${leave.endDate}) was ${leave.status}.`,
          sourceType: 'staff_leave',
          sourceId: `${leave.status}:${leave.id}`,
        })
      }
    }

    return leave.toObject()
  },

  async listMine(req: AuthRequest) {
    const self = await resolveStaffForUser(req)
    if (!self) throw new AppError(404, 'Staff profile not linked')
    const tenantFilter = buildTenantFilter(req)
    const { page, limit, search, sortBy, sortOrder } = parseListQuery(req.query as Record<string, unknown>)
    let items = await LeaveModel.find({ ...tenantFilter, staffId: self.id }).lean()
    items = searchFilter(items as Record<string, unknown>[], search, ['leaveType', 'reason']) as typeof items
    items = sortItems(items as Record<string, unknown>[], sortBy || 'createdAt', (sortOrder as 'asc' | 'desc') || 'desc') as typeof items
    return paginate(items, page, limit)
  },
}
