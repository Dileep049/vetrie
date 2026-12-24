import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { StaffAttendanceModel, type StaffAttendanceStatus } from '../models/StaffAttendance.js'
import { StaffModel } from '../models/Staff.js'
import { LeaveModel } from '../models/Leave.js'
import { User } from '../models/User.js'
import { withTimestamps } from '../models/base.js'
import { AppError } from '../utils/response.js'
import {
  matchesDateExact,
  matchesEmployeeType,
  matchesIdExact,
  matchesPhone,
  matchesSelectExact,
  matchesTextPartial,
  resolveAllowlistedSearchBy,
} from '../utils/fieldSearch.js'
import { matchStaffSearchFields } from './hrFilterOptions.service.js'
import { cacheDelPattern } from '../config/redis.js'
import { notificationService } from './notification.service.js'
import { syncAbsencesToSubstitutions } from './substitution.service.js'
import { logger } from '../config/logger.js'

const STATUSES = new Set<StaffAttendanceStatus>(['present', 'absent', 'late', 'half_day', 'on_leave'])

const ATTENDANCE_SEARCH_FIELDS = new Set([
  'all',
  'employeeId',
  'staffName',
  'department',
  'designation',
  'phone',
  'email',
  'employeeType',
  'joiningDate',
  'status',
])

const FIELD_HELPERS = {
  matchesTextPartial,
  matchesIdExact,
  matchesSelectExact,
  matchesPhone,
  matchesDateExact,
  matchesEmployeeType,
}

export const staffAttendanceService = {
  async getSession(req: AuthRequest, query: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const date = String(query.date || '').trim()
    if (!date) throw new AppError(400, 'Date is required')
    const department = query.department && query.department !== 'all' ? String(query.department) : undefined
    const search = typeof query.search === 'string' ? query.search.trim() : ''
    const statusFilter = typeof query.status === 'string' && query.status !== 'all' ? query.status.trim() : ''

    const staffFilter: Record<string, unknown> = { ...tenantFilter, status: 'active' }
    if (department) staffFilter.department = department
    let staff = await StaffModel.find(staffFilter).lean()
    const records = await StaffAttendanceModel.find({
      ...tenantFilter,
      date,
      ...(department ? { department } : {}),
    }).lean()

    if (search) {
      const q = search.toLowerCase()
      const searchBy = resolveAllowlistedSearchBy(query.searchBy, ATTENDANCE_SEARCH_FIELDS)
      staff = staff.filter((member) =>
        matchStaffSearchFields(member as unknown as Record<string, unknown>, searchBy, q, FIELD_HELPERS),
      )
    }

    if (statusFilter) {
      const recMap = new Map(records.map((r) => [r.staffId, r.status]))
      staff = staff.filter((member) => (recMap.get(member.id) ?? 'present') === statusFilter)
    }

    return { staff, records }
  },

  async markSession(
    req: AuthRequest,
    body: {
      date: string
      department?: string
      records: Array<{ staffId: string; staffName?: string; employeeId?: string; status: string; remarks?: string }>
      markedBy?: string
    },
  ) {
    const tenantFilter = buildTenantFilter(req)
    const date = String(body.date || '').trim()
    if (!date) throw new AppError(400, 'Date is required')
    const department = body.department ? String(body.department) : undefined
    const markedBy = body.markedBy || req.user?.email || req.user?.sub
    const saved = []

    for (const entry of body.records || []) {
      const status = String(entry.status) as StaffAttendanceStatus
      if (!STATUSES.has(status)) throw new AppError(400, `Invalid status: ${entry.status}`)

      const onLeave = await LeaveModel.findOne({
        ...tenantFilter,
        staffId: entry.staffId,
        status: 'approved',
        startDate: { $lte: date },
        endDate: { $gte: date },
      }).select('id').lean()

      const finalStatus: StaffAttendanceStatus = onLeave ? 'on_leave' : status

      const existing = await StaffAttendanceModel.findOne({
        ...tenantFilter,
        date,
        staffId: entry.staffId,
      })

      const record = withTimestamps(
        {
          id: existing?.id ?? `satt-${uuidv4().slice(0, 8)}`,
          tenantId: tenantFilter.tenantId,
          schoolId: tenantFilter.schoolId,
          date,
          department,
          staffId: entry.staffId,
          staffName: entry.staffName || 'Staff',
          employeeId: entry.employeeId,
          status: finalStatus,
          remarks: entry.remarks || (onLeave ? 'Approved leave' : undefined),
          markedBy,
        },
        existing?.toObject(),
      )

      if (existing) await StaffAttendanceModel.updateOne({ id: existing.id }, { $set: record })
      else await StaffAttendanceModel.create(record)
      saved.push(record)

      if (finalStatus === 'absent' || finalStatus === 'half_day' || finalStatus === 'on_leave') {
        try {
          await syncAbsencesToSubstitutions(
            { tenantId: record.tenantId, schoolId: record.schoolId },
            {
              teacherId: entry.staffId,
              dates: [date],
              source: 'staff_attendance',
              sourceRefId: record.id,
            },
          )
        } catch (err) {
          logger.warn('Failed to sync staff attendance absence to substitution requests', err)
        }
      }

      if (finalStatus === 'absent' && !onLeave) {
        const staff = await StaffModel.findOne({ id: entry.staffId, ...tenantFilter }).lean()
        if (staff) {
          const sourceId = `staff-absent:${entry.staffId}:${date}`
          const already = await notificationService.hasAlert({
            tenantId: String(tenantFilter.tenantId),
            schoolId: String(tenantFilter.schoolId),
            type: 'hr_leave',
            sourceId,
          })
          if (!already) {
            const users = await User.find({
              schoolId: staff.schoolId,
              role: { $in: ['hr', 'admin', 'principal'] },
              isActive: true,
            }).select('id email role').lean()
            const selfUsers = await User.find({ email: staff.email.toLowerCase() }).select('id email role').lean()
            await notificationService.notifyUsers({
              tenantId: staff.tenantId,
              schoolId: staff.schoolId,
              settingKey: 'hrLeave',
              users: [...users, ...selfUsers],
              type: 'hr_leave',
              title: 'Staff absent',
              message: `${`${staff.firstName} ${staff.lastName || ''}`.trim()} marked absent on ${date}.`,
              sourceType: 'staff_attendance',
              sourceId,
            })
          }
        }
      }
    }

    await cacheDelPattern('cache:*/hrms/staff-attendance*')
    return saved
  },

  async summary(req: AuthRequest, query: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const staffId = String(query.staffId || '').trim()
    if (!staffId) throw new AppError(400, 'staffId is required')
    const records = await StaffAttendanceModel.find({ ...tenantFilter, staffId }).lean()
    const total = records.length
    const present = records.filter((r) => r.status === 'present' || r.status === 'late').length
    const absent = records.filter((r) => r.status === 'absent').length
    const halfDay = records.filter((r) => r.status === 'half_day').length
    const onLeave = records.filter((r) => r.status === 'on_leave').length
    return {
      staffId,
      total,
      present,
      absent,
      halfDay,
      onLeave,
      percentage: total > 0 ? Math.round((present / total) * 100) : 0,
    }
  },
}
