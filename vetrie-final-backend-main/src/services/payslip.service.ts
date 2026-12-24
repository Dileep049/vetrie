import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { PayslipModel } from '../models/Payslip.js'
import { StaffModel } from '../models/Staff.js'
import { AppError, paginate, parseListQuery, sortItems } from '../utils/response.js'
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
import { createEntityService } from './base/entity.service.js'

const PAYSLIP_SEARCH_FIELDS = new Set([
  'all',
  'employeeId',
  'staffName',
  'department',
  'designation',
  'phone',
  'email',
  'employeeType',
  'joiningDate',
  'employmentStatus',
  'month',
  'paidAt',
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

const base = createEntityService({
  model: PayslipModel,
  resource: 'payslips',
  searchKeys: ['staffName', 'month'],
})

export const payslipService = {
  ...base,

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const { page, limit, search, searchBy: rawSearchBy, sortBy, sortOrder, status, extra } = parseListQuery(query)
    const tenantFilter = buildTenantFilter(req)
    if (req.user?.role !== 'super_admin' && !tenantFilter.tenantId) {
      throw new AppError(403, 'Tenant scope required')
    }

    const filter: Record<string, unknown> = { ...tenantFilter }
    if (status) filter.status = status
    if (extra.payrollRunId) filter.payrollRunId = extra.payrollRunId

    const [rawItems, staffRows] = await Promise.all([
      PayslipModel.find(filter).lean(),
      StaffModel.find(tenantFilter)
        .select('id employeeId firstName lastName department designation phone email staffCategory designationCategory joiningDate status')
        .lean(),
    ])
    const staffMap = new Map(staffRows.map((s) => [s.id, s as unknown as Record<string, unknown>]))

    let items: Record<string, unknown>[] = rawItems.map((slip) => {
      const s = staffMap.get(slip.staffId)
      return {
        ...(slip as unknown as Record<string, unknown>),
        department: s?.department,
        designation: s?.designation,
      }
    })

    if (search) {
      const q = search.toLowerCase()
      const searchBy = resolveAllowlistedSearchBy(rawSearchBy ?? query.searchBy, PAYSLIP_SEARCH_FIELDS)
      items = items.filter((item) => {
        const staffRec = staffMap.get(String(item.staffId ?? ''))
        switch (searchBy) {
          case 'employeeId':
            return (
              matchesIdExact(item.employeeId, q) ||
              (staffRec ? matchStaffSearchFields(staffRec, 'employeeId', q, FIELD_HELPERS) : false)
            )
          case 'staffName':
            return (
              matchesTextPartial(item.staffName, q) ||
              (staffRec ? matchStaffSearchFields(staffRec, 'staffName', q, FIELD_HELPERS) : false)
            )
          case 'department':
          case 'designation':
          case 'phone':
          case 'email':
          case 'employeeType':
          case 'joiningDate':
            return staffRec ? matchStaffSearchFields(staffRec, searchBy, q, FIELD_HELPERS) : false
          case 'employmentStatus':
            return staffRec ? matchStaffSearchFields(staffRec, 'status', q, FIELD_HELPERS) : false
          case 'month':
            return matchesTextPartial(item.month, q)
          case 'paidAt':
            return matchesDateExact(item.paidAt, q)
          case 'status':
            return matchesSelectExact(item.status, q)
          default:
            return (
              matchesTextPartial(item.staffName, q) ||
              matchesTextPartial(item.employeeId, q) ||
              matchesTextPartial(item.month, q) ||
              matchesTextPartial(item.status, q) ||
              (staffRec ? matchStaffSearchFields(staffRec, 'all', q, FIELD_HELPERS) : false)
            )
        }
      })
    }

    const sorted = sortItems(items, sortBy === 'employee' ? 'staffName' : sortBy, sortOrder)
    return paginate(sorted, page, limit)
  },
}
