import { v4 as uuidv4 } from 'uuid'
import type { Model } from 'mongoose'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { AcademicYearModel } from '../models/AcademicYear.js'
import { BellScheduleModel } from '../models/BellSchedule.js'
import { DivisionModel } from '../models/Division.js'
import { CampusBlockModel } from '../models/CampusBlock.js'
import { RoomModel } from '../models/Room.js'
import { DepartmentModel } from '../models/Department.js'
import { SubjectModel } from '../models/Subject.js'
import { SubjectWorkloadModel } from '../models/SubjectWorkload.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { StaffDutyModel } from '../models/StaffDuty.js'
import type { CustomFieldEntity } from '../models/CustomFieldDefinition.js'
import { SCHOOL_MANAGE_ROLES, WORKLOAD_APPROVER_ROLES } from '../constants/setupDefaults.js'
import { AppError, paginate, parseListQuery } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { createEntityService } from './base/entity.service.js'
import { assertRole } from './base/schoolScope.js'
import { validateCustomFields } from './customField.service.js'
import { syncTeachingStaffRoles } from './hrRoleSync.service.js'

const uid = (prefix: string) => `${prefix}-${uuidv4().slice(0, 8)}`
const str = (v: unknown) => (v === undefined || v === null ? '' : String(v).trim())

interface AcademicServiceConfig {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: Model<any>
  resource: string
  idPrefix: string
  searchKeys: string[]
  cachePatterns: string[]
  customFieldEntity?: CustomFieldEntity
  normalize?: (data: Record<string, unknown>) => Record<string, unknown>
}

/** CRUD service restricted to school managers, with custom field validation and setup cache invalidation. */
function createAcademicService(config: AcademicServiceConfig) {
  const cachePatterns = [...config.cachePatterns, 'cache:*/school/setup*']
  const base = createEntityService({
    model: config.model,
    resource: config.resource,
    searchKeys: config.searchKeys,
    cachePatterns,
    beforeCreate: (data) => {
      if (
        !data.id
        || String(data.id).startsWith('tmp-')
        || String(data.id).startsWith(config.resource.slice(0, 3) + '-')
      ) {
        data.id = uid(config.idPrefix)
      }
      return config.normalize ? config.normalize(data) : data
    },
    beforeUpdate: (data) => (config.normalize ? config.normalize(data) : data),
  })

  async function withCustomFields(req: AuthRequest, body: Record<string, unknown>) {
    if (!config.customFieldEntity || body.customFields === undefined) return body
    return { ...body, customFields: await validateCustomFields(req, config.customFieldEntity, body.customFields) }
  }

  return {
    ...base,
    async list(req: AuthRequest, query: Record<string, unknown> = {}) {
      return base.list(req, { limit: 100, sortBy: 'order', sortOrder: 'asc', ...query })
    },
    async create(req: AuthRequest, body: Record<string, unknown>) {
      assertRole(req, SCHOOL_MANAGE_ROLES, `manage ${config.resource}`)
      return base.create(req, await withCustomFields(req, body))
    },
    async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
      assertRole(req, SCHOOL_MANAGE_ROLES, `manage ${config.resource}`)
      return base.update(req, id, await withCustomFields(req, body))
    },
    async remove(req: AuthRequest, id: string) {
      assertRole(req, SCHOOL_MANAGE_ROLES, `manage ${config.resource}`)
      return base.remove(req, id)
    },
  }
}

// ── Academic years ────────────────────────────────────────────────────────────

const yearBase = createAcademicService({
  model: AcademicYearModel,
  resource: 'academic_years',
  idPrefix: 'ay',
  searchKeys: ['label'],
  cachePatterns: ['cache:*/academics/years*'],
  customFieldEntity: 'academicYear',
  normalize: (data) => {
    if (data.label !== undefined) data.label = str(data.label)
    if (Array.isArray(data.terms)) {
      data.terms = data.terms.map((t: Record<string, unknown>) => ({
        id: str(t.id) || uid('term'),
        name: str(t.name),
        start: str(t.start),
        end: str(t.end),
      }))
    }
    if (Array.isArray(data.holidays)) {
      data.holidays = data.holidays.map((h: Record<string, unknown>) => ({
        id: str(h.id) || uid('hol'),
        date: str(h.date),
        name: str(h.name) || 'Holiday',
        type: str(h.type) || 'school',
      }))
    }
    if (Array.isArray(data.weekends)) {
      data.weekends = Array.from({ length: 7 }, (_, i) => Boolean((data.weekends as unknown[])[i]))
    }
    return data
  },
})

