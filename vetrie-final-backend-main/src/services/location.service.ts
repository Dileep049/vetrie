import { v4 as uuidv4 } from 'uuid'
import {
  getAllCitiesOfCountry,
  getCitiesOfState,
  getCountries,
  getStatesOfCountry,
} from '@countrystatecity/countries'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter, resolveSchoolScope } from '../middleware/tenantScope.js'
import {
  CustomLocationModel,
  type CustomLocationType,
  type ICustomLocation,
} from '../models/CustomLocation.js'
import { withTimestamps } from '../models/base.js'
import { cacheDelPattern } from '../config/redis.js'
import { SCHOOL_MANAGE_ROLES } from '../constants/setupDefaults.js'
import { AppError, paginate } from '../utils/response.js'
import { assertRole } from './base/schoolScope.js'

export interface LocationOptionDTO {
  id: string
  code: string
  name: string
  flag?: string
  countryCode?: string
  countryName?: string
  stateCode?: string
  stateName?: string
  type?: string | null
  isCustom: boolean
  scope: 'global' | 'organization'
  approvalStatus?: string
}

function normalizeName(value: unknown): string {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

function visibleCustomFilter(req: AuthRequest, extra: Record<string, unknown>) {
  const tenantFilter = buildTenantFilter(req)
  const orgScope =
    tenantFilter.tenantId || tenantFilter.schoolId
      ? {
          ...tenantFilter,
          scope: 'organization',
          approvalStatus: { $in: ['org_active', 'pending_global', 'approved'] },
        }
      : null

  return {
    ...extra,
    $or: [
      { scope: 'global', approvalStatus: 'approved' },
      ...(orgScope ? [orgScope] : []),
    ],
  }
}

async function resolveCountryRecord(
  req: AuthRequest,
  countryCodeRaw?: string,
  countryNameRaw?: string,
): Promise<{ code: string; name: string } | null> {
  const countries = await getCountries()
  const code = String(countryCodeRaw ?? '').trim().toUpperCase()
  const nameNorm = normalizeName(countryNameRaw)

  if (code) {
    const match = countries.find((c) => c.iso2.toUpperCase() === code)
    if (match) return { code: match.iso2, name: match.name }
    const custom = await CustomLocationModel.findOne(
      visibleCustomFilter(req, { type: 'country', code }),
    ).lean()
    if (custom) return { code: custom.code || custom.id, name: custom.name }
  }

  if (nameNorm) {
    const match = countries.find((c) => normalizeName(c.name) === nameNorm)
    if (match) return { code: match.iso2, name: match.name }
    const custom = await CustomLocationModel.findOne(
      visibleCustomFilter(req, { type: 'country', normalizedName: nameNorm }),
    ).lean()
    if (custom) return { code: custom.code || custom.id, name: custom.name }
  }

  return null
}

async function resolveStateRecord(
  req: AuthRequest,
  countryCode: string,
  stateCodeRaw?: string,
  stateNameRaw?: string,
): Promise<{ code: string; name: string } | null> {
  const states = await getStatesOfCountry(countryCode).catch(() => [])
  const code = String(stateCodeRaw ?? '').trim().toUpperCase()
  const nameNorm = normalizeName(stateNameRaw)

  if (code) {
    const match = states.find((s) => s.iso2.toUpperCase() === code)
    if (match) return { code: match.iso2, name: match.name }
    const custom = await CustomLocationModel.findOne(
      visibleCustomFilter(req, { type: 'state', countryCode, code }),
    ).lean()
    if (custom) return { code: custom.code || custom.id, name: custom.name }
  }

  if (nameNorm) {
    const match = states.find((s) => normalizeName(s.name) === nameNorm)
    if (match) return { code: match.iso2, name: match.name }
    const custom = await CustomLocationModel.findOne(
      visibleCustomFilter(req, { type: 'state', countryCode, normalizedName: nameNorm }),
    ).lean()
    if (custom) return { code: custom.code || custom.id, name: custom.name }
  }

  return null
}

function sortByQuery<T extends { name: string }>(items: T[], query: string): T[] {
  const q = normalizeName(query)
  if (!q) return items
  return items.sort((a, b) => {
    const aNorm = a.name.toLowerCase()
    const bNorm = b.name.toLowerCase()
    const aStarts = aNorm.startsWith(q) ? 0 : 1
    const bStarts = bNorm.startsWith(q) ? 0 : 1
    if (aStarts !== bStarts) return aStarts - bStarts
    return aNorm.localeCompare(bNorm)
  })
}

export const locationService = {
  async listCountries(req: AuthRequest, query: Record<string, unknown> = {}) {
    const search = String(query.search ?? '').trim()
    const q = search.toLowerCase()
    const page = Math.max(1, Number(query.page) || 1)
    const limit = Math.min(300, Math.max(1, Number(query.limit) || 100))

    const [globalCountries, customCountries] = await Promise.all([
      getCountries(),
      CustomLocationModel.find(visibleCustomFilter(req, { type: 'country' })).lean(),
    ])

    const seen = new Set<string>()
    const combined: LocationOptionDTO[] = []

    for (const c of globalCountries) {
      seen.add(normalizeName(c.name))
      combined.push({
        id: c.iso2,
        code: c.iso2,
        name: c.name,
        flag: c.emoji,
        isCustom: false,
        scope: 'global',
      })
    }

    for (const c of customCountries) {
      if (seen.has(c.normalizedName)) continue
      seen.add(c.normalizedName)
      combined.push({
        id: c.id,
        code: c.code || c.id,
        name: c.name,
        isCustom: true,
        scope: c.scope,
        approvalStatus: c.approvalStatus,
      })
    }

    let filtered = combined
    if (q) {
      filtered = combined.filter(
        (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q),
      )
      filtered = sortByQuery(filtered, search)
    } else {
      filtered.sort((a, b) => a.name.localeCompare(b.name))
    }

    return paginate(filtered, page, limit)
  },

  async listStates(req: AuthRequest, query: Record<string, unknown> = {}) {
    const search = String(query.search ?? '').trim()
    const q = search.toLowerCase()
    const page = Math.max(1, Number(query.page) || 1)
    const limit = Math.min(300, Math.max(1, Number(query.limit) || 100))

    const country = await resolveCountryRecord(
      req,
      typeof query.countryCode === 'string' ? query.countryCode : undefined,
      typeof query.country === 'string' ? query.country : undefined,
    )
    if (!country) {
      return { ...paginate<LocationOptionDTO>([], page, limit), hasStates: false, countryCode: '' }
    }

    const [globalStates, customStates] = await Promise.all([
      getStatesOfCountry(country.code).catch(() => []),
      CustomLocationModel.find(
        visibleCustomFilter(req, { type: 'state', countryCode: country.code }),
      ).lean(),
    ])

    const seen = new Set<string>()
    const combined: LocationOptionDTO[] = []

    for (const s of globalStates) {
      seen.add(normalizeName(s.name))
      combined.push({
        id: `${country.code}-${s.iso2}`,
        code: s.iso2,
        name: s.name,
        countryCode: country.code,
        countryName: country.name,
        type: s.type,
        isCustom: false,
        scope: 'global',
      })
    }

    for (const s of customStates) {
      if (seen.has(s.normalizedName)) continue
      seen.add(s.normalizedName)
      combined.push({
        id: s.id,
        code: s.code || s.id,
        name: s.name,
        countryCode: country.code,
        countryName: country.name,
        isCustom: true,
        scope: s.scope,
        approvalStatus: s.approvalStatus,
      })
    }

    const hasStates = combined.length > 0
    let filtered = combined
    if (q) {
      filtered = combined.filter(
        (s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q),
      )
      filtered = sortByQuery(filtered, search)
    } else {
      filtered.sort((a, b) => a.name.localeCompare(b.name))
    }

    return { ...paginate(filtered, page, limit), hasStates, countryCode: country.code }
  },

  async listCities(req: AuthRequest, query: Record<string, unknown> = {}) {
    const search = String(query.search ?? '').trim()
    const q = search.toLowerCase()
    const page = Math.max(1, Number(query.page) || 1)
    const limit = Math.min(300, Math.max(1, Number(query.limit) || 100))

    const country = await resolveCountryRecord(
      req,
      typeof query.countryCode === 'string' ? query.countryCode : undefined,
      typeof query.country === 'string' ? query.country : undefined,
    )
    if (!country) {
      return paginate<LocationOptionDTO>([], page, limit)
    }

    const state = await resolveStateRecord(
      req,
      country.code,
      typeof query.stateCode === 'string' ? query.stateCode : undefined,
      typeof query.state === 'string' ? query.state : undefined,
    )

    let globalCities = [] as Awaited<ReturnType<typeof getCitiesOfState>>
    if (state) {
      globalCities = await getCitiesOfState(country.code, state.code).catch(() => [])
    } else {
      const statesForCountry = await getStatesOfCountry(country.code).catch(() => [])
      if (statesForCountry.length === 0) {
        const noStateCities = await getCitiesOfState(country.code, null).catch(() => [])
        globalCities = noStateCities.length
          ? noStateCities
          : await getAllCitiesOfCountry(country.code).catch(() => [])
      }
    }

    const customFilter: Record<string, unknown> = {
      type: 'city',
      countryCode: country.code,
    }
    if (state) customFilter.stateCode = state.code

    const customCities = await CustomLocationModel.find(
      visibleCustomFilter(req, customFilter),
    ).lean()

    const seen = new Set<string>()
    const combined: LocationOptionDTO[] = []

    for (const c of globalCities) {
      const norm = normalizeName(c.name)
      if (seen.has(norm)) continue
      seen.add(norm)
      combined.push({
        id: String(c.id),
        code: String(c.id),
        name: c.name,
        countryCode: country.code,
        countryName: country.name,
        stateCode: c.state_code || state?.code,
        stateName: state?.name,
        type: c.type,
        isCustom: false,
        scope: 'global',
      })
    }

    for (const c of customCities) {
      if (seen.has(c.normalizedName)) continue
      seen.add(c.normalizedName)
      combined.push({
        id: c.id,
        code: c.code || c.id,
        name: c.name,
        countryCode: country.code,
        countryName: country.name,
        stateCode: c.stateCode || state?.code,
        stateName: c.stateName || state?.name,
        isCustom: true,
        scope: c.scope,
        approvalStatus: c.approvalStatus,
      })
    }

    let filtered = combined
    if (q) {
      filtered = combined.filter((c) => c.name.toLowerCase().includes(q))
      filtered = sortByQuery(filtered, search)
    } else {
      filtered.sort((a, b) => a.name.localeCompare(b.name))
    }

    return paginate(filtered, page, limit)
  },

  async createCustom(req: AuthRequest, body: Record<string, unknown>) {
    const scope = await resolveSchoolScope(req)
    const type = String(body.type ?? '').trim() as CustomLocationType
    if (!['country', 'state', 'city'].includes(type)) {
      throw new AppError(400, 'Location type must be country, state, or city')
    }

    const name = String(body.name ?? '').trim().replace(/\s+/g, ' ')
    if (name.length < 2) {
      throw new AppError(400, 'Location name is required')
    }
    const normalizedName = normalizeName(name)
    const requestGlobalApproval = Boolean(body.requestGlobalApproval)

    let countryCode = body.countryCode ? String(body.countryCode).trim().toUpperCase() : ''
    let countryName = body.countryName ? String(body.countryName).trim() : ''
    let stateCode = body.stateCode ? String(body.stateCode).trim().toUpperCase() : ''
    let stateName = body.stateName ? String(body.stateName).trim() : ''

    if (type !== 'country') {
      const resolvedCountry = await resolveCountryRecord(req, countryCode, countryName)
      if (!resolvedCountry) {
        throw new AppError(400, 'Please select a valid country first')
      }
      countryCode = resolvedCountry.code
      countryName = resolvedCountry.name
    }

    if (type === 'city' && (stateCode || stateName)) {
      const resolvedState = await resolveStateRecord(req, countryCode, stateCode, stateName)
      if (resolvedState) {
        stateCode = resolvedState.code
        stateName = resolvedState.name
      }
    }

    // Duplicate check against standard dataset + existing custom entries
    if (type === 'country') {
      const globals = await getCountries()
      const existingGlobal = globals.find((g) => normalizeName(g.name) === normalizedName)
      if (existingGlobal) {
        throw new AppError(409, `Country "${existingGlobal.name}" already exists`, 'DUPLICATE_LOCATION', {
          existing: {
            id: existingGlobal.iso2,
            code: existingGlobal.iso2,
            name: existingGlobal.name,
            flag: existingGlobal.emoji,
            isCustom: false,
          },
        })
      }
    } else if (type === 'state') {
      const globals = await getStatesOfCountry(countryCode).catch(() => [])
      const existingGlobal = globals.find((g) => normalizeName(g.name) === normalizedName)
      if (existingGlobal) {
        throw new AppError(
          409,
          `State "${existingGlobal.name}" already exists in ${countryName}`,
          'DUPLICATE_LOCATION',
          {
            existing: {
              id: `${countryCode}-${existingGlobal.iso2}`,
              code: existingGlobal.iso2,
              name: existingGlobal.name,
              countryCode,
              countryName,
              isCustom: false,
            },
          },
        )
      }
    } else if (type === 'city') {
      const globals = stateCode
        ? await getCitiesOfState(countryCode, stateCode).catch(() => [])
        : await getCitiesOfState(countryCode, null).catch(() => [])
      const existingGlobal = globals.find((g) => normalizeName(g.name) === normalizedName)
      if (existingGlobal) {
        throw new AppError(409, `City "${existingGlobal.name}" already exists`, 'DUPLICATE_LOCATION', {
          existing: {
            id: String(existingGlobal.id),
            code: String(existingGlobal.id),
            name: existingGlobal.name,
            countryCode,
            countryName,
            stateCode,
            stateName,
            isCustom: false,
          },
        })
      }
    }

    const dupCustomQuery: Record<string, unknown> = {
      type,
      normalizedName,
      $or: [
        { scope: 'global', approvalStatus: 'approved' },
        { tenantId: scope.tenantId, schoolId: scope.schoolId },
      ],
    }
    if (type !== 'country') dupCustomQuery.countryCode = countryCode
    if (type === 'city' && stateCode) dupCustomQuery.stateCode = stateCode

    const existingCustom = await CustomLocationModel.findOne(dupCustomQuery).lean()
    if (existingCustom) {
      throw new AppError(409, `"${existingCustom.name}" already exists`, 'DUPLICATE_LOCATION', {
        existing: {
          id: existingCustom.id,
          code: existingCustom.code || existingCustom.id,
          name: existingCustom.name,
          countryCode: existingCustom.countryCode,
          countryName: existingCustom.countryName,
          stateCode: existingCustom.stateCode,
          stateName: existingCustom.stateName,
          isCustom: true,
        },
      })
    }

    const customId = `loc-${uuidv4().slice(0, 8)}`
    const code =
      type === 'country'
        ? String(body.code || name.replace(/[^a-zA-Z]/g, '').slice(0, 2) || 'XX').toUpperCase()
        : type === 'state'
          ? String(body.code || name.replace(/[^a-zA-Z]/g, '').slice(0, 3) || customId).toUpperCase()
          : customId

    const doc: ICustomLocation = withTimestamps({
      id: customId,
      tenantId: String(scope.tenantId || ''),
      schoolId: String(scope.schoolId || ''),
      type,
      name,
      normalizedName,
      code,
      countryCode: type === 'country' ? code : countryCode,
      countryName: type === 'country' ? name : countryName,
      stateCode: type === 'state' ? code : stateCode || undefined,
      stateName: type === 'state' ? name : stateName || undefined,
      scope: 'organization' as const,
      approvalStatus: requestGlobalApproval ? ('pending_global' as const) : ('org_active' as const),
      createdBy: req.user?.email || req.user?.sub || 'System',
    })

    await CustomLocationModel.create(doc)
    await cacheDelPattern('cache:*/school/locations*')

    return {
      id: doc.id,
      code: doc.code || doc.id,
      name: doc.name,
      countryCode: doc.countryCode,
      countryName: doc.countryName,
      stateCode: doc.stateCode,
      stateName: doc.stateName,
      isCustom: true,
      scope: doc.scope,
      approvalStatus: doc.approvalStatus,
    } as LocationOptionDTO
  },

  async listPendingGlobalApprovals(req: AuthRequest, query: Record<string, unknown> = {}) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'review custom locations')
    const filter: Record<string, unknown> = {
      ...buildTenantFilter(req),
    }
    if (query.approvalStatus) {
      filter.approvalStatus = String(query.approvalStatus)
    } else {
      filter.approvalStatus = { $in: ['org_active', 'pending_global', 'approved'] }
    }
    const page = Math.max(1, Number(query.page) || 1)
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 50))
    const rows = await CustomLocationModel.find(filter).sort({ createdAt: -1 }).lean()
    return paginate(rows, page, limit)
  },

  async approveForGlobalMaster(req: AuthRequest, id: string, approve = true) {
    assertRole(req, new Set(['super_admin', 'admin', 'principal']), 'approve global location entries')
    const filter = buildTenantFilter(req)
    const doc = await CustomLocationModel.findOne({ id, ...filter })
    if (!doc) throw new AppError(404, 'Custom location entry not found')
    doc.scope = approve ? 'global' : 'organization'
    doc.approvalStatus = approve ? 'approved' : 'rejected'
    doc.approvedBy = req.user?.email || req.user?.sub || 'Admin'
    doc.approvedAt = new Date().toISOString()
    doc.updatedAt = new Date().toISOString()
    await doc.save()
    await cacheDelPattern('cache:*/school/locations*')
    return doc.toObject()
  },
}
