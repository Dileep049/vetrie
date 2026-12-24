import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { SchoolCatalogModel } from '../models/SchoolCatalog.js'
import { withTimestamps } from '../models/base.js'
import {
  CATALOG_LIST_KEYS,
  SCHOOL_MANAGE_ROLES,
  catalogForPreset,
  platformDefaultCatalog,
  type CatalogItem,
  type CatalogListKey,
} from '../constants/setupDefaults.js'
import { AppError } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { assertRole, requireSchoolScope, type SchoolScope } from './base/schoolScope.js'

async function invalidate() {
  await Promise.all([cacheDelPattern('cache:*/school/catalog*'), cacheDelPattern('cache:*/school/setup*')])
}

function stripMongo<T>(doc: T): T {
  const d = { ...(doc as Record<string, unknown>) }
  delete d._id
  return d as T
}

/** Copies the preset's defaults into the school's own catalog (no-op if one exists unless overwrite). */
export async function ensureCatalog(scope: SchoolScope, preset = 'default', overwrite = false) {
  const existing = await SchoolCatalogModel.findOne({ schoolId: scope.schoolId }).lean()
  if (existing && !overwrite) {
    if (!Array.isArray(existing.previousBoards) || existing.previousBoards.length === 0) {
      const defaults = platformDefaultCatalog().previousBoards
      const updated = await SchoolCatalogModel.findOneAndUpdate(
        { schoolId: scope.schoolId },
        { $set: { previousBoards: defaults, updatedAt: new Date().toISOString() } },
        { new: true },
      ).lean()
      await invalidate()
      return stripMongo(updated!)
    }
    return stripMongo(existing)
  }
  const lists = catalogForPreset(preset)
  if (existing) {
    const updated = await SchoolCatalogModel.findOneAndUpdate(
      { schoolId: scope.schoolId },
      { $set: { ...lists, preset, updatedAt: new Date().toISOString() } },
      { new: true },
    ).lean()
    await invalidate()
    return stripMongo(updated!)
  }
  const doc = await SchoolCatalogModel.create(
    withTimestamps({ id: `cat-${uuidv4().slice(0, 8)}`, ...scope, preset, ...lists }),
  )
  await invalidate()
  return stripMongo(doc.toObject())
}

function normalizeItems(prefix: string, raw: unknown[]): CatalogItem[] {
  const seen = new Set<string>()
  return raw.map((r, order) => {
    const item = r as Partial<CatalogItem>
    let id = item.id && !seen.has(item.id) ? item.id : `${prefix}-${uuidv4().slice(0, 6)}`
    if (seen.has(id)) id = `${prefix}-${uuidv4().slice(0, 6)}`
    seen.add(id)
    return {
      id,
      label: String(item.label ?? '').trim(),
      code: item.code ? String(item.code).trim() : undefined,
      active: item.active !== false,
      order,
      meta: item.meta,
    }
  })
}

export const schoolCatalogService = {
  async get(req: AuthRequest) {
    return ensureCatalog(await requireSchoolScope(req))
  },

  async updateList(req: AuthRequest, key: string, items: unknown[]) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'edit the catalog')
    if (!CATALOG_LIST_KEYS.includes(key as CatalogListKey)) throw new AppError(400, `Unknown catalog list: ${key}`)
    const scope = await requireSchoolScope(req)
    await ensureCatalog(scope)
    const normalized = normalizeItems(key.slice(0, 3), items)
    if (normalized.some((i) => !i.label)) throw new AppError(400, 'Every item needs a label')
    const updated = await SchoolCatalogModel.findOneAndUpdate(
      { schoolId: scope.schoolId },
      { $set: { [key]: normalized, updatedAt: new Date().toISOString() } },
      { new: true },
    ).lean()
    await invalidate()
    return stripMongo(updated!)
  },

  async reset(req: AuthRequest, preset: string, keys?: CatalogListKey[]) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'reset the catalog')
    const scope = await requireSchoolScope(req)
    if (!keys?.length) return ensureCatalog(scope, preset, true)
    await ensureCatalog(scope)
    const defaults = catalogForPreset(preset)
    const patch = Object.fromEntries(keys.map((k) => [k, defaults[k]]))
    const updated = await SchoolCatalogModel.findOneAndUpdate(
      { schoolId: scope.schoolId },
      { $set: { ...patch, updatedAt: new Date().toISOString() } },
      { new: true },
    ).lean()
    await invalidate()
    return stripMongo(updated!)
  },
}
