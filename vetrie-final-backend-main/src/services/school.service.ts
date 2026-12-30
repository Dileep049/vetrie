import type { AuthRequest } from '../middleware/auth.js'
import { SchoolModel } from '../models/School.js'
import { TenantModel } from '../models/Tenant.js'
import { User } from '../models/User.js'
import { AppError } from '../utils/response.js'
import { generateUniqueSchoolCode, normalizeSchoolCode } from '../utils/schoolCode.js'
import { createEntityService } from './base/entity.service.js'
import {
  invalidateSuperAdminCaches,
  revokeScopeSessions,
} from './tenantProvisioning.service.js'

const baseSchoolService = createEntityService({
  model: SchoolModel,
  resource: 'schools',
  searchKeys: ['name', 'code', 'city', 'state', 'tenantName'],
  requireTenant: false,
})

function slugifySchool(value: string): string {
  return (
    String(value || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'school'
  )
}

async function syncTenantSchoolCount(tenantId?: string) {
  if (!tenantId) return
  const count = await SchoolModel.countDocuments({ tenantId, isDemoSandbox: { $ne: true } })
  await TenantModel.updateOne(
    { id: tenantId },
    { $set: { schoolCount: count, updatedAt: new Date().toISOString() } },
  )
}

export const schoolService = {
  ...baseSchoolService,

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const res = await baseSchoolService.list(req, query)
    const realSchools = res.data.filter((s) => (s as Record<string, unknown>).isDemoSandbox !== true)
    const schoolIds = realSchools.map((s) => String(s.id))
    const counts = schoolIds.length
      ? await User.aggregate([
          { $match: { schoolId: { $in: schoolIds }, isDemo: { $ne: true } } },
          { $group: { _id: '$schoolId', count: { $sum: 1 } } },
        ])
      : []
    const countMap = new Map(counts.map((c: { _id: string; count: number }) => [c._id, c.count]))
    return {
      ...res,
      data: realSchools.map((s) => ({
        ...s,
        userCount: countMap.get(String(s.id)) ?? 0,
      })),
      meta: {
        ...res.meta,
        total: realSchools.length,
      },
    }
  },

  async getById(req: AuthRequest, id: string) {
    const doc = await baseSchoolService.getById(req, id)
    const userCount = await User.countDocuments({ schoolId: id, isDemo: { $ne: true } })
    return { ...doc, userCount }
  },

  async create(req: AuthRequest, body: Record<string, unknown>) {
    const tenantId = String(body.tenantId || '').trim()
    if (!tenantId) throw new AppError(400, 'Tenant is required')

    const tenant = await TenantModel.findOne({ id: tenantId }).lean()
    if (!tenant) throw new AppError(404, 'Selected organization (tenant) not found')

    const name = String(body.name || '').trim()
    if (!name) throw new AppError(400, 'School name is required')

    const requestedCode = normalizeSchoolCode(typeof body.code === 'string' ? body.code : '')
    let code = requestedCode
    if (!code) {
      code = await generateUniqueSchoolCode(name)
    } else if (await SchoolModel.exists({ code })) {
      throw new AppError(409, `School code "${code}" is already in use`, 'DUPLICATE_SCHOOL_CODE')
    }

    const baseSlug = slugifySchool(String(body.slug || name))
    let slug = baseSlug
    if (await SchoolModel.exists({ slug })) {
      slug = `${baseSlug}-${Date.now().toString().slice(-4)}`
    }

    const created = await baseSchoolService.create(req, {
      ...body,
      tenantId,
      tenantName: tenant.name,
      name,
      code,
      slug,
      pincode: String(body.pincode ?? '').trim(),
      status: body.status || (tenant.isActive ? 'active' : 'inactive'),
    })

    await syncTenantSchoolCount(tenantId)
    await invalidateSuperAdminCaches()
    return created
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const existing = await SchoolModel.findOne({ id }).lean()
    if (!existing) throw new AppError(404, 'schools not found')

    const patch = { ...body }
    if (typeof patch.code === 'string') {
      const normalized = normalizeSchoolCode(patch.code)
      if (!normalized) {
        patch.code = existing.code
      } else {
        const clash = await SchoolModel.exists({ id: { $ne: id }, code: normalized })
        if (clash) {
          throw new AppError(409, `School code "${normalized}" is already in use`, 'DUPLICATE_SCHOOL_CODE')
        }
        patch.code = normalized
      }
    }

    const updated = await baseSchoolService.update(req, id, patch)

    const nextStatus = typeof patch.status === 'string' ? patch.status : existing.status
    if (nextStatus !== 'active') {
      await revokeScopeSessions({ schoolId: id })
    }

    if (typeof patch.tenantId === 'string' && patch.tenantId !== existing.tenantId) {
      await syncTenantSchoolCount(existing.tenantId)
      await syncTenantSchoolCount(patch.tenantId)
    }

    await invalidateSuperAdminCaches()
    return updated
  },

  async remove(req: AuthRequest, id: string) {
    const existing = await SchoolModel.findOne({ id }).lean()
    await revokeScopeSessions({ schoolId: id })
    await baseSchoolService.remove(req, id)
    if (existing?.tenantId) {
      await syncTenantSchoolCount(existing.tenantId)
    }
    await invalidateSuperAdminCaches()
  },
}
