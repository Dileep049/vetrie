import { v4 as uuidv4 } from 'uuid'
import type { Model } from 'mongoose'
import type { AuthRequest } from '../../middleware/auth.js'
import { buildTenantFilter, resolveSchoolScope } from '../../middleware/tenantScope.js'
import { withTimestamps, type BaseEntity } from '../../models/base.js'
import {
  AppError,
  parseListQuery,
  paginate,
  searchFilter,
  sortItems,
} from '../../utils/response.js'
import { cacheDelPattern } from '../../config/redis.js'

export interface EntityServiceConfig {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: Model<any>
  resource: string
  searchKeys: string[]
  requireTenant?: boolean
  cachePatterns?: string[]
  beforeCreate?: (data: Record<string, unknown>, req: AuthRequest) => Record<string, unknown>
  beforeUpdate?: (data: Record<string, unknown>, req: AuthRequest) => Record<string, unknown>
}

export type EntityService = ReturnType<typeof createEntityService>

export function createEntityService(config: EntityServiceConfig) {
  const {
    model,
    resource,
    searchKeys,
    requireTenant = true,
    cachePatterns = [`cache:*/${resource}*`],
    beforeCreate,
    beforeUpdate,
  } = config

  async function invalidateCache() {
    await Promise.all(cachePatterns.map((pattern) => cacheDelPattern(pattern)))
  }

  return {
    model,
    resource,
    searchKeys,
    requireTenant,
    beforeCreate,
    beforeUpdate,

    async list(req: AuthRequest, query: Record<string, unknown> = {}) {
      const { page, limit, search, sortBy, sortOrder, status, extra } = parseListQuery(query)
      const tenantFilter = buildTenantFilter(req)

      if (requireTenant && req.user?.role !== 'super_admin' && !tenantFilter.tenantId) {
        throw new AppError(403, 'Tenant scope required')
      }

      const filter: Record<string, unknown> = { ...tenantFilter }
      if (status) filter.status = status
      Object.assign(filter, extra)

      let items = (await model.find(filter).lean()) as unknown as Record<string, unknown>[]
      items = searchFilter(items, search, searchKeys)
      items = sortItems(items, sortBy, sortOrder as 'asc' | 'desc')
      return paginate(items, page, limit)
    },

    async getById(req: AuthRequest, id: string) {
      const tenantFilter = buildTenantFilter(req)
      const doc = await model.findOne({ id, ...tenantFilter }).lean()
      if (!doc) throw new AppError(404, `${resource} not found`)
      return doc as unknown as Record<string, unknown>
    },

    async create(req: AuthRequest, body: Record<string, unknown>) {
      const scope = resolveSchoolScope(req)
      let data: Record<string, unknown> = { ...body }

      if (!data.id) data.id = `${resource.slice(0, 3)}-${uuidv4().slice(0, 8)}`
      if (scope.tenantId) data.tenantId = scope.tenantId
      if (scope.schoolId) data.schoolId = scope.schoolId
      if (beforeCreate) data = beforeCreate(data, req)

      const payload = withTimestamps(data)
      const doc = await model.create(payload)
      await invalidateCache()
      return doc.toObject()
    },

    async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
      const tenantFilter = buildTenantFilter(req)
      const existing = await model.findOne({ id, ...tenantFilter }).lean()
      if (!existing) throw new AppError(404, `${resource} not found`)

      let data: Record<string, unknown> = { ...body }
      delete data.id
      delete data._id
      if (beforeUpdate) data = beforeUpdate(data, req)

      const payload = withTimestamps(
        { ...(existing as Record<string, unknown>), ...data },
        existing as unknown as BaseEntity,
      ) as Record<string, unknown>
      delete payload._id

      const updated = await model
        .findOneAndUpdate({ id, ...tenantFilter }, { $set: payload }, { new: true })
        .lean()

      await invalidateCache()
      await cacheDelPattern('cache:*/school/*')
      return updated
    },

    async remove(req: AuthRequest, id: string) {
      const tenantFilter = buildTenantFilter(req)
      const result = await model.deleteOne({ id, ...tenantFilter })
      if (result.deletedCount === 0) throw new AppError(404, `${resource} not found`)
      await invalidateCache()
    },
  }
}
