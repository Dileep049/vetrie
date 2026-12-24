import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { GradebookMembershipModel } from '../models/GradebookMembership.js'
import { SchoolClassModel, type IClassSection } from '../models/SchoolClass.js'
import { StaffModel } from '../models/Staff.js'
import { StudentModel } from '../models/Student.js'
import { AppError } from '../utils/response.js'
import { createEntityService } from './base/entity.service.js'
import { cacheDelPattern } from '../config/redis.js'
import { AcademicYearModel } from '../models/AcademicYear.js'
import { SubjectModel } from '../models/Subject.js'
import { computeGradeCapacity, normalizeSection, pruneRoomLinks } from './academicSetup.service.js'
import { validateCustomFields } from './customField.service.js'
import { syncTeachingStaffRoles } from './hrRoleSync.service.js'
import { invalidateStudentSyncCaches } from './studentSynchronization.service.js'
import { validateTeacherEligibility } from './academicMapping.service.js'

const MANAGE_ROLES = new Set(['admin', 'super_admin', 'principal', 'hod', 'teacher'])

const base = createEntityService({
  model: SchoolClassModel,
  resource: 'school_classes',
  searchKeys: ['name', 'gradeLabel', 'academicYear'],
  cachePatterns: ['cache:*/school/classes*', 'cache:*/school_classes*', 'cache:*/school/setup*'],
  beforeCreate: (data) => {
    const sections = Array.isArray(data.sections) ? data.sections.map(normalizeSection) : []
    data.sections = sections
    data.capacity = computeGradeCapacity(data.capacityMode, sections, data.capacity)
    data.name = String(data.name || data.gradeLabel || '').trim()
    data.gradeLabel = String(data.gradeLabel || data.name || '').trim()
    data.academicYear = String(data.academicYear || new Date().getFullYear()).trim()
    data.status = data.status === 'archived' ? 'archived' : 'active'
    return data
  },
})

/** Links the legacy academicYear label to the AcademicYear entity and validates custom fields. */
async function prepareGradeBody(req: AuthRequest, body: Record<string, unknown>) {
  const next = { ...body }
  if (next.academicYearId) {
    const year = await AcademicYearModel.findOne({
      ...buildTenantFilter(req),
      id: String(next.academicYearId),
    }).lean()
    if (!year) throw new AppError(400, 'Academic year not found')
    next.academicYear = year.label
  }
  if (next.customFields !== undefined) {
    next.customFields = await validateCustomFields(req, 'grade', next.customFields)
  }
  if (Array.isArray(next.sections)) {
    next.sections = await Promise.all(
      next.sections.map(async (raw) => {
        const s = raw as Record<string, unknown>
        if (s.customFields === undefined) return s
        return { ...s, customFields: await validateCustomFields(req, 'section', s.customFields) }
      }),
    )
  }
  return next
}

function assertCanManage(req: AuthRequest) {
  const role = req.user?.role
  if (!role || !MANAGE_ROLES.has(role)) {
    throw new AppError(403, 'Not allowed to manage classes')
  }
}

async function syncStudentStaff(
  tenantFilter: Record<string, unknown>,
  className: string,
  sectionName: string,
  section: IClassSection,
) {
  let resolvedTeacherName = section.classTeacherName
  if (section.classTeacherId) {
    const staff = await StaffModel.findOne({ id: section.classTeacherId })
      .select('firstName lastName')
      .lean()
    if (staff) {
      resolvedTeacherName = `${staff.firstName} ${staff.lastName}`.trim()
    }
  }
  const now = new Date().toISOString()
  const patch: Record<string, unknown> = { updatedAt: now }
  const unset: Record<string, string> = {}

  if (section.classTeacherId) {
    patch.classTeacherId = section.classTeacherId
    patch.classTeacherName = resolvedTeacherName || section.classTeacherName
  } else {
    unset.classTeacherId = ''
    unset.classTeacherName = ''
  }

  if (section.coordinatorId) {
    patch.sectionCoordinatorId = section.coordinatorId
    patch.sectionCoordinatorName = section.coordinatorName
  } else {
    unset.sectionCoordinatorId = ''
    unset.sectionCoordinatorName = ''
  }

  await StudentModel.updateMany(
    { ...tenantFilter, class: className, section: sectionName, status: 'active' },
    {
      $set: patch,
      ...(Object.keys(unset).length ? { $unset: unset } : {}),
    },
  )
  await invalidateStudentSyncCaches()
}