function validateTerms(terms: unknown) {
  if (!Array.isArray(terms)) return
  const validTerms: Array<{ name: string; start: string; end: string }> = []
  for (const raw of terms) {
    const t = (raw ?? {}) as Record<string, unknown>
    const name = str(t.name)
    const start = str(t.start)
    const end = str(t.end)
    if (!name) throw new AppError(400, 'Every term needs a name.')
    if (!start || !end || start >= end) {
      throw new AppError(400, `${name}: end date must be after start date.`)
    }
    validTerms.push({ name, start, end })
  }
  const sorted = [...validTerms].sort((a, b) => a.start.localeCompare(b.start))
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i].start <= sorted[i - 1].end) {
      throw new AppError(
        400,
        `Term date ranges cannot overlap: "${sorted[i - 1].name}" and "${sorted[i].name}".`,
      )
    }
  }
}

async function makeOnlyCurrent(req: AuthRequest, id: string) {
  const filter = buildTenantFilter(req)
  const doc = await AcademicYearModel.findOne({ id, ...filter }).lean()
  if (!doc) return
  await AcademicYearModel.updateMany(
    { schoolId: doc.schoolId, id: { $ne: id }, isCurrent: true },
    { $set: { isCurrent: false } },
  )
}

export const academicYearService = {
  ...yearBase,
  async create(req: AuthRequest, body: Record<string, unknown>) {
    validateTerms(body.terms)
    const created = await yearBase.create(req, body)
    const year = created as unknown as { id: string; isCurrent?: boolean }
    if (year.isCurrent) await makeOnlyCurrent(req, year.id)
    return created
  },
  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    validateTerms(body.terms)
    const filter = buildTenantFilter(req)
    const existing = await AcademicYearModel.findOne({ id, ...filter }).lean()
    const updated = await yearBase.update(req, id, body)
    const year = updated as unknown as { label: string; isCurrent?: boolean } | null
    if (year?.isCurrent) await makeOnlyCurrent(req, id)
    if (existing && year && existing.label !== year.label) {
      await SchoolClassModel.updateMany(
        { ...filter, academicYearId: id },
        { $set: { academicYear: year.label, updatedAt: new Date().toISOString() } },
      )
      await cacheDelPattern('cache:*/school/classes*')
    }
    return updated
  },
  async getCurrent(req: AuthRequest) {
    const filter = buildTenantFilter(req)
    return (
      (await AcademicYearModel.findOne({ ...filter, isCurrent: true }).lean())
      ?? (await AcademicYearModel.findOne(filter).sort({ createdAt: -1 }).lean())
    )
  },
}

// ── Bell schedules ────────────────────────────────────────────────────────────

function timeToMinutes(t: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t)
  if (!m) return null
  const hh = Number(m[1])
  const mm = Number(m[2])
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null
  return hh * 60 + mm
}

function validateBellBreaks(rawBreaks: unknown) {
  if (!Array.isArray(rawBreaks)) return
  const parsed: Array<{ label: string; startMin: number; endMin: number }> = []
  for (let i = 0; i < rawBreaks.length; i += 1) {
    const b = (rawBreaks[i] ?? {}) as Record<string, unknown>
    const label = str(b.label)
    const start = str(b.start)
    const end = str(b.end)
    if (!label) {
      throw new AppError(400, `Break ${i + 1}: Break Name is required.`)
    }
    const startMin = timeToMinutes(start)
    const endMin = timeToMinutes(end)
    if (startMin === null || endMin === null || endMin <= startMin) {
      throw new AppError(400, `${label}: End Time must be later than Start Time.`)
    }
    parsed.push({ label, startMin, endMin })
  }
  const sorted = [...parsed].sort((a, b) => a.startMin - b.startMin)
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i].startMin < sorted[i - 1].endMin) {
      throw new AppError(
        400,
        `Breaks cannot overlap in the same division: "${sorted[i - 1].label}" and "${sorted[i].label}".`,
      )
    }
  }
}

