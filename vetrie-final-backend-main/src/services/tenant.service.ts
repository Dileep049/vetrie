import type { AuthRequest } from '../middleware/auth.js'
import { SchoolModel } from '../models/School.js'
import { TenantModel } from '../models/Tenant.js'
import { User } from '../models/User.js'
import { createEntityService } from './base/entity.service.js'
import {
  invalidateSuperAdminCaches,
  revokeScopeSessions,
  tenantProvisioningService,
} from './tenantProvisioning.service.js'

const baseTenantService = createEntityService({
  model: TenantModel,
  resource: 'tenants',
  searchKeys: ['name', 'slug', 'contactEmail', 'primarySchoolCode', 'primarySchoolName', 'city', 'state'],
  requireTenant: false,
})

function slugifyTenant(value: string): string {
  return (
    String(value || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'org'
  )
}

async function enrichTenantsWithSchoolData(tenants: Array<Record<string, unknown>>) {
  const tenantIds = tenants.map((t) => String(t.id))
  if (tenantIds.length === 0) return tenants

  const [counts, schools] = await Promise.all([
    User.aggregate([
      { $match: { tenantId: { $in: tenantIds }, isDemo: { $ne: true } } },
      { $group: { _id: '$tenantId', count: { $sum: 1 } } },
    ]),
    SchoolModel.find({ tenantId: { $in: tenantIds }, isDemoSandbox: { $ne: true } })
      .sort({ createdAt: 1 })
      .select('id tenantId name code logo branding address city state country countryCode stateCode cityId pincode email schoolLoginEmail phone adminName')
      .lean(),
  ])

  const countMap = new Map(counts.map((c: { _id: string; count: number }) => [c._id, c.count]))
  const schoolByTenant = new Map<string, (typeof schools)[number]>()
  for (const s of schools) {
    if (!schoolByTenant.has(s.tenantId)) {
      schoolByTenant.set(s.tenantId, s)
    }
  }

  return tenants.map((t) => {
    const tid = String(t.id)
    const school = schoolByTenant.get(tid)
    const logoUrl = school?.branding?.logoUrl || school?.logo || ''
    const bannerImageUrl = school?.branding?.campusImageUrl || ''
    return {
      ...t,
      userCount: countMap.get(tid) ?? 0,
      schoolName: school?.name ?? (t.primarySchoolName as string | undefined) ?? '',
      schoolLoginEmail: school?.schoolLoginEmail ?? school?.email ?? '',
      logoUrl,
      bannerImageUrl,
      pincode: (t.pincode as string | undefined) ?? school?.pincode ?? '',
      address: (t.address as string | undefined) ?? school?.address ?? '',
      city: (t.city as string | undefined) ?? school?.city ?? '',
      cityId: (t.cityId as string | undefined) ?? school?.cityId ?? '',
      state: (t.state as string | undefined) ?? school?.state ?? '',
      stateCode: (t.stateCode as string | undefined) ?? school?.stateCode ?? '',
      country: (t.country as string | undefined) ?? school?.country ?? '',
      countryCode: (t.countryCode as string | undefined) ?? school?.countryCode ?? '',
      adminName: (t.adminName as string | undefined) ?? school?.adminName ?? '',
    }
  })
}

export const tenantService = {
  ...baseTenantService,

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const res = await baseTenantService.list(req, query)
    const realTenants = (res.data as unknown as Array<Record<string, unknown>>).filter(
      (t) => t.isDemoSandbox !== true,
    )
    const enriched = await enrichTenantsWithSchoolData(realTenants)
    return {
      ...res,
      data: enriched,
      meta: {
        ...res.meta,
        total: realTenants.length,
      },
    }
  },

  async getById(req: AuthRequest, id: string) {
    const doc = await baseTenantService.getById(req, id)
    const [enriched] = await enrichTenantsWithSchoolData([doc as unknown as Record<string, unknown>])
    return enriched as Awaited<ReturnType<typeof baseTenantService.getById>>
  },

  async create(req: AuthRequest, body: Record<string, unknown>) {
    if (typeof body.schoolName === 'string' && body.schoolName.trim()) {
      return tenantProvisioningService.provision(body)
    }

    const name = String(body.name || body.organizationName || '').trim()
    const slug = String(body.slug || slugifyTenant(name)).trim()
    const domain = body.domain ? String(body.domain).trim() : `${slug}.vetrie.app`
    const created = await baseTenantService.create(req, {
      ...body,
      name,
      slug,
      domain,
    })
    await invalidateSuperAdminCaches()
    return created
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const isFullProvisionUpdate =
      typeof body.organizationName === 'string' ||
      typeof body.schoolName === 'string' ||
      typeof body.adminEmail === 'string'

    if (isFullProvisionUpdate) {
      await tenantProvisioningService.updateProvisionedAccount(id, body)
      return (await tenantService.getById(req, id)) as Awaited<ReturnType<typeof baseTenantService.update>>
    }

    const existing = await TenantModel.findOne({ id }).lean()
    const updated = await baseTenantService.update(req, id, {
      ...body,
      ...(typeof body.organizationName === 'string' && !body.name ? { name: body.organizationName } : {}),
    })

    if (existing && body.name && String(body.name).trim() !== existing.name) {
      await SchoolModel.updateMany(
        { tenantId: id },
        { $set: { tenantName: String(body.name).trim(), updatedAt: new Date().toISOString() } },
      )
    }

    if (typeof body.isActive === 'boolean' && existing && body.isActive !== existing.isActive) {
      await SchoolModel.updateMany(
        { tenantId: id },
        {
          $set: {
            status: body.isActive ? 'active' : 'inactive',
            updatedAt: new Date().toISOString(),
          },
        },
      )
      if (!body.isActive) {
        await revokeScopeSessions({ tenantId: id })
      }
    }

    await invalidateSuperAdminCaches()
    return updated
  },

  async remove(req: AuthRequest, id: string) {
    const demoTenantId = id.startsWith('demo-') ? id : `demo-${id}`
    await Promise.all([
      revokeScopeSessions({ tenantId: id }),
      revokeScopeSessions({ tenantId: demoTenantId }),
    ])
    await baseTenantService.remove(req, id)
    await Promise.all([
      TenantModel.deleteOne({ id: demoTenantId }),
      SchoolModel.deleteMany({ $or: [{ tenantId: demoTenantId }, { parentSchoolId: id }] }),
      User.deleteMany({ tenantId: demoTenantId, isDemo: true }),
    ])
    await invalidateSuperAdminCaches()
  },
}
