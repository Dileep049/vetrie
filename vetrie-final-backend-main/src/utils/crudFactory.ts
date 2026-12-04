import { Router, type Request, type Response, type NextFunction } from 'express'
import { v4 as uuidv4 } from 'uuid'
import type { Model } from 'mongoose'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import {
  sendSuccess,
  AppError,
  parseListQuery,
  paginate,
  searchFilter,
  sortItems,
} from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { withTimestamps, type BaseEntity } from '../models/base.js'

/** Minimal shape for generic CRUD — explicit per-entity models satisfy this at runtime */
export type CrudEntity = Record<string, unknown> & {
  id: string
  createdAt?: string
  updatedAt?: string
  tenantId?: string
  schoolId?: string
}

export interface CrudOptions {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: Model<any>
  resource: string
  searchKeys: string[]
  requireTenant?: boolean
  beforeCreate?: (data: Record<string, unknown>, req: AuthRequest) => Record<string, unknown>
  beforeUpdate?: (data: Record<string, unknown>, req: AuthRequest) => Record<string, unknown>
}

async function invalidateResourceCache(resource: string): Promise<void> {
  await cacheDelPattern(`cache:*/${resource}*`)
}

export function createCrudRouter(options: CrudOptions): Router {
  const router = Router()
  const { model, resource, searchKeys, requireTenant = true } = options

  router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { page, limit, search, sortBy, sortOrder, status, extra } = parseListQuery(req.query)
      const tenantFilter = buildTenantFilter(req)

      if (requireTenant && req.user?.role !== 'super_admin' && !tenantFilter.tenantId) {
        throw new AppError(403, 'Tenant scope required')
      }

      const filter: Record<string, unknown> = { ...tenantFilter }
      if (status) filter.status = status
      Object.assign(filter, extra)

      let docs = await model.find(filter).lean()
      let items = docs as unknown as CrudEntity[]

      items = searchFilter(items, search, searchKeys) as CrudEntity[]
      items = sortItems(items, sortBy, sortOrder as 'asc' | 'desc') as CrudEntity[]

      sendSuccess(res, paginate(items, page, limit))
    } catch (err) {
      next(err)
    }
  })

  router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const tenantFilter = buildTenantFilter(req)
      const doc = await model.findOne({ id: req.params.id, ...tenantFilter }).lean()
      if (!doc) throw new AppError(404, `${resource} not found`)
      sendSuccess(res, doc)
    } catch (err) {
      next(err)
    }
  })

  router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const tenantFilter = buildTenantFilter(req)
      let data = { ...req.body } as Record<string, unknown>

      if (!data.id) data.id = `${resource.slice(0, 3)}-${uuidv4().slice(0, 8)}`
      if (tenantFilter.tenantId) data.tenantId = tenantFilter.tenantId
      if (tenantFilter.schoolId) data.schoolId = tenantFilter.schoolId

      if (options.beforeCreate) data = options.beforeCreate(data, req)

      const payload = withTimestamps(data) as CrudEntity
      const doc = await model.create(payload)
      await invalidateResourceCache(resource)
      sendSuccess(res, doc.toObject(), `${resource} created`, 201)
    } catch (err) {
      next(err)
    }
  })

  router.put('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const tenantFilter = buildTenantFilter(req)
      const existing = await model.findOne({ id: req.params.id, ...tenantFilter }).lean()
      if (!existing) throw new AppError(404, `${resource} not found`)

      let data = { ...req.body } as Record<string, unknown>
      delete data.id
      delete data._id
      if (options.beforeUpdate) data = options.beforeUpdate(data, req)

      // Merge into a plain object then $set — Object.assign+save on strict:false
      // documents does not mark paths dirty, so status/fields never persisted.
      const payload = withTimestamps(
        { ...(existing as Record<string, unknown>), ...data },
        existing as unknown as BaseEntity,
      ) as Record<string, unknown>
      delete payload._id

      const updated = await model.findOneAndUpdate(
        { id: req.params.id, ...tenantFilter },
        { $set: payload },
        { new: true },
      ).lean()

      await invalidateResourceCache(resource)
      await cacheDelPattern('cache:*/school/*')
      sendSuccess(res, updated, `${resource} updated`)
    } catch (err) {
      next(err)
    }
  })

  router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const tenantFilter = buildTenantFilter(req)
      const result = await model.deleteOne({ id: req.params.id, ...tenantFilter })
      if (result.deletedCount === 0) throw new AppError(404, `${resource} not found`)
      await invalidateResourceCache(resource)
      sendSuccess(res, null, `${resource} deleted`)
    } catch (err) {
      next(err)
    }
  })

  return router
}

export function mountCrud(
  router: Router,
  path: string,
  options: CrudOptions,
): void {
  router.use(path, createCrudRouter(options))
}