async function validateGradeStructure(
  req: AuthRequest,
  body: Record<string, unknown>,
  excludeId?: string,
) {
  const tenantFilter = buildTenantFilter(req)
  const label = String(body.gradeLabel ?? body.name ?? '').trim()
  if (!label) throw new AppError(400, 'Year/Grade name is required')

  const divisionId = body.divisionId ? String(body.divisionId) : undefined
  const clashQuery: Record<string, unknown> = {
    ...tenantFilter,
    status: 'active',
    gradeLabel: { $regex: `^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    ...(excludeId ? { id: { $ne: excludeId } } : {}),
  }
  if (divisionId) clashQuery.divisionId = divisionId
  if (body.academicYearId) clashQuery.academicYearId = String(body.academicYearId)

  const duplicateGrade = await SchoolClassModel.findOne(clashQuery).lean()
  if (duplicateGrade) {
    throw new AppError(400, `Duplicate grade "${label}" already exists`)
  }

  const sections = Array.isArray(body.sections) ? body.sections : []
  const seenSections = new Set<string>()
  const gradeMode = body.capacityMode === 'dynamic' ? 'dynamic' : 'fixed'

  for (const raw of sections) {
    const s = (raw ?? {}) as Record<string, unknown>
    const secName = String(s.name || '').trim().toUpperCase()
    if (!secName) throw new AppError(400, 'Section name is required')
    if (seenSections.has(secName)) {
      throw new AppError(400, `Duplicate section "${secName}" in grade "${label}"`)
    }
    seenSections.add(secName)

    const secMode = s.capacityMode === 'dynamic' ? 'dynamic' : 'fixed'
    if (gradeMode === 'dynamic' && secMode === 'fixed') {
      throw new AppError(
        400,
        `${label} (${secName}): A Dynamic Year/Grade cannot have Fixed-seat sections.`,
      )
    }
  }
}

export const schoolClassService = {
  ...base,

  async create(req: AuthRequest, body: Record<string, unknown>) {
    assertCanManage(req)
    const prepared = await prepareGradeBody(req, body)
    if (Array.isArray(prepared.sections)) {
      prepared.sections = prepared.sections.map(normalizeSection)
    }
    await validateGradeStructure(req, prepared)
    const created = await base.create(req, prepared)
    const doc = created as unknown as { schoolId?: string; tenantId?: string }
    if (doc?.schoolId) {
      await syncTeachingStaffRoles({ schoolId: doc.schoolId, tenantId: doc.tenantId })
    }
    return created
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    assertCanManage(req)
    const tenantFilter = buildTenantFilter(req)
    const existing = await SchoolClassModel.findOne({ id, ...tenantFilter }).lean()
    if (!existing) throw new AppError(404, 'Class not found')

    if (body.gradeLabel !== undefined || body.name !== undefined) {
      const label = String(body.gradeLabel ?? body.name ?? existing.gradeLabel).trim()
      body.name = label
      body.gradeLabel = label
    }
    if (body.academicYear !== undefined) {
      body.academicYear = String(body.academicYear).trim()
    }
    body = await prepareGradeBody(req, body)
    if (Array.isArray(body.sections)) {
      body.sections = body.sections.map(normalizeSection)
    }
    const effectiveSections = (body.sections as Array<{ capacityMode?: string; capacity?: number }>) ?? existing.sections ?? []
    const effectiveMode = body.capacityMode ?? existing.capacityMode
    body.capacity = computeGradeCapacity(effectiveMode, effectiveSections, body.capacity ?? existing.capacity)

    await validateGradeStructure(
      req,
      {
        ...existing,
        ...body,
        sections: effectiveSections,
      },
      id,
    )

    const updated = await base.update(req, id, body)
    await syncTeachingStaffRoles({ schoolId: existing.schoolId, tenantId: existing.tenantId })
    if (Array.isArray(body.sections)) {
      await pruneRoomLinks(req, id, (body.sections as Array<{ id: string }>).map((s) => s.id))
      const clsLabel = String(
        (updated as { gradeLabel?: string; name?: string }).gradeLabel ||
          (updated as { name?: string }).name ||
          existing.gradeLabel ||
          existing.name,
      )
      for (const sec of (updated as { sections?: IClassSection[] }).sections || []) {
        await syncStudentStaff(tenantFilter, clsLabel, sec.name, sec)
      }
    }
    const oldLabel = existing.gradeLabel || existing.name
    const newLabel = String(
      (updated as { gradeLabel?: string; name?: string }).gradeLabel
        || (updated as { name?: string }).name
        || oldLabel,
    )
    if (oldLabel !== newLabel) {
      await StudentModel.updateMany(
        { ...tenantFilter, class: oldLabel },
        { $set: { class: newLabel, updatedAt: new Date().toISOString() } },
      )
      await cacheDelPattern('cache:*/school/students*')
    }
    return updated
  },

  async remove(req: AuthRequest, id: string) {
    assertCanManage(req)
    await base.remove(req, id)
    await pruneRoomLinks(req, id, null)
    await SubjectModel.updateMany(
      { ...buildTenantFilter(req), gradeIds: id },
      { $pull: { gradeIds: id } },
    )
  },

  async listCatalog(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const items = await SchoolClassModel.find({ ...tenantFilter, status: 'active' })
      .sort({ gradeLabel: 1 })
      .lean()
    return items.flatMap((cls) =>
      (cls.sections || []).map((sec) => ({
        classId: cls.id,
        sectionId: sec.id,
        class: cls.gradeLabel || cls.name,
        section: sec.name,
        academicYear: cls.academicYear,
        classTeacherId: sec.classTeacherId,
        classTeacherName: sec.classTeacherName,
        coordinatorId: sec.coordinatorId,
        coordinatorName: sec.coordinatorName,
      })),
    )
  },

  async updateSectionStaff(
    req: AuthRequest,
    classId: string,
    sectionId: string,
    body: Record<string, unknown>,
  ) {
    assertCanManage(req)
    const tenantFilter = buildTenantFilter(req)
    const doc = await SchoolClassModel.findOne({ id: classId, ...tenantFilter })
    if (!doc) throw new AppError(404, 'Class not found')
    const sections = [...(doc.sections || [])]
    const idx = sections.findIndex((s) => s.id === sectionId)
    if (idx < 0) throw new AppError(404, 'Section not found')
    const current = sections[idx]
    const nextName = body.name !== undefined
      ? String(body.name || '').trim().toUpperCase()
      : current.name
    if (!nextName) throw new AppError(400, 'Section name is required')
    if (
      nextName !== current.name
      && (doc.sections || []).some((s) => s.id !== sectionId && s.name.toUpperCase() === nextName)
    ) {
      throw new AppError(400, `Section ${nextName} already exists`)
    }
    const className = doc.gradeLabel || doc.name
    if (body.classTeacherId) {
      const ct = await validateTeacherEligibility(tenantFilter, {
        teacherId: String(body.classTeacherId),
        classId,
        className,
        sectionName: nextName,
        academicYear: doc.academicYear,
        roleFilter: 'class_teacher',
      })
      body.classTeacherName = `${ct.firstName} ${ct.lastName}`.trim()
    }
    if (body.coordinatorId) {
      const coord = await validateTeacherEligibility(tenantFilter, {
        teacherId: String(body.coordinatorId),
        classId,
        className,
        sectionName: nextName,
        academicYear: doc.academicYear,
        roleFilter: 'coordinator',
      })
      body.coordinatorName = `${coord.firstName} ${coord.lastName}`.trim()
    }

    const next: IClassSection = {
      ...current,
      name: nextName,
      classTeacherId: body.classTeacherId !== undefined
        ? (body.classTeacherId ? String(body.classTeacherId) : undefined)
        : current.classTeacherId,
      classTeacherName: body.classTeacherName !== undefined
        ? (body.classTeacherName ? String(body.classTeacherName) : undefined)
        : current.classTeacherName,
      coordinatorId: body.coordinatorId !== undefined
        ? (body.coordinatorId ? String(body.coordinatorId) : undefined)
        : current.coordinatorId,
      coordinatorName: body.coordinatorName !== undefined
        ? (body.coordinatorName ? String(body.coordinatorName) : undefined)
        : current.coordinatorName,
      capacity: body.capacity !== undefined
        ? (body.capacity != null && body.capacity !== '' ? Number(body.capacity) : undefined)
        : current.capacity,
    }
    sections[idx] = next
    doc.sections = sections
    doc.capacity = computeGradeCapacity(doc.capacityMode, sections, doc.capacity)
    doc.updatedAt = new Date().toISOString()
    await doc.save()

    if (current.name !== next.name) {
      await Promise.all([
        StudentModel.updateMany(
          { ...tenantFilter, class: className, section: current.name },
          { $set: { section: next.name, updatedAt: new Date().toISOString() } },
        ),
        GradebookMembershipModel.updateMany(
          { ...tenantFilter, classId, sectionId },
          { $set: { sectionName: next.name, updatedAt: new Date().toISOString() } },
        ),
      ])
    }
    await syncTeachingStaffRoles({ schoolId: doc.schoolId, tenantId: doc.tenantId })
    await syncStudentStaff(tenantFilter, className, next.name, next)
    await cacheDelPattern('cache:*/school/classes*')
    return doc.toObject()
  },

  async addSection(req: AuthRequest, classId: string, body: Record<string, unknown>) {
    assertCanManage(req)
    const tenantFilter = buildTenantFilter(req)
    const doc = await SchoolClassModel.findOne({ id: classId, ...tenantFilter })
    if (!doc) throw new AppError(404, 'Class not found')
    const name = String(body.name || '').trim().toUpperCase()
    if (!name) throw new AppError(400, 'Section name is required')
    if ((doc.sections || []).some((s) => s.name.toUpperCase() === name)) {
      throw new AppError(400, `Section ${name} already exists`)
    }
    const section: IClassSection = {
      id: `sec-${uuidv4().slice(0, 8)}`,
      name,
      classTeacherId: body.classTeacherId ? String(body.classTeacherId) : undefined,
      classTeacherName: body.classTeacherName ? String(body.classTeacherName) : undefined,
      coordinatorId: body.coordinatorId ? String(body.coordinatorId) : undefined,
      coordinatorName: body.coordinatorName ? String(body.coordinatorName) : undefined,
      capacityMode: doc.capacityMode === 'dynamic' ? 'dynamic' : 'fixed',
      capacity: body.capacity != null ? Number(body.capacity) : (doc.capacityMode === 'dynamic' ? undefined : 30),
    }
    doc.sections = [...(doc.sections || []), section]
    doc.capacity = computeGradeCapacity(doc.capacityMode, doc.sections, doc.capacity)
    doc.updatedAt = new Date().toISOString()
    await doc.save()
    await syncTeachingStaffRoles({ schoolId: doc.schoolId, tenantId: doc.tenantId })
    await syncStudentStaff(tenantFilter, doc.gradeLabel || doc.name, section.name, section)
    await cacheDelPattern('cache:*/school/classes*')
    return doc.toObject()
  },
}
