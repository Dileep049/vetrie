import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { PayrollRunModel } from '../models/PayrollRun.js'
import { PayslipModel } from '../models/Payslip.js'
import { StaffModel } from '../models/Staff.js'
import { LeaveModel } from '../models/Leave.js'
import { StaffAttendanceModel } from '../models/StaffAttendance.js'
import { User } from '../models/User.js'
import { withTimestamps } from '../models/base.js'
import { AppError, paginate, parseListQuery, sortItems } from '../utils/response.js'
import {
  matchesDateExact,
  matchesSelectExact,
  matchesTextPartial,
  resolveAllowlistedSearchBy,
} from '../utils/fieldSearch.js'
import { createEntityService } from './base/entity.service.js'
import { notificationService } from './notification.service.js'

const base = createEntityService({
  model: PayrollRunModel,
  resource: 'payroll_runs',
  searchKeys: ['title', 'month', 'label'],
})

function monthRange(month: string) {
  // month format YYYY-MM
  const start = `${month}-01`
  const [y, m] = month.split('-').map(Number)
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const end = `${month}-${String(lastDay).padStart(2, '0')}`
  return { start, end }
}

const PAYROLL_RUN_SEARCH_FIELDS = new Set(['all', 'label', 'month', 'processedAt', 'status'])

export const payrollRunService = {
  ...base,

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const { page, limit, search, searchBy: rawSearchBy, sortBy, sortOrder, status } = parseListQuery(query)
    const tenantFilter = buildTenantFilter(req)
    if (req.user?.role !== 'super_admin' && !tenantFilter.tenantId) {
      throw new AppError(403, 'Tenant scope required')
    }

    const filter: Record<string, unknown> = { ...tenantFilter }
    if (status) filter.status = status

    let items = (await PayrollRunModel.find(filter).lean()) as unknown as Record<string, unknown>[]
    if (search) {
      const q = search.toLowerCase()
      const searchBy = resolveAllowlistedSearchBy(rawSearchBy ?? query.searchBy, PAYROLL_RUN_SEARCH_FIELDS)
      items = items.filter((run) => {
        switch (searchBy) {
          case 'label':
            return matchesTextPartial(run.label, q) || matchesTextPartial(run.title, q)
          case 'month':
            return matchesTextPartial(run.month, q)
          case 'processedAt':
            return matchesDateExact(run.processedAt, q)
          case 'status':
            return matchesSelectExact(run.status, q)
          default:
            return (
              matchesTextPartial(run.label, q) ||
              matchesTextPartial(run.title, q) ||
              matchesTextPartial(run.month, q) ||
              matchesTextPartial(run.status, q)
            )
        }
      })
    }

    const sorted = sortItems(items, sortBy, sortOrder)
    return paginate(sorted, page, limit)
  },

  async process(req: AuthRequest, id: string) {
    const tenantFilter = buildTenantFilter(req)
    const run = await PayrollRunModel.findOne({ id, ...tenantFilter })
    if (!run) throw new AppError(404, 'Payroll run not found')

    const month = run.month
    const { start, end } = monthRange(month)
    const staff = await StaffModel.find({ ...tenantFilter, status: 'active' }).lean()

    let totalAmount = 0
    const slips = []

    for (const member of staff) {
      const monthlyCtc = Number(member.currentCtc || 0) / 12
      const basicSalary = Math.round(monthlyCtc * 0.6) || 0
      const allowances = Math.round(monthlyCtc * 0.4) || 0

      const unpaidLeaves = await LeaveModel.find({
        ...tenantFilter,
        staffId: member.id,
        leaveType: 'unpaid',
        status: 'approved',
        startDate: { $lte: end },
        endDate: { $gte: start },
      }).lean()

      const unpaidDays = unpaidLeaves.reduce((sum, leave) => sum + (Number(leave.days) || 0), 0)
      const absences = await StaffAttendanceModel.countDocuments({
        ...tenantFilter,
        staffId: member.id,
        status: 'absent',
        date: { $gte: start, $lte: end },
      })

      const workingDays = 26
      const dayRate = monthlyCtc > 0 ? monthlyCtc / workingDays : 0
      const deductions = Math.round(dayRate * (unpaidDays + absences))
      const netSalary = Math.max(0, Math.round(basicSalary + allowances - deductions))
      totalAmount += netSalary

      const existing = await PayslipModel.findOne({
        ...tenantFilter,
        payrollRunId: run.id,
        staffId: member.id,
      })

      const slip = withTimestamps(
        {
          id: existing?.id ?? `ps-${uuidv4().slice(0, 8)}`,
          tenantId: member.tenantId,
          schoolId: member.schoolId,
          payrollRunId: run.id,
          staffId: member.id,
          staffName: `${member.firstName} ${member.lastName || ''}`.trim(),
          employeeId: member.employeeId,
          month,
          basicSalary,
          allowances,
          deductions,
          netSalary,
          status: 'generated',
        },
        existing?.toObject(),
      )

      if (existing) await PayslipModel.updateOne({ id: existing.id }, { $set: slip })
      else await PayslipModel.create(slip)
      slips.push(slip)
    }

    run.status = 'processed'
    run.employeeCount = staff.length
    run.totalAmount = totalAmount
    run.processedAt = new Date().toISOString()
    run.updatedAt = new Date().toISOString()
    await run.save()

    const hrUsers = await User.find({
      schoolId: run.schoolId,
      role: { $in: ['hr', 'admin', 'accounts'] },
      isActive: true,
    }).select('id email role').lean()
    await notificationService.notifyUsers({
      tenantId: String(run.tenantId),
      schoolId: String(run.schoolId),
      settingKey: 'hrHiring',
      users: hrUsers,
      type: 'hr_payroll',
      title: 'Payroll processed',
      message: `Payroll for ${run.label || run.month} processed for ${staff.length} staff.`,
      sourceType: 'payroll_run',
      sourceId: `processed:${run.id}`,
    })

    return { ...run.toObject(), payslips: slips }
  },

  async markPaid(req: AuthRequest, id: string) {
    const tenantFilter = buildTenantFilter(req)
    const run = await PayrollRunModel.findOne({ id, ...tenantFilter })
    if (!run) throw new AppError(404, 'Payroll run not found')
    run.status = 'paid'
    run.updatedAt = new Date().toISOString()
    await run.save()
    await PayslipModel.updateMany(
      { payrollRunId: id, ...tenantFilter },
      { $set: { status: 'paid', paidAt: new Date().toISOString() } },
    )
    return run.toObject()
  },
}
