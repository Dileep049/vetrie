import type { AuthRequest } from '../middleware/auth.js'
import { SetupTemplateModel } from '../models/SetupTemplate.js'
import {
  DEFAULT_SETUP_STEPS,
  SETUP_STEP_IDS,
  type SetupStepConfig,
  type SetupStepId,
} from '../constants/setupDefaults.js'
import { AppError, paginate, parseListQuery } from '../utils/response.js'
import { createEntityService } from './base/entity.service.js'
import { assertRole } from './base/schoolScope.js'

const SUPER = new Set(['super_admin'])

/** Fills in missing steps, preserves enabled/required/locked flags, and normalises order indices. */
export function normalizeSteps(input: Array<Partial<SetupStepConfig> & { id: string; stepKey?: string }>): SetupStepConfig[] {
  const byId = new Map(input.map((s) => [s.id || s.stepKey || '', s]))
  const steps: SetupStepConfig[] = SETUP_STEP_IDS.map((id) => {
    const fallback = DEFAULT_SETUP_STEPS.find((d) => d.id === id)!
    const s: Partial<SetupStepConfig> = byId.get(id) ?? {}
    return {
      id,
      enabled: s.enabled ?? fallback.enabled,
      required: s.required ?? fallback.required,
      locked: Boolean(s.locked ?? fallback.locked ?? false),
      order: s.order ?? fallback.order,
    }
  })
  steps.sort((a, b) => a.order - b.order)
  steps.forEach((s, i) => (s.order = i))
  return steps
}

/** Template steps merged with per-school overrides. */
export function resolveSteps(
  templateSteps: SetupStepConfig[] | undefined,
  overrides: Array<{ id: string; enabled?: boolean; required?: boolean; locked?: boolean; order?: number }> = [],
): SetupStepConfig[] {
  const base = templateSteps?.length ? templateSteps : DEFAULT_SETUP_STEPS
  const merged = base.map((s) => {
    const o = overrides.find((x) => x.id === s.id)
    return { ...s, ...(o ? Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) : {}) }
  }) as Array<SetupStepConfig & { id: SetupStepId }>
  return normalizeSteps(merged)
}

const base = createEntityService({
  model: SetupTemplateModel,
  resource: 'setup_templates',
  searchKeys: ['name'],
  requireTenant: false,
  cachePatterns: ['cache:*/setup-templates*', 'cache:*/school/setup*'],
})

export const setupTemplateService = {
  ...base,

  /** Platform templates plus the caller's tenant templates (super admin sees all). */
  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const { page, limit } = parseListQuery({ limit: 100, ...query })
    const filter =
      req.user?.role === 'super_admin'
        ? {}
        : { $or: [{ tenantId: { $in: [null, ''] } }, { tenantId: { $exists: false } }, { tenantId: req.user?.tenantId }] }
    const items = await SetupTemplateModel.find(filter).sort({ isDefault: -1, name: 1 }).lean()
    return paginate(items as unknown as Record<string, unknown>[], page, limit)
  },

  async getById(req: AuthRequest, id: string) {
    const doc = await SetupTemplateModel.findOne({ id }).lean()
    if (!doc) throw new AppError(404, 'Setup template not found')
    if (req.user?.role !== 'super_admin' && doc.tenantId && doc.tenantId !== req.user?.tenantId) {
      throw new AppError(404, 'Setup template not found')
    }
    return doc
  },

  async create(req: AuthRequest, body: Record<string, unknown>) {
    assertRole(req, SUPER, 'manage setup templates')
    const steps = normalizeSteps((body.steps as SetupStepConfig[]) ?? DEFAULT_SETUP_STEPS)
    const created = await base.create(req, { ...body, steps, tenantId: body.tenantId || '' })
    if (body.isDefault) await clearOtherDefaults(String((created as { id: string }).id))
    return created
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    assertRole(req, SUPER, 'manage setup templates')
    const patch = { ...body }
    if (patch.steps) patch.steps = normalizeSteps(patch.steps as SetupStepConfig[])
    const existing = await SetupTemplateModel.findOne({ id }).lean()
    if (!existing) throw new AppError(404, 'Setup template not found')
    const updated = await SetupTemplateModel.findOneAndUpdate(
      { id },
      { $set: { ...patch, updatedAt: new Date().toISOString() } },
      { new: true },
    ).lean()
    if (patch.isDefault) await clearOtherDefaults(id)
    return updated
  },

  async remove(req: AuthRequest, id: string) {
    assertRole(req, SUPER, 'manage setup templates')
    const result = await SetupTemplateModel.deleteOne({ id })
    if (result.deletedCount === 0) throw new AppError(404, 'Setup template not found')
  },

  async findDefault(tenantId?: string) {
    return (
      (tenantId && (await SetupTemplateModel.findOne({ tenantId, isDefault: true }).lean()))
      || (await SetupTemplateModel.findOne({ isDefault: true, tenantId: { $in: [null, ''] } }).lean())
      || null
    )
  },
}

async function clearOtherDefaults(id: string) {
  const doc = await SetupTemplateModel.findOne({ id }).lean()
  if (!doc) return
  await SetupTemplateModel.updateMany(
    { id: { $ne: id }, tenantId: doc.tenantId || { $in: [null, ''] }, isDefault: true },
    { $set: { isDefault: false } },
  )
}
