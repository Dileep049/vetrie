import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { User } from '../models/User.js'
import { Role } from '../models/Role.js'
import { withTimestamps } from '../models/base.js'
import { AppError, parseListQuery, paginate, searchFilter, sortItems } from '../utils/response.js'
import { hashPassword } from '../utils/password.js'
import { cacheDelPattern } from '../config/redis.js'

function sanitizeUser(doc: Record<string, unknown> | object) {
  const { passwordHash, ...rest } = doc as Record<string, unknown>
  return rest
}

async function resolveRoleFields(roleId: unknown, fallbackRole?: unknown, fallbackPermissions?: unknown) {
  if (typeof roleId === 'string' && roleId.trim()) {
    const roleDoc = await Role.findOne({ id: roleId }).lean()
    if (roleDoc) {
      return {
        roleId: roleDoc.id,
        role: String(roleDoc.slug || fallbackRole || 'staff'),
        permissions: Array.isArray(roleDoc.permissions) ? roleDoc.permissions : [],
      }
    }
  }
  return {
    roleId: typeof roleId === 'string' ? roleId : undefined,
    role: typeof fallbackRole === 'string' ? fallbackRole : 'staff',
    permissions: Array.isArray(fallbackPermissions) ? fallbackPermissions : [],
  }
}

export const userService = {
  async list(req: AuthRequest, query: Record<string, unknown>) {
    const { page, limit, search, sortBy, sortOrder } = parseListQuery(query)
    const tenantFilter = buildTenantFilter(req)
    const filter = tenantFilter.tenantId ? { tenantId: tenantFilter.tenantId } : {}
    let items = await User.find(filter).select('-passwordHash').lean()
    items = searchFilter(items as Record<string, unknown>[], search, ['email', 'firstName', 'lastName']) as typeof items
    items = sortItems(items as Record<string, unknown>[], sortBy, sortOrder as 'asc' | 'desc') as typeof items
    return paginate(items, page, limit)
  },

  async create(req: AuthRequest, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const { password, ...rest } = body
    if (!password) throw new AppError(400, 'Password is required')

    const roleFields = await resolveRoleFields(rest.roleId, rest.role, rest.permissions)

    const data = withTimestamps({
      id: rest.id ?? `usr-${uuidv4().slice(0, 8)}`,
      ...rest,
      ...roleFields,
      email: String(rest.email).toLowerCase(),
      passwordHash: await hashPassword(String(password)),
      isActive: rest.isActive ?? true,
      tenantId: tenantFilter.tenantId ?? rest.tenantId,
      schoolId: tenantFilter.schoolId ?? rest.schoolId,
    })

    const doc = await User.create(data)
    await cacheDelPattern('cache:*/users*')
    return sanitizeUser(doc.toObject())
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const filter: Record<string, unknown> = { id }
    if (tenantFilter.tenantId) filter.tenantId = tenantFilter.tenantId

    const existing = await User.findOne(filter)
    if (!existing) throw new AppError(404, 'User not found')

    const { password, passwordHash, ...rest } = body
    const roleFields = rest.roleId
      ? await resolveRoleFields(rest.roleId, rest.role, rest.permissions)
      : null

    Object.assign(
      existing,
      withTimestamps(
        {
          ...rest,
          ...(roleFields ?? {}),
        },
        existing.toObject(),
      ),
    )
    if (password) existing.passwordHash = await hashPassword(String(password))
    await existing.save()
    await cacheDelPattern('cache:*/users*')
    return sanitizeUser(existing.toObject())
  },

  async remove(req: AuthRequest, id: string) {
    const tenantFilter = buildTenantFilter(req)
    const filter: Record<string, unknown> = { id }
    if (tenantFilter.tenantId) filter.tenantId = tenantFilter.tenantId
    const result = await User.deleteOne(filter)
    if (result.deletedCount === 0) throw new AppError(404, 'User not found')
    await cacheDelPattern('cache:*/users*')
  },
}
