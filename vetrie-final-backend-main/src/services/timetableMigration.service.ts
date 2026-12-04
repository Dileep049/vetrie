import { v4 as uuidv4 } from 'uuid'
import { AcademicYearModel } from '../models/AcademicYear.js'
import { RoomModel } from '../models/Room.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { SubjectModel } from '../models/Subject.js'
import { TimetableModel } from '../models/Timetable.js'
import { TimetableAuditLogModel } from '../models/TimetableAuditLog.js'
import { TimetableVersionModel, type ITimetableVersion } from '../models/TimetableVersion.js'
import { withTimestamps } from '../models/base.js'
import { logger } from '../config/logger.js'

const MISSING_VERSION_FILTER = {
  $or: [{ timetableVersionId: { $exists: false } }, { timetableVersionId: null }, { timetableVersionId: '' }],
}

async function resolveTargetAcademicYear(schoolId: string) {
  return (
    (await AcademicYearModel.findOne({ schoolId, isCurrent: true }).lean()) ??
    (await AcademicYearModel.findOne({ schoolId, status: 'active' }).sort({ createdAt: -1 }).lean()) ??
    (await AcademicYearModel.findOne({ schoolId }).sort({ createdAt: -1 }).lean())
  )
}

/**
 * Ensures any legacy TimetableSlot records without a timetableVersionId for the given school
 * are attached to an active TimetableVersion for the current AcademicYear (creating one if needed).
 */
export async function ensureSchoolDefaultVersion(tenantId: string, schoolId: string): Promise<string | null> {
  if (!schoolId) return null

  const hasLegacySlots = await TimetableModel.exists({
    schoolId,
    ...(tenantId ? { tenantId } : {}),
    ...MISSING_VERSION_FILTER,
  })
  if (!hasLegacySlots) return null

  const year = await resolveTargetAcademicYear(schoolId)
  const academicYearId = year?.id || 'ay-default'
  const yearLabel = year?.label || new Date().getFullYear().toString()

  let activeVersion: ITimetableVersion | null = await TimetableVersionModel.findOne({
    schoolId,
    academicYearId,
    status: { $in: ['active', 'published'] },
  })
    .sort({ versionNumber: -1 })
    .lean()

  const now = new Date().toISOString()
  let activeVersionId = activeVersion?.id

  if (!activeVersionId) {
    const latest = await TimetableVersionModel.findOne({ schoolId, academicYearId })
      .sort({ versionNumber: -1 })
      .lean()
    const nextNum = (latest?.versionNumber ?? 0) + 1
    const created = withTimestamps({
      id: `ttv-${uuidv4().slice(0, 8)}`,
      tenantId: tenantId || year?.tenantId || '',
      schoolId,
      academicYearId,
      divisionId: '',
      name: `${yearLabel} Main v${nextNum}`,
      versionNumber: nextNum,
      status: 'active' as const,
      effectiveFrom: year?.start || undefined,
      effectiveTo: year?.end || undefined,
      publishedBy: 'system-migration',
      publishedAt: now,
    })
    await TimetableVersionModel.create(created)
    await TimetableAuditLogModel.create(
      withTimestamps({
        id: `ttal-${uuidv4().slice(0, 8)}`,
        tenantId: created.tenantId,
        schoolId,
        timetableVersionId: created.id,
        action: 'version_published',
        actorId: 'system-migration',
        entityType: 'timetable_version',
        entityId: created.id,
        newValues: { status: 'active', name: created.name, migratedLegacySlots: true },
        reason: 'Auto-created default active timetable version for legacy slots',
      }),
    )
    activeVersion = created
    activeVersionId = created.id
  }

  const [legacySlots, classes, subjects, rooms] = await Promise.all([
    TimetableModel.find({ schoolId, ...MISSING_VERSION_FILTER }).lean(),
    SchoolClassModel.find({ schoolId, status: 'active' }).lean(),
    SubjectModel.find({ schoolId }).lean(),
    RoomModel.find({ schoolId }).lean(),
  ])

  const classMap = new Map(
    classes.map((c) => [(c.gradeLabel || c.name).trim().toLowerCase(), c]),
  )
  const subjectMap = new Map(
    subjects.flatMap((s) => [
      [s.name.trim().toLowerCase(), s],
      [s.code.trim().toLowerCase(), s],
    ]),
  )
  const roomMap = new Map<string, (typeof rooms)[number]>()
  for (const r of rooms) {
    if (r.number) roomMap.set(r.number.trim().toLowerCase(), r)
    if (r.code) roomMap.set(r.code.trim().toLowerCase(), r)
    if (r.name) roomMap.set(r.name.trim().toLowerCase(), r)
  }

  await Promise.all(
    legacySlots.map(async (slot) => {
      const cls = classMap.get(String(slot.class || '').trim().toLowerCase())
      const sec = cls?.sections?.find(
        (s) => s.name.trim().toLowerCase() === String(slot.section || '').trim().toLowerCase(),
      )
      const sub = subjectMap.get(String(slot.subject || '').trim().toLowerCase())
      const rm = slot.room ? roomMap.get(String(slot.room).trim().toLowerCase()) : undefined

      await TimetableModel.updateOne(
        { id: slot.id },
        {
          $set: {
            timetableVersionId: activeVersionId,
            academicYearId: slot.academicYearId || academicYearId,
            ...(cls && !slot.classId ? { classId: cls.id } : {}),
            ...(sec && !slot.sectionId ? { sectionId: sec.id } : {}),
            ...(sub && !slot.subjectId ? { subjectId: sub.id } : {}),
            ...(rm && !slot.roomId ? { roomId: rm.id } : {}),
            isLocked: Boolean(slot.isLocked),
            updatedAt: now,
          },
        },
      )
    }),
  )

  return activeVersionId
}

/**
 * Startup-safe migration helper: attaches any un-versioned TimetableSlots across all schools
 * to a default active TimetableVersion.
 */
export async function ensureDefaultTimetableVersions(): Promise<void> {
  try {
    const groups = await TimetableModel.aggregate<{ _id: { tenantId: string; schoolId: string } }>([
      { $match: MISSING_VERSION_FILTER },
      { $group: { _id: { tenantId: '$tenantId', schoolId: '$schoolId' } } },
    ])

    for (const group of groups) {
      const { tenantId, schoolId } = group._id
      if (!schoolId) continue
      const versionId = await ensureSchoolDefaultVersion(tenantId || '', schoolId)
      if (versionId) {
        logger.info(`Migrated legacy timetable slots for school ${schoolId} into version ${versionId}`)
      }
    }
  } catch (err) {
    logger.warn('Timetable version migration check skipped or failed', err)
  }
}
