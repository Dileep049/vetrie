import type { AuthRequest } from '../middleware/auth.js'
import { MODULES } from '../constants/modules.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { Role } from '../models/Role.js'
import { User } from '../models/User.js'

export const accessControlService = {
  async getStats(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const users = await User.find(tenantFilter.tenantId ? { tenantId: tenantFilter.tenantId } : {}).lean()
    const roles = await Role.find(tenantFilter.tenantId ? { tenantId: tenantFilter.tenantId } : {}).lean()
    return {
      totalUsers: users.length,
      activeUsers: users.filter((u) => u.isActive).length,
      totalRoles: roles.length,
      customRoles: roles.filter((r) => !r.isSystem).length,
      totalPermissions: 320,
    }
  },

  listPermissions() {
    return MODULES.flatMap((module) =>
      ['create', 'read', 'update', 'delete', 'export', 'import', 'approve', 'manage'].map((action) => ({
        id: `${module}.${action}`,
        module,
        action,
        label: `${module} — ${action}`,
      })),
    )
  },
}
