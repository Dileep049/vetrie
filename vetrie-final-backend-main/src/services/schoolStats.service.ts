import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import {
  AdmissionModel,
  ParentModel,
  StaffModel,
  StudentModel,
} from '../models/index.js'

export const schoolStatsService = {
  async getStats(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const [students, staff, parents, admissions] = await Promise.all([
      StudentModel.countDocuments({ ...tenantFilter, status: 'active' }),
      StaffModel.countDocuments({ ...tenantFilter, status: 'active' }),
      ParentModel.countDocuments(tenantFilter),
      AdmissionModel.countDocuments({
        ...tenantFilter,
        status: { $in: ['pending', 'enquiry_new', 'enquiry_contacted', 'enquiry_interested'] },
      }),
    ])
    return { students, staff, parents, admissions }
  },
}
