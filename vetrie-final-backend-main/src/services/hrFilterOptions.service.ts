import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { DepartmentModel } from '../models/Department.js'
import { HrRequisitionModel } from '../models/HrRequisition.js'
import { SchoolCatalogModel } from '../models/SchoolCatalog.js'
import { StaffModel } from '../models/Staff.js'
import { filterCollator } from '../utils/fieldSearch.js'

export interface HrFilterOptions {
  departments: string[]
  designations: string[]
  employeeTypes: Array<{ value: string; label: string }>
  statuses: string[]
}

export async function getHrFilterOptions(req: AuthRequest): Promise<HrFilterOptions> {
  const tenantFilter = buildTenantFilter(req)
  const [staff, departments, catalog, requisitions] = await Promise.all([
    StaffModel.find(tenantFilter).select('department designation status staffCategory').lean(),
    DepartmentModel.find(tenantFilter).select('name active').lean(),
    SchoolCatalogModel.findOne(tenantFilter).select('departmentPresets designations').lean(),
    HrRequisitionModel.find(tenantFilter).select('department designation status employmentType').lean(),
  ])

  const deptSet = new Set<string>()
  const desigSet = new Set<string>()
  const statusSet = new Set<string>()

  for (const d of departments) {
    if (d.active !== false && d.name?.trim()) deptSet.add(d.name.trim())
  }
  for (const item of catalog?.departmentPresets ?? []) {
    if (item.active !== false && item.label?.trim()) deptSet.add(item.label.trim())
  }
  for (const item of catalog?.designations ?? []) {
    if (item.active !== false && item.label?.trim()) desigSet.add(item.label.trim())
  }
  for (const s of staff) {
    if (s.department?.trim()) deptSet.add(s.department.trim())
    if (s.designation?.trim()) desigSet.add(s.designation.trim())
    if (s.status?.trim()) statusSet.add(s.status.trim())
  }
  for (const r of requisitions) {
    if (r.department?.trim()) deptSet.add(r.department.trim())
    if (r.designation?.trim()) desigSet.add(r.designation.trim())
  }

  return {
    departments: [...deptSet].sort(filterCollator.compare),
    designations: [...desigSet].sort(filterCollator.compare),
    employeeTypes: [
      { value: 'academic', label: 'Academic / Teaching' },
      { value: 'non_academic', label: 'Non-Academic' },
    ],
    statuses: [...statusSet].sort(),
  }
}

export function matchStaffSearchFields(
  staff: Record<string, unknown>,
  searchBy: string,
  q: string,
  helpers: {
    matchesTextPartial: (val: unknown, q: string) => boolean
    matchesIdExact: (val: unknown, q: string) => boolean
    matchesSelectExact: (val: unknown, q: string) => boolean
    matchesPhone: (val: unknown, q: string) => boolean
    matchesDateExact: (val: unknown, q: string) => boolean
    matchesEmployeeType: (cat: unknown, empType: unknown, desigCat: unknown, q: string) => boolean
  },
): boolean {
  const fullName = `${String(staff.firstName ?? '')} ${String(staff.lastName ?? '')}`.trim()
  switch (searchBy) {
    case 'employeeId':
      return helpers.matchesIdExact(staff.employeeId, q)
    case 'staffName':
      return helpers.matchesTextPartial(fullName, q)
    case 'department':
      return helpers.matchesSelectExact(staff.department, q)
    case 'designation':
      return helpers.matchesSelectExact(staff.designation, q)
    case 'phone':
      return helpers.matchesPhone(staff.phone, q)
    case 'email':
      return helpers.matchesTextPartial(staff.email, q)
    case 'employeeType':
      return helpers.matchesEmployeeType(staff.staffCategory, undefined, staff.designationCategory, q)
    case 'joiningDate':
      return helpers.matchesDateExact(staff.joiningDate, q)
    case 'status':
      return helpers.matchesSelectExact(staff.status, q)
    default:
      return (
        helpers.matchesTextPartial(fullName, q) ||
        helpers.matchesTextPartial(staff.employeeId, q) ||
        helpers.matchesTextPartial(staff.department, q) ||
        helpers.matchesTextPartial(staff.designation, q) ||
        helpers.matchesPhone(staff.phone, q) ||
        helpers.matchesTextPartial(staff.email, q) ||
        helpers.matchesTextPartial(staff.staffCategory, q) ||
        String(staff.joiningDate ?? '').slice(0, 10).includes(q) ||
        helpers.matchesTextPartial(staff.status, q)
      )
  }
}
