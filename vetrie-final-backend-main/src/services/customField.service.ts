import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import {
  CustomFieldDefinitionModel,
  CUSTOM_FIELD_ENTITIES,
  CUSTOM_FIELD_TYPES,
  type CustomFieldEntity,
} from '../models/CustomFieldDefinition.js'
import { SCHOOL_MANAGE_ROLES } from '../constants/setupDefaults.js'
import { AppError } from '../utils/response.js'
import { createEntityService } from './base/entity.service.js'
import { assertRole } from './base/schoolScope.js'

const base = createEntityService({
  model: CustomFieldDefinitionModel,
  resource: 'custom_fields',
  searchKeys: ['label', 'key', 'entity'],
  cachePatterns: ['cache:*/school/custom-fields*'],
  beforeCreate: normalizeDefinition,
  beforeUpdate: normalizeDefinition,
})

function normalizeDefinition(data: Record<string, unknown>) {
  if (data.entity !== undefined && !CUSTOM_FIELD_ENTITIES.includes(data.entity as CustomFieldEntity)) {
    throw new AppError(400, `Unknown custom field entity: ${String(data.entity)}`)
  }
  if (data.type !== undefined && !CUSTOM_FIELD_TYPES.includes(data.type as never)) {
    throw new AppError(400, `Unknown custom field type: ${String(data.type)}`)
  }
  if (data.label !== undefined) data.label = String(data.label).trim()
  if (data.key !== undefined || data.label !== undefined) {
    const raw = String(data.key || data.label || '').trim()
    data.key = raw.replace(/[^a-zA-Z0-9]+(.)?/g, (_m, c: string | undefined) => (c ? c.toUpperCase() : ''))
      .replace(/^./, (c) => c.toLowerCase())
    if (!data.key) throw new AppError(400, 'Custom field key is required')
  }
  if (data.options !== undefined) {
    data.options = (Array.isArray(data.options) ? data.options : [])
      .map((o) => String(o).trim())
      .filter(Boolean)
  }
  return data
}

function coerce(type: string, value: unknown, options: string[], label: string): unknown {
  if (value === undefined || value === null || value === '') return undefined
  switch (type) {
    case 'number': {
      const n = Number(value)
      if (Number.isNaN(n)) throw new AppError(400, `${label} must be a number`)
      return n
    }
    case 'boolean':
      return value === true || value === 'true'
    case 'date': {
      const s = String(value)
      if (Number.isNaN(Date.parse(s))) throw new AppError(400, `${label} must be a date`)
      return s
    }
    case 'select': {
      const s = String(value)
      if (options.length && !options.includes(s)) throw new AppError(400, `${label}: invalid option`)
      return s
    }
    case 'multiselect': {
      const arr = (Array.isArray(value) ? value : [value]).map(String)
      if (options.length && arr.some((v) => !options.includes(v))) {
        throw new AppError(400, `${label}: invalid option`)
      }
      return arr
    }
    default:
      return String(value)
  }
}

/** Validates and coerces custom field values against the school's active definitions; unknown keys are dropped. */
export async function validateCustomFields(
  req: AuthRequest,
  entity: CustomFieldEntity,
  values: unknown,
  schoolScope?: { tenantId?: string; schoolId?: string },
): Promise<Record<string, unknown>> {
  const filter = schoolScope?.schoolId ? { schoolId: schoolScope.schoolId } : buildTenantFilter(req)
  const defs = await CustomFieldDefinitionModel.find({ ...filter, entity, active: true }).lean()
  const input = (values && typeof values === 'object' ? values : {}) as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const def of defs) {
    const v = coerce(def.type, input[def.key], def.options || [], def.label)
    const empty = v === undefined || (Array.isArray(v) && v.length === 0)
    if (def.required && empty) throw new AppError(400, `${def.label} is required`)
    if (!empty) out[def.key] = v
  }
  return out
}

export const customFieldService = {
  ...base,
  async create(req: AuthRequest, body: Record<string, unknown>) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'manage custom fields')
    return base.create(req, body)
  },
  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'manage custom fields')
    return base.update(req, id, body)
  },
  async remove(req: AuthRequest, id: string) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'manage custom fields')
    return base.remove(req, id)
  },
}
