import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter, resolveSchoolScope } from '../middleware/tenantScope.js'
import {
  PreviousSchoolModel,
  type IPreviousSchool,
  type IPreviousSchoolCampus,
} from '../models/PreviousSchool.js'
import { withTimestamps } from '../models/base.js'
import { cacheDelPattern } from '../config/redis.js'
import { SCHOOL_MANAGE_ROLES } from '../constants/setupDefaults.js'
import { AppError, paginate } from '../utils/response.js'
import { assertRole } from './base/schoolScope.js'

function norm(value: unknown): string {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

function normalizeBoards(board: unknown, boards: unknown): string[] {
  const list: string[] = []
  const seen = new Set<string>()
  const push = (v: unknown) => {
    const s = String(v ?? '').trim()
    if (!s || seen.has(s.toLowerCase())) return
    seen.add(s.toLowerCase())
    list.push(s)
  }
  if (Array.isArray(boards)) {
    for (const b of boards) push(b)
  }
  push(board)
  return list
}

function normalizeCampuses(raw: unknown): IPreviousSchoolCampus[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((c) => {
      const rec = (c ?? {}) as Record<string, unknown>
      const name = String(rec.name ?? '').trim()
      if (!name) return null
      return {
        id: String(rec.id || `cmp-${uuidv4().slice(0, 6)}`),
        name,
        locality: rec.locality ? String(rec.locality).trim() : undefined,
        city: rec.city ? String(rec.city).trim() : undefined,
      }
    })
    .filter(Boolean) as IPreviousSchoolCampus[]
}

export const previousSchoolService = {
  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const tenantFilter = buildTenantFilter(req)
    const search = String(query.search ?? '').trim()
    const q = search.toLowerCase()
    const country = norm(query.country)
    const countryCode = String(query.countryCode ?? '').trim().toUpperCase()
    const state = norm(query.state)
    const stateCode = String(query.stateCode ?? '').trim().toUpperCase()
    const city = norm(query.city)
    const includeAllLocations = query.scopeAllLocations === 'true' || query.includeAllLocations === 'true'
    const verificationFilter = String(query.verificationStatus ?? '').trim()
    const page = Math.max(1, Number(query.page) || 1)
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25))

    const visibilityQuery: Record<string, unknown> = {
      verificationStatus: { $ne: 'rejected' },
      $or: [
        { scope: 'global', verificationStatus: 'verified' },
        ...(tenantFilter.tenantId || tenantFilter.schoolId
          ? [{ ...tenantFilter }]
          : []),
      ],
    }

    if (verificationFilter) {
      visibilityQuery.verificationStatus = verificationFilter
    }

    let rows = (await PreviousSchoolModel.find(visibilityQuery).lean()) as IPreviousSchool[]

    if (!includeAllLocations) {
      rows = rows.filter((s) => {
        if (countryCode && s.countryCode && s.countryCode.toUpperCase() !== countryCode) {
          return false
        } else if (country && !countryCode && norm(s.country) !== country) {
          return false
        }
        if (stateCode && s.stateCode && s.stateCode.toUpperCase() !== stateCode) {
          return false
        } else if (state && !stateCode && norm(s.state) !== state) {
          return false
        }
        if (city && norm(s.city) !== city) {
          const campusInCity = (s.campuses || []).some((c) => norm(c.city) === city)
          if (!campusInCity) return false
        }
        return true
      })
    }

    if (q) {
      rows = rows.filter((s) => {
        const boardText = [...(s.boards || []), s.board || ''].join(' ').toLowerCase()
        const campusText = (s.campuses || []).map((c) => `${c.name} ${c.locality ?? ''} ${c.city ?? ''}`).join(' ').toLowerCase()
        return (
          s.name.toLowerCase().includes(q) ||
          (s.locality ?? '').toLowerCase().includes(q) ||
          s.city.toLowerCase().includes(q) ||
          (s.state ?? '').toLowerCase().includes(q) ||
          s.country.toLowerCase().includes(q) ||
          boardText.includes(q) ||
          campusText.includes(q)
        )
      })
    }

    rows.sort((a, b) => {
      const aVerified = a.isVerified ? 0 : 1
      const bVerified = b.isVerified ? 0 : 1
      if (aVerified !== bVerified) return aVerified - bVerified
      const aCityMatch = city && norm(a.city) === city ? 0 : 1
      const bCityMatch = city && norm(b.city) === city ? 0 : 1
      if (aCityMatch !== bCityMatch) return aCityMatch - bCityMatch
      return a.name.localeCompare(b.name)
    })

    return paginate(rows, page, limit)
  },

  async create(req: AuthRequest, body: Record<string, unknown>) {
    const scope = await resolveSchoolScope(req)
    const name = String(body.name ?? '').trim().replace(/\s+/g, ' ')
    const country = String(body.country ?? '').trim()
    const city = String(body.city ?? '').trim()
    const locality = body.locality ? String(body.locality).trim() : undefined
    const state = body.state ? String(body.state).trim() : undefined
    const countryCode = body.countryCode ? String(body.countryCode).trim().toUpperCase() : undefined
    const stateCode = body.stateCode ? String(body.stateCode).trim().toUpperCase() : undefined
    const cityId = body.cityId ? String(body.cityId).trim() : undefined
    const boards = normalizeBoards(body.board, body.boards)

    if (name.length < 2) throw new AppError(400, 'School name is required')
    if (!country) throw new AppError(400, 'Country is required')
    if (!city) throw new AppError(400, 'City is required')
    if (boards.length === 0) throw new AppError(400, 'Affiliated board / syllabus is required')

    const normalizedName = norm(name)
    const existing = await PreviousSchoolModel.findOne({
      normalizedName,
      city: { $regex: `^${city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
      $or: [
        { scope: 'global', verificationStatus: 'verified' },
        { tenantId: scope.tenantId, schoolId: scope.schoolId },
      ],
    }).lean()

    if (existing) {
      throw new AppError(
        409,
        `School "${existing.name}" already exists in ${existing.city}`,
        'DUPLICATE_SCHOOL',
        { existing },
      )
    }

    const canVerify = Boolean(req.user?.role && SCHOOL_MANAGE_ROLES.has(req.user.role))
    const verifyNow = canVerify && body.verifyImmediately !== false
    const now = new Date().toISOString()

    const doc: IPreviousSchool = withTimestamps({
      id: `psch-${uuidv4().slice(0, 8)}`,
      tenantId: String(scope.tenantId || ''),
      schoolId: String(scope.schoolId || ''),
      name,
      normalizedName,
      country,
      countryCode,
      state,
      stateCode,
      city,
      cityId,
      locality,
      board: boards[0],
      boards,
      campuses: normalizeCampuses(body.campuses),
      scope: verifyNow && body.scope === 'global' ? ('global' as const) : ('organization' as const),
      verificationStatus: verifyNow ? ('verified' as const) : ('pending_verification' as const),
      isVerified: verifyNow,
      source: canVerify ? ('admin' as const) : ('user_submitted' as const),
      createdBy: req.user?.email || req.user?.sub || 'User',
      verifiedBy: verifyNow ? req.user?.email || req.user?.sub || 'Admin' : undefined,
      verifiedAt: verifyNow ? now : undefined,
    })

    await PreviousSchoolModel.create(doc)
    await cacheDelPattern('cache:*/school/previous-schools*')
    return doc
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'manage previous school directory')
    const filter = buildTenantFilter(req)
    const doc = await PreviousSchoolModel.findOne({ id, ...filter })
    if (!doc) throw new AppError(404, 'Previous school record not found')

    if (body.name !== undefined) {
      const nextName = String(body.name).trim().replace(/\s+/g, ' ')
      if (nextName.length < 2) throw new AppError(400, 'School name is required')
      doc.name = nextName
      doc.normalizedName = norm(nextName)
    }
    if (body.country !== undefined) doc.country = String(body.country).trim()
    if (body.countryCode !== undefined) doc.countryCode = String(body.countryCode).trim().toUpperCase()
    if (body.state !== undefined) doc.state = String(body.state).trim()
    if (body.stateCode !== undefined) doc.stateCode = String(body.stateCode).trim().toUpperCase()
    if (body.city !== undefined) doc.city = String(body.city).trim()
    if (body.cityId !== undefined) doc.cityId = String(body.cityId).trim()
    if (body.locality !== undefined) doc.locality = String(body.locality).trim()
    if (body.board !== undefined || body.boards !== undefined) {
      const nextBoards = normalizeBoards(body.board, body.boards)
      if (nextBoards.length === 0) throw new AppError(400, 'At least one board is required')
      doc.boards = nextBoards
      doc.board = nextBoards[0]
    }
    if (body.campuses !== undefined) {
      doc.campuses = normalizeCampuses(body.campuses)
    }

    doc.updatedAt = new Date().toISOString()
    await doc.save()
    await cacheDelPattern('cache:*/school/previous-schools*')
    return doc.toObject()
  },

  async verify(req: AuthRequest, id: string, status: 'verified' | 'rejected', promoteGlobal = false) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'verify previous schools')
    const filter = buildTenantFilter(req)
    const doc = await PreviousSchoolModel.findOne({ id, ...filter })
    if (!doc) throw new AppError(404, 'Previous school record not found')
    doc.verificationStatus = status
    doc.isVerified = status === 'verified'
    if (status === 'verified' && promoteGlobal) {
      doc.scope = 'global'
    }
    doc.verifiedBy = req.user?.email || req.user?.sub || 'Admin'
    doc.verifiedAt = new Date().toISOString()
    doc.updatedAt = new Date().toISOString()
    await doc.save()
    await cacheDelPattern('cache:*/school/previous-schools*')
    return doc.toObject()
  },

  async remove(req: AuthRequest, id: string) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'delete previous schools')
    const filter = buildTenantFilter(req)
    const deleted = await PreviousSchoolModel.findOneAndDelete({ id, ...filter })
    if (!deleted) throw new AppError(404, 'Previous school record not found')
    await cacheDelPattern('cache:*/school/previous-schools*')
  },
}