export const bellScheduleService = createAcademicService({
  model: BellScheduleModel,
  resource: 'bell_schedules',
  idPrefix: 'bell',
  searchKeys: ['name'],
  cachePatterns: ['cache:*/academics/bell-schedules*'],
  normalize: (data) => {
    if (Array.isArray(data.breaks)) {
      validateBellBreaks(data.breaks)
      data.breaks = data.breaks.map((b: Record<string, unknown>) => ({
        id: str(b.id) || uid('brk'),
        label: str(b.label),
        start: str(b.start),
        end: str(b.end),
      }))
    }
    for (const key of ['lessonsPerDay', 'lessonMinutes', 'assemblyMinutes', 'assemblyDayIndex', 'assemblyPeriod']) {
      if (data[key] !== undefined) data[key] = Math.max(0, Number(data[key]) || 0)
    }
    if (Array.isArray(data.workingDays)) {
      data.workingDays = Array.from({ length: 7 }, (_, i) => Boolean((data.workingDays as unknown[])[i]))
    }
    if (Array.isArray(data.dayTimings)) {
      data.dayTimings = data.dayTimings.map((dt: Record<string, unknown>, i: number) => ({
        dayIndex: dt.dayIndex !== undefined ? Number(dt.dayIndex) : i,
        enabled: Boolean(dt.enabled),
        dayStart: str(dt.dayStart) || '08:00',
        dayEnd: str(dt.dayEnd) || '15:00',
      }))
    }
    if (data.divisionId === null) data.divisionId = ''
    return data
  },
})

// ── Divisions ─────────────────────────────────────────────────────────────────

const divisionBase = createAcademicService({
  model: DivisionModel,
  resource: 'divisions',
  idPrefix: 'div',
  searchKeys: ['name', 'kind'],
  cachePatterns: ['cache:*/school/divisions*'],
  customFieldEntity: 'division',
  normalize: (data) => {
    if (data.name !== undefined) data.name = str(data.name)
    if (Array.isArray(data.syllabuses)) data.syllabuses = data.syllabuses.map(str).filter(Boolean)
    if (Array.isArray(data.leadership)) {
      data.leadership = data.leadership.map((m: Record<string, unknown>) => ({
        id: str(m.id) || uid('lead'),
        staffId: str(m.staffId),
        designation: str(m.designation),
      }))
    }
    return data
  },
})

async function removeSubjectsWhere(filter: Record<string, unknown>) {
  const subjects = await SubjectModel.find(filter, { id: 1 }).lean()
  const ids = subjects.map((s) => s.id)
  if (!ids.length) return
  await SubjectModel.deleteMany({ ...filter, id: { $in: ids } })
  await SubjectWorkloadModel.deleteMany({ subjectId: { $in: ids } })
  await Promise.all([
    cacheDelPattern('cache:*/academics/subjects*'),
    cacheDelPattern('cache:*/academics/workload*'),
  ])
}

