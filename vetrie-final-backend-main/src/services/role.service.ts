import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { Role } from '../models/Role.js'
import { paginate, parseListQuery, searchFilter, sortItems } from '../utils/response.js'
import { createEntityService } from './base/entity.service.js'

const baseRoleService = createEntityService({
  model: Role as never,
  resource: 'roles',
  searchKeys: ['name', 'slug'],
})

export const roleService = {
  ...baseRoleService,

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const { page, limit, search, sortBy, sortOrder } = parseListQuery(query)
    const tenantFilter = buildTenantFilter(req)
    const filter =
      req.user?.role === 'super_admin'
        ? tenantFilter
        : {
            $or: [
              ...(tenantFilter.tenantId ? [{ tenantId: tenantFilter.tenantId }] : []),
              { isSystem: true, slug: { $ne: 'super_admin' } },
            ],
          }

    let items = (await Role.find(filter).lean()) as unknown as Record<string, unknown>[]
    // De-duplicate by slug, preferring tenant-specific role definitions over system defaults
    const bySlug = new Map<string, Record<string, unknown>>()
    for (const row of items) {
      const slug = String(row.slug || row.id)
      const prev = bySlug.get(slug)
      if (!prev || row.tenantId === tenantFilter.tenantId) {
        bySlug.set(slug, row)
      }
    }
    items = [...bySlug.values()]
    items = searchFilter(items, search, ['name', 'slug'])
    items = sortItems(items, sortBy, sortOrder as 'asc' | 'desc')
    return paginate(items, page, limit)
  },
}
