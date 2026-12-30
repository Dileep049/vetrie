import type { AuthRequest } from '../middleware/auth.js'
import { SchoolModel } from '../models/School.js'
import { SCHOOL_MANAGE_ROLES } from '../constants/setupDefaults.js'
import { AppError } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { assertRole, requireSchoolScope } from './base/schoolScope.js'
import { uploadService } from './upload.service.js'

const PROFILE_FIELDS = [
  'name',
  'email',
  'phone',
  'address',
  'city',
  'state',
  'country',
  'pincode',
  'principalName',
  'board',
  'principalId',
  'vicePrincipalId',
  'lowerHead',
  'upperCoordinatorId',
] as const

async function loadSchool(req: AuthRequest) {
  const scope = await requireSchoolScope(req)
  const school = await SchoolModel.findOne({ id: scope.schoolId, tenantId: scope.tenantId }).lean()
  if (!school) throw new AppError(404, 'School not found')
  return school
}

async function invalidate() {
  await Promise.all([
    cacheDelPattern('cache:*/school/profile*'),
    cacheDelPattern('cache:*/school/branding*'),
    cacheDelPattern('cache:*/school/setup*'),
    cacheDelPattern('cache:*/super-admin/schools*'),
  ])
}

export const schoolProfileService = {
  async getProfile(req: AuthRequest) {
    const s = await loadSchool(req)
    return {
      id: s.id,
      name: s.name,
      code: s.code,
      tenantName: s.tenantName ?? '',
      email: s.email ?? '',
      phone: s.phone ?? '',
      address: s.address ?? '',
      city: s.city ?? '',
      state: s.state ?? '',
      country: s.country ?? '',
      pincode: s.pincode ?? '',
      principalName: s.principalName ?? '',
      board: s.board,
      principalId: s.principalId ?? '',
      vicePrincipalId: s.vicePrincipalId ?? '',
      lowerHead: s.lowerHead ?? { staffId: '', title: '' },
      upperCoordinatorId: s.upperCoordinatorId ?? '',
    }
  },

  async updateProfile(req: AuthRequest, body: Record<string, unknown>) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'edit the school profile')
    const school = await loadSchool(req)
    const patch: Record<string, unknown> = {}
    for (const key of PROFILE_FIELDS) if (body[key] !== undefined) patch[key] = body[key]
    await SchoolModel.updateOne({ id: school.id }, { $set: { ...patch, updatedAt: new Date().toISOString() } })
    await invalidate()
    return schoolProfileService.getProfile(req)
  },

  async getBranding(req: AuthRequest) {
    const s = await loadSchool(req)
    return {
      appName: s.branding?.appName ?? '',
      logoUrl: s.branding?.logoUrl ?? s.logo ?? '',
      faviconUrl: s.branding?.faviconUrl ?? '',
      campusImageUrl: s.branding?.campusImageUrl ?? '',
      palette: s.branding?.palette ?? {},
      themeId: s.branding?.themeId ?? '',
      schoolName: s.name,
      schoolCode: s.code,
      address: [s.address, s.city, s.state, s.country].filter(Boolean).join(', '),
      phone: s.phone ?? '',
      email: s.email ?? '',
    }
  },

  async uploadBrandingAsset(req: AuthRequest, body: Record<string, unknown>) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'upload branding images')
    const scope = await requireSchoolScope(req)
    return uploadService.saveBrandingAsset(scope.schoolId, body)
  },

  async updateBranding(req: AuthRequest, body: Record<string, unknown>) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'edit branding')
    const school = await loadSchool(req)
    const branding = { ...(school.branding ?? {}), ...body }
    const schoolPatch: Record<string, unknown> = {
      branding,
      updatedAt: new Date().toISOString(),
    }
    if (typeof body.logoUrl === 'string') {
      schoolPatch.logo = body.logoUrl
    }
    await SchoolModel.updateOne(
      { id: school.id },
      { $set: schoolPatch },
    )
    await invalidate()
    return schoolProfileService.getBranding(req)
  },
}