async function assertUniqueDivisionName(req: AuthRequest, name: unknown, excludeId?: string) {
  const n = str(name)
  if (!n) throw new AppError(400, 'Division name is required')
  const clash = await DivisionModel.findOne({
    ...buildTenantFilter(req),
    name: { $regex: `^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    ...(excludeId ? { id: { $ne: excludeId } } : {}),
  }).lean()
  if (clash) throw new AppError(400, `Division "${n}" already exists`)
}

export const divisionService = {
  ...divisionBase,
  async create(req: AuthRequest, body: Record<string, unknown>) {
    await assertUniqueDivisionName(req, body.name)
    return divisionBase.create(req, body)
  },
  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    if (body.name !== undefined) await assertUniqueDivisionName(req, body.name, id)
    return divisionBase.update(req, id, body)
  },
  async remove(req: AuthRequest, id: string) {
    await divisionBase.remove(req, id)
    const filter = buildTenantFilter(req)
    await removeSubjectsWhere({ ...filter, divisionId: id })
    await SchoolClassModel.updateMany(
      { ...filter, divisionId: id },
      { $set: { status: 'archived', updatedAt: new Date().toISOString() } },
    )
    await CampusBlockModel.updateMany({ ...filter, divisionId: id }, { $set: { divisionId: '' } })
    await BellScheduleModel.deleteMany({ ...filter, divisionId: id })
    await Promise.all([
      cacheDelPattern('cache:*/school/classes*'),
      cacheDelPattern('cache:*/school/blocks*'),
      cacheDelPattern('cache:*/academics/bell-schedules*'),
    ])
  },
}

// ── Campus ────────────────────────────────────────────────────────────────────

const blockBase = createAcademicService({
  model: CampusBlockModel,
  resource: 'campus_blocks',
  idPrefix: 'blk',
  searchKeys: ['name'],
  cachePatterns: ['cache:*/school/blocks*'],
  customFieldEntity: 'block',
  normalize: (data) => {
    if (data.name !== undefined) data.name = str(data.name)
    if (data.divisionId === null) data.divisionId = ''
    if (Array.isArray(data.buildings)) {
      data.buildings = data.buildings.map((b: Record<string, unknown>) => ({
        id: str(b.id) || uid('bld'),
        name: str(b.name) || 'Building',
        floors: (Array.isArray(b.floors) ? b.floors : []).map((f: Record<string, unknown>, i: number) => ({
          id: str(f.id) || uid('flr'),
          name: str(f.name) || `Floor ${i}`,
          level: f.level !== undefined ? Number(f.level) : i,
        })),
      }))
    }
    return data
  },
})

export const campusBlockService = {
  ...blockBase,
  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const updated = await blockBase.update(req, id, body)
    const block = updated as unknown as { buildings?: Array<{ id: string; floors: Array<{ id: string }> }> } | null
    if (block && Array.isArray(body.buildings)) {
      const buildingIds = (block.buildings || []).map((b) => b.id)
      const floorIds = (block.buildings || []).flatMap((b) => b.floors.map((f) => f.id))
      const filter = buildTenantFilter(req)
      await RoomModel.updateMany(
        { ...filter, blockId: id, buildingId: { $nin: buildingIds, $exists: true, $ne: '' } },
        { $set: { buildingId: '', floorId: '' } },
      )
      await RoomModel.updateMany(
        { ...filter, blockId: id, floorId: { $nin: floorIds, $exists: true, $ne: '' } },
        { $set: { floorId: '' } },
      )
      await cacheDelPattern('cache:*/school/rooms*')
    }
    return updated
  },
  async remove(req: AuthRequest, id: string) {
    await blockBase.remove(req, id)
    await RoomModel.deleteMany({ ...buildTenantFilter(req), blockId: id })
    await cacheDelPattern('cache:*/school/rooms*')
  },
}

const roomBase = createAcademicService({
  model: RoomModel,
  resource: 'rooms',
  idPrefix: 'room',
  searchKeys: ['number', 'code', 'name', 'kind'],
  cachePatterns: ['cache:*/school/rooms*'],
  customFieldEntity: 'room',
  normalize: (data) => {
    if (data.number !== undefined) data.number = str(data.number)
    if (data.code !== undefined) data.code = str(data.code).toUpperCase()
    if (data.kind !== undefined && data.kind !== 'classroom') {
      data.gradeId = ''
      data.sectionId = ''
    }
    if (data.capacity === '' || data.capacity === null) data.capacity = undefined
    else if (data.capacity !== undefined) data.capacity = Number(data.capacity)
    return data
  },
})

async function assertUniqueRoomCode(req: AuthRequest, code: unknown, excludeId?: string) {
  const c = str(code).toUpperCase()
  if (!c) return
  const clash = await RoomModel.findOne({
    ...buildTenantFilter(req),
    code: c,
    ...(excludeId ? { id: { $ne: excludeId } } : {}),
  }).lean()
  if (clash) throw new AppError(400, `Resource/Room code "${c}" is already used by ${clash.name || clash.number}`)
}

export const roomService = {
  ...roomBase,
  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    return roomBase.list(req, { sortBy: 'number', ...query })
  },
  async create(req: AuthRequest, body: Record<string, unknown>) {
    if (body.code) await assertUniqueRoomCode(req, body.code)
    return roomBase.create(req, body)
  },
  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    if (body.code !== undefined) await assertUniqueRoomCode(req, body.code, id)
    return roomBase.update(req, id, body)
  },
  /** Creates one classroom per section of a grade, skipping sections that already have a room in this block. */
  async createForGrade(req: AuthRequest, body: Record<string, unknown>) {
    assertRole(req, SCHOOL_MANAGE_ROLES, 'manage rooms')
    const filter = buildTenantFilter(req)
    const blockId = str(body.blockId)
    const gradeId = str(body.gradeId)
    const block = await CampusBlockModel.findOne({ ...filter, id: blockId }).lean()
    if (!block) throw new AppError(404, 'Block not found')
    const grade = await SchoolClassModel.findOne({ ...filter, id: gradeId }).lean()
    if (!grade) throw new AppError(404, 'Grade not found')
    const existing = await RoomModel.find({ ...filter, blockId, gradeId }).lean()
    const taken = new Set(existing.map((r) => r.sectionId))
    const count = await RoomModel.countDocuments({ ...filter, blockId })
    const building = block.buildings[0]
    const floor = building?.floors[0]
    const letter = (block.name.match(/([A-Z])\s*$/)?.[1] ?? block.name.charAt(0) ?? 'R').toUpperCase()
    const created = []
    let n = count
    for (const section of grade.sections) {
      if (taken.has(section.id)) continue
      n += 1
      created.push(
        await roomBase.create(req, {
          number: `${letter}-${floor?.level ?? 0}-${String(n).padStart(2, '0')}`,
          kind: 'classroom',
          blockId,
          buildingId: building?.id ?? '',
          floorId: floor?.id ?? '',
          gradeId,
          sectionId: section.id,
          capacity: section.capacity,
          isSpecial: false,
        }),
      )
    }
    return created
  },
}

// ── Departments & subjects ────────────────────────────────────────────────────

const departmentBase = createAcademicService({
  model: DepartmentModel,
  resource: 'departments',
  idPrefix: 'dept',
  searchKeys: ['name'],
  cachePatterns: ['cache:*/school/departments*'],
  normalize: (data) => {
    if (data.name !== undefined) data.name = str(data.name)
    return data
  },
})

export const departmentService = {
  ...departmentBase,
  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    return departmentBase.list(req, { sortBy: 'name', ...query })
  },
  async create(req: AuthRequest, body: Record<string, unknown>) {
    const created = await departmentBase.create(req, body)
    const doc = created as unknown as { schoolId?: string; tenantId?: string }
    if (doc?.schoolId) await syncTeachingStaffRoles({ schoolId: doc.schoolId, tenantId: doc.tenantId })
    return created
  },
  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const updated = await departmentBase.update(req, id, body)
    const doc = updated as unknown as { schoolId?: string; tenantId?: string }
    if (doc?.schoolId) await syncTeachingStaffRoles({ schoolId: doc.schoolId, tenantId: doc.tenantId })
    return updated
  },
  async remove(req: AuthRequest, id: string) {
    await departmentBase.remove(req, id)
    await removeSubjectsWhere({ ...buildTenantFilter(req), departmentId: id })
  },
}

const subjectBase = createAcademicService({
  model: SubjectModel,
  resource: 'subjects',
  idPrefix: 'sub',
  searchKeys: ['name', 'code'],
  cachePatterns: ['cache:*/academics/subjects*', 'cache:*/academics/workload*', 'cache:*/school/setup*'],
  customFieldEntity: 'subject',
  normalize: (data) => {
    if (data.code !== undefined) data.code = str(data.code).toUpperCase()
    if (data.name !== undefined) data.name = str(data.name)
    if (data.requirementType !== undefined || data.optionGroup !== undefined) {
      const reqType = data.requirementType === 'optional' ? 'optional' : 'compulsory'
      data.requirementType = reqType
      data.optionGroup = reqType === 'optional' ? str(data.optionGroup) : ''
    }
    if (data.lessonsPerWeek !== undefined) data.lessonsPerWeek = Math.max(0, Number(data.lessonsPerWeek) || 0)
    if (data.order !== undefined) data.order = Number(data.order) || 0
    if (data.gradeLessons && typeof data.gradeLessons === 'object') {
      const cleaned: Record<string, number> = {}
      for (const [gid, count] of Object.entries(data.gradeLessons as Record<string, unknown>)) {
        cleaned[gid] = Math.max(0, Number(count) || 0)
      }
      data.gradeLessons = cleaned
    }
    if (data.departmentId === null) data.departmentId = ''
    if (Array.isArray(data.papers)) {
      data.papers = data.papers.map((p: Record<string, unknown>) => ({
        id: str(p.id) || uid('pap'),
        code: str(p.code),
        name: str(p.name),
        gradeIds: Array.isArray(p.gradeIds) ? p.gradeIds.map(str) : [],
      }))
    }
    return data
  },
})

async function assertUniqueCode(req: AuthRequest, code: unknown, excludeId?: string) {
  const c = str(code).toUpperCase()
  if (!c) throw new AppError(400, 'Subject code is required')
  const clash = await SubjectModel.findOne({
    ...buildTenantFilter(req),
    code: c,
    ...(excludeId ? { id: { $ne: excludeId } } : {}),
  }).lean()
  if (clash) throw new AppError(400, `Subject code ${c} is already used by ${clash.name}`)
}

export const subjectService = {
  ...subjectBase,
  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    return subjectBase.list(req, { sortBy: 'code', ...query })
  },
  async create(req: AuthRequest, body: Record<string, unknown>) {
    await assertUniqueCode(req, body.code)
    return subjectBase.create(req, body)
  },
  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    if (body.code !== undefined) await assertUniqueCode(req, body.code, id)
    return subjectBase.update(req, id, body)
  },
  async remove(req: AuthRequest, id: string) {
    await subjectBase.remove(req, id)
    await SubjectWorkloadModel.deleteMany({ ...buildTenantFilter(req), subjectId: id })
    await cacheDelPattern('cache:*/academics/workload*')
  },
}

// ── Workload ──────────────────────────────────────────────────────────────────

const workloadBase = createEntityService({
  model: SubjectWorkloadModel,
  resource: 'subject_workloads',
  searchKeys: ['subjectId', 'teacherId'],
  cachePatterns: ['cache:*/academics/workload*', 'cache:*/school/setup*'],
})

export const workloadService = {
  ...workloadBase,

  /** Rows enriched with per-grade section counts so totals reflect each subject's own grades. */
  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const { page, limit } = parseListQuery({ limit: 100, ...query })
    const filter = buildTenantFilter(req)
    const [rows, subjects, grades] = await Promise.all([
      SubjectWorkloadModel.find(filter).lean(),
      SubjectModel.find(filter).lean(),
      SchoolClassModel.find({ ...filter, status: 'active' }).lean(),
    ])
    const sectionsByGrade = new Map(grades.map((g) => [g.id, g.sections.length]))
    const subjectById = new Map(subjects.map((s) => [s.id, s]))
    const items = rows
      .filter((r) => subjectById.has(r.subjectId))
      .map((r) => {
        const subject = subjectById.get(r.subjectId)!
        const overrides = (r.sectionCountOverrides ?? {}) as Record<string, number>
        const gradeLessons = (subject.gradeLessons ?? {}) as Record<string, number>
        let sectionCount = 0
        let totalLessons = 0
        for (const gid of subject.gradeIds) {
          const secCount = overrides[gid] !== undefined ? Number(overrides[gid]) : (sectionsByGrade.get(gid) ?? 0)
          const lpw = gradeLessons[gid] !== undefined ? Number(gradeLessons[gid]) : (r.hoursPerWeek || subject.lessonsPerWeek || 0)
          sectionCount += secCount
          totalLessons += secCount * lpw
        }
        return { ...r, sectionCount, totalLessons }
      })
    return paginate(items, page, limit)
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    assertRole(req, WORKLOAD_APPROVER_ROLES, 'edit workload')
    const existing = await SubjectWorkloadModel.findOne({ id, ...buildTenantFilter(req) }).lean()
    if (!existing) throw new AppError(404, 'Workload row not found')
    const patch: Record<string, unknown> = {}
    if (body.teacherId !== undefined) patch.teacherId = str(body.teacherId)
    if (body.hoursPerWeek !== undefined) patch.hoursPerWeek = Math.max(0, Number(body.hoursPerWeek) || 0)
    if (body.lessonSplitPattern !== undefined) patch.lessonSplitPattern = str(body.lessonSplitPattern)
    if (body.sectionCountOverrides && typeof body.sectionCountOverrides === 'object') {
      const cleaned: Record<string, number> = {}
      for (const [gid, val] of Object.entries(body.sectionCountOverrides as Record<string, unknown>)) {
        if (val !== undefined && val !== null && val !== '') cleaned[gid] = Math.max(0, Number(val) || 0)
      }
      patch.sectionCountOverrides = cleaned
    }
    if (Array.isArray(body.allocations)) {
      patch.allocations = body.allocations.map((a: Record<string, unknown>) => ({
        id: str(a.id) || uid('alloc'),
        gradeId: a.gradeId ? str(a.gradeId) : undefined,
        sectionId: a.sectionId ? str(a.sectionId) : undefined,
        sectionName: a.sectionName ? str(a.sectionName) : undefined,
        groupLabel: a.groupLabel ? str(a.groupLabel) : undefined,
        teacherId: str(a.teacherId),
        lessons: Math.max(0, Number(a.lessons) || 0),
        splitClasses: a.splitClasses ? str(a.splitClasses) : undefined,
      }))
      const firstTeacher = (patch.allocations as Array<{ teacherId: string }>).find((a) => a.teacherId)?.teacherId
      if (firstTeacher && patch.teacherId === undefined) patch.teacherId = firstTeacher
    }
    if (Array.isArray(body.resourceRequirements)) {
      patch.resourceRequirements = body.resourceRequirements.map((r: Record<string, unknown>) => ({
        roomId: r.roomId ? str(r.roomId) : undefined,
        code: str(r.code).toUpperCase(),
        name: r.name ? str(r.name) : undefined,
        count: Math.max(1, Number(r.count) || 1),
      }))
    }
    const changed = Object.entries(patch).some(
      ([k, v]) => JSON.stringify((existing as Record<string, unknown>)[k]) !== JSON.stringify(v),
    )
    if (changed) {
      patch.hodApproval = null
      patch.principalApproval = null
    }
    const updated = await workloadBase.update(req, id, patch)
    await syncTeachingStaffRoles({ schoolId: existing.schoolId, tenantId: existing.tenantId })
    return updated
  },

  async approve(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const stage = str(body.stage)
    const approved = body.approved !== false
    const row = await SubjectWorkloadModel.findOne({ id, ...buildTenantFilter(req) }).lean()
    if (!row) throw new AppError(404, 'Workload row not found')
    const stamp = approved ? { by: req.user!.sub, at: new Date().toISOString() } : null
    if (stage === 'hod') {
      assertRole(req, WORKLOAD_APPROVER_ROLES, 'approve workload')
      return workloadBase.update(req, id, {
        hodApproval: stamp,
        ...(approved ? {} : { principalApproval: null }),
      })
    }
    if (stage === 'principal') {
      assertRole(req, SCHOOL_MANAGE_ROLES, 'sign off workload')
      if (approved && !row.hodApproval) throw new AppError(400, 'HOD approval is required first')
      return workloadBase.update(req, id, { principalApproval: stamp })
    }
    throw new AppError(400, 'stage must be hod or principal')
  },

  /** Creates rows for new subjects and removes rows whose subject no longer exists. */
  async sync(req: AuthRequest) {
    assertRole(req, WORKLOAD_APPROVER_ROLES, 'sync workload')
    const filter = buildTenantFilter(req)
    const [subjects, rows] = await Promise.all([
      SubjectModel.find(filter).lean(),
      SubjectWorkloadModel.find(filter).lean(),
    ])
    const subjectIds = new Set(subjects.map((s) => s.id))
    const have = new Set(rows.map((r) => r.subjectId))
    const orphanIds = rows.filter((r) => !subjectIds.has(r.subjectId)).map((r) => r.id)
    if (orphanIds.length) await SubjectWorkloadModel.deleteMany({ ...filter, id: { $in: orphanIds } })
    for (const s of subjects) {
      if (have.has(s.id)) continue
      await workloadBase.create(req, {
        id: uid('wl'),
        subjectId: s.id,
        teacherId: s.leadId ?? '',
        hoursPerWeek: s.lessonsPerWeek,
        hodApproval: null,
        principalApproval: null,
      })
    }
    await cacheDelPattern('cache:*/academics/workload*')
    return workloadService.list(req)
  },
}

// ── Grades (SchoolClass) helpers shared with schoolClass.service ──────────────

export function normalizeSection(raw: unknown) {
  const s = (raw ?? {}) as Record<string, unknown>
  const teacherIds = Array.isArray(s.classTeacherIds)
    ? s.classTeacherIds.map(str).filter(Boolean)
    : s.classTeacherId ? [str(s.classTeacherId)] : []
  return {
    id: str(s.id) || uid('sec'),
    name: str(s.name || 'A').toUpperCase(),
    classTeacherId: teacherIds[0] || (s.classTeacherId ? str(s.classTeacherId) : undefined),
    classTeacherName: s.classTeacherName ? str(s.classTeacherName) : undefined,
    classTeacherIds: teacherIds,
    coordinatorId: s.coordinatorId ? str(s.coordinatorId) : undefined,
    coordinatorName: s.coordinatorName ? str(s.coordinatorName) : undefined,
    capacity: s.capacity != null && s.capacity !== '' ? Number(s.capacity) : undefined,
    capacityMode: s.capacityMode === 'dynamic' ? 'dynamic' : 'fixed',
    customFields: (s.customFields && typeof s.customFields === 'object' ? s.customFields : {}) as Record<
      string,
      unknown
    >,
  }
}

/** Auto-sums section seat counts onto the parent grade when child sections exist. */
export function computeGradeCapacity(
  gradeMode: unknown,
  sections: Array<{ capacityMode?: string; capacity?: number }>,
  fallbackCapacity?: unknown,
): number | undefined {
  if (gradeMode === 'dynamic') return undefined
  if (sections.length === 0) {
    return fallbackCapacity != null && fallbackCapacity !== '' ? Number(fallbackCapacity) : undefined
  }
  if (sections.some((s) => s.capacityMode !== 'fixed')) return undefined
  return sections.reduce((sum, s) => sum + (Number(s.capacity) || 0), 0)
}

/** Clears room links to sections that no longer exist on a grade. */
export async function pruneRoomLinks(req: AuthRequest, gradeId: string, sectionIds: string[] | null) {
  const filter = buildTenantFilter(req)
  const q: Record<string, unknown> = { ...filter, gradeId }
  if (sectionIds) q.sectionId = { $nin: sectionIds }
  await RoomModel.updateMany(q, { $set: sectionIds ? { sectionId: '' } : { gradeId: '', sectionId: '' } })
  await cacheDelPattern('cache:*/school/rooms*')
}

// ── Additional Staff Duties ───────────────────────────────────────────────────

const dutyBase = createEntityService({
  model: StaffDutyModel,
  resource: 'staff_duties',
  searchKeys: ['dutyType', 'staffId', 'notes'],
  cachePatterns: ['cache:*/academics/staff-duties*', 'cache:*/school/setup*'],
  beforeCreate: (data) => ({
    ...data,
    id: str(data.id) || uid('duty'),
    staffId: str(data.staffId),
    dutyType: str(data.dutyType) || 'Assembly',
    dayPattern: str(data.dayPattern) || 'Weekly',
    slotsPerWeek: Math.max(1, Number(data.slotsPerWeek) || 1),
    minutesPerSlot: Math.max(5, Number(data.minutesPerSlot) || 30),
    divisionId: str(data.divisionId),
    notes: str(data.notes),
  }),
})

export const staffDutyService = {
  ...dutyBase,
  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    return dutyBase.list(req, { limit: 100, ...query })
  },
  async create(req: AuthRequest, body: Record<string, unknown>) {
    assertRole(req, WORKLOAD_APPROVER_ROLES, 'manage staff duties')
    return dutyBase.create(req, body)
  },
  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    assertRole(req, WORKLOAD_APPROVER_ROLES, 'manage staff duties')
    return dutyBase.update(req, id, body)
  },
  async remove(req: AuthRequest, id: string) {
    assertRole(req, WORKLOAD_APPROVER_ROLES, 'manage staff duties')
    return dutyBase.remove(req, id)
  },
}
