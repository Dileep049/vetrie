import type { AuthRequest } from '../../middleware/auth.js'
import { resolveSchoolScope } from '../../middleware/tenantScope.js'
import { SchoolModel } from '../../models/School.js'
import { AppError } from '../../utils/response.js'

export interface SchoolScope {
  tenantId: string
  schoolId: string
}

/** Resolves a concrete school scope, looking up the tenant for super admins when only schoolId is given. */
export async function requireSchoolScope(req: AuthRequest): Promise<SchoolScope> {
  const scope = resolveSchoolScope(req)
  if (!scope.schoolId) throw new AppError(400, 'School scope required (schoolId)')
  if (!scope.tenantId) {
    const school = await SchoolModel.findOne({ id: scope.schoolId }).lean()
    if (!school) throw new AppError(404, 'School not found')
    scope.tenantId = school.tenantId
  }
  return { tenantId: scope.tenantId, schoolId: scope.schoolId }
}

export function assertRole(req: AuthRequest, roles: Set<string>, action = 'perform this action') {
  const role = req.user?.role
  if (!role || !roles.has(role)) throw new AppError(403, `Not allowed to ${action}`)
}
