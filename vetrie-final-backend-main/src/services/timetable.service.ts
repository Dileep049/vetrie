import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter, resolveSchoolScope } from '../middleware/tenantScope.js'
import { AcademicYearModel } from '../models/AcademicYear.js'
import { BellScheduleModel, type IBellSchedule } from '../models/BellSchedule.js'
import { RoomModel } from '../models/Room.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { StaffModel } from '../models/Staff.js'
import { StaffDutyModel } from '../models/StaffDuty.js'
import { StudentModel } from '../models/Student.js'
import { SubjectModel } from '../models/Subject.js'
import { SubjectWorkloadModel } from '../models/SubjectWorkload.js'
import { SubstitutionDeliveryRecordModel } from '../models/SubstitutionDeliveryRecord.js'
import { SubstitutionRequestModel } from '../models/SubstitutionRequest.js'
import { TimetableModel, type ITimetableSlot } from '../models/Timetable.js'
import {
  TimetableAuditLogModel,
  type TimetableAuditAction,
} from '../models/TimetableAuditLog.js'
import { TimetableVersionModel, type ITimetableVersion, type TimetableVersionStatus } from '../models/TimetableVersion.js'
import { ParentModel } from '../models/Parent.js'
import { withTimestamps } from '../models/base.js'
import { cacheDelPattern, cacheGet, cacheSet } from '../config/redis.js'
import { AppError, paginate, parseListQuery, searchFilter, sortItems } from '../utils/response.js'
import { createEntityService } from './base/entity.service.js'
import { assertRole } from './base/schoolScope.js'
import { resolveStudentIdForUser } from './studentAuth.service.js'
import { ensureSchoolDefaultVersion } from './timetableMigration.service.js'

export const TIMETABLE_MANAGE_ROLES = new Set(['super_admin', 'admin', 'principal', 'hod'])

const IMMUTABLE_VERSION_STATUSES = new Set<TimetableVersionStatus>([
  'published',
  'active',
  'superseded',
  'archived',
])

const PUBLISHED_READ_STATUSES: TimetableVersionStatus[] = ['active', 'published']

const INDEX_TO_DAY = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const

const DEFAULT_WORKING_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

function deriveWorkingDaysList(bell: IBellSchedule | null, yearWeekends?: boolean[]): string[] {
  if (bell?.dayTimings?.length) {
    const days = bell.dayTimings
      .filter((dt) => dt.enabled && dt.dayIndex >= 0 && dt.dayIndex <= 6)
      .sort((a, b) => a.dayIndex - b.dayIndex)
      .map((dt) => INDEX_TO_DAY[dt.dayIndex])
    if (days.length > 0) return days
  }
  if (Array.isArray(bell?.workingDays) && bell.workingDays.length === 7) {
    const days = bell.workingDays
      .map((enabled, idx) => (enabled ? INDEX_TO_DAY[idx] : null))
      .filter((d): d is (typeof INDEX_TO_DAY)[number] => Boolean(d))
    if (days.length > 0) return days
  }
  if (Array.isArray(yearWeekends) && yearWeekends.length === 7) {
    const days = yearWeekends
      .map((isWeekend, idx) => (!isWeekend ? INDEX_TO_DAY[idx] : null))
      .filter((d): d is (typeof INDEX_TO_DAY)[number] => Boolean(d))
    if (days.length > 0) return days
  }
  return [...DEFAULT_WORKING_DAYS]
}

function formatLocalDateYmd(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

async function resolvePersonalScheduleContext(req: AuthRequest, query: Record<string, unknown> = {}) {
  await ensureMigratedForRequest(req)
  const tenantFilter = buildTenantFilter(req)
  const currentYear = await resolveCurrentAcademicYear(tenantFilter)

  const versionQuery: Record<string, unknown> = {
    ...tenantFilter,
    status: { $in: PUBLISHED_READ_STATUSES },
  }
  if (currentYear) versionQuery.academicYearId = currentYear.id

  const activeVersions = await TimetableVersionModel.find(versionQuery)
    .sort({ versionNumber: -1, createdAt: -1 })
    .lean()
  const activeVersion = activeVersions[0] ?? null
  const activeVersionIds = activeVersions.map((v) => v.id)

  const role = req.user?.role || ''
  let slots: ITimetableSlot[] = []
  let divisionId: string | undefined
  let meta: Record<string, unknown> = { role }

  if (role === 'student' || role === 'parent') {
    let targetStudentId: string | null = null
    if (role === 'student') {
      targetStudentId = await resolveStudentIdForUser({
        sub: req.user?.sub || '',
        email: req.user?.email,
        role,
        studentId: req.user?.studentId,
      })
    } else {
      const parent = await ParentModel.findOne({
        ...tenantFilter,
        $or: [
          { id: req.user?.sub },
          ...(req.user?.email ? [{ email: req.user.email.toLowerCase() }] : []),
        ],
      }).lean()
      const requestedChildId = str(query.studentId)
      if (parent?.childrenIds?.length) {
        targetStudentId =
          requestedChildId && parent.childrenIds.includes(requestedChildId)
            ? requestedChildId
            : parent.childrenIds[0]
      }
    }

    const student = targetStudentId
      ? await StudentModel.findOne({ ...tenantFilter, id: targetStudentId }).lean()
      : null

    if (student) {
      const classDoc = await SchoolClassModel.findOne({
        ...tenantFilter,
        status: 'active',
        $or: [{ gradeLabel: student.class }, { name: student.class }],
      }).lean()
      divisionId = classDoc?.divisionId
      const sectionDoc = classDoc?.sections?.find(
        (s) => s.name.trim().toLowerCase() === String(student.section || '').trim().toLowerCase(),
      )

      if (activeVersionIds.length > 0) {
        const classMatch =
          classDoc && sectionDoc
            ? {
                $or: [
                  { classId: classDoc.id, sectionId: sectionDoc.id },
                  { class: student.class, section: student.section },
                ],
              }
            : { class: student.class, section: student.section }

        slots = await TimetableModel.find({
          ...tenantFilter,
          timetableVersionId: { $in: activeVersionIds },
          ...classMatch,
        }).lean()
      }

      meta = {
        role,
        studentId: student.id,
        label: `${student.firstName} ${student.lastName} · Class ${student.class}-${student.section}`,
        class: student.class,
        section: student.section,
      }
    }
  } else {
    const staff = await StaffModel.findOne({
      ...tenantFilter,
      $or: [
        { id: req.user?.sub },
        ...(req.user?.email ? [{ email: req.user.email }] : []),
      ],
    }).lean()

    const teacherIds = [...new Set([staff?.id, req.user?.sub].filter((x): x is string => Boolean(x)))]
    if (activeVersionIds.length > 0 && teacherIds.length > 0) {
      slots = await TimetableModel.find({
        ...tenantFilter,
        timetableVersionId: { $in: activeVersionIds },
        teacherId: { $in: teacherIds },
      }).lean()
    }

    meta = {
      role,
      staffId: staff?.id,
      label: staff ? `${staff.firstName} ${staff.lastName || ''}`.trim() : req.user?.email || 'Faculty',
    }
  }

  const bellSchedule = currentYear
    ? await resolveBellScheduleForSlot(tenantFilter, currentYear.id, divisionId)
    : null
  const workingDays = deriveWorkingDaysList(bellSchedule, currentYear?.weekends)

  slots.sort((a, b) => {
    const dDiff = (DAY_TO_INDEX[a.dayOfWeek] ?? 99) - (DAY_TO_INDEX[b.dayOfWeek] ?? 99)
    return dDiff !== 0 ? dDiff : a.period - b.period
  })

  return {
    role,
    version: activeVersion,
    academicYear: currentYear,
    bellSchedule,
    workingDays,
    slots,
    meta,
  }
}

const DAY_TO_INDEX: Record<string, number> = {
  monday: 0,
  tuesday: 1,
  wednesday: 2,
  thursday: 3,
  friday: 4,
  saturday: 5,
  sunday: 6,
}

const DAY_ALIASES: Array<{ index: number; tokens: string[] }> = [
  { index: 0, tokens: ['monday', 'mon'] },
  { index: 1, tokens: ['tuesday', 'tue', 'tues'] },
  { index: 2, tokens: ['wednesday', 'wed'] },
  { index: 3, tokens: ['thursday', 'thu', 'thur', 'thurs'] },
  { index: 4, tokens: ['friday', 'fri'] },
  { index: 5, tokens: ['saturday', 'sat'] },
  { index: 6, tokens: ['sunday', 'sun'] },
]

export interface SlotWarning {
  code: string
  field: string
  message: string
}

const base = createEntityService({
  model: TimetableModel,
  resource: 'timetable',
  searchKeys: ['subject', 'teacherName', 'room'],
  cachePatterns: ['cache:*/academics/timetable*', 'cache:*/school/students*'],
})

function str(v: unknown): string {
  return v === undefined || v === null ? '' : String(v).trim()
}

function toMinutes(hhmm: string): number {
  const parts = hhmm.split(':').map(Number)
  if (parts.length !== 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) return -1
  return parts[0] * 60 + parts[1]
}

async function invalidateTimetableCaches() {
  await Promise.all([
    cacheDelPattern('cache:*/academics/timetable*'),
    cacheDelPattern('cache:*/school/students*'),
    cacheDelPattern('timetable:analytics:*'),
  ])
}

async function writeAuditLog(
  req: AuthRequest,
  params: {
    tenantId: string
    schoolId: string
    timetableVersionId: string
    action: TimetableAuditAction
    entityType: 'timetable_version' | 'timetable_slot'
    entityId: string
    previousValues?: Record<string, unknown>
    newValues?: Record<string, unknown>
    reason?: string
  },
) {
  await TimetableAuditLogModel.create(
    withTimestamps({
      id: `ttal-${uuidv4().slice(0, 8)}`,
      tenantId: params.tenantId,
      schoolId: params.schoolId,
      timetableVersionId: params.timetableVersionId,
      action: params.action,
      actorId: req.user?.sub || req.user?.email || 'system',
      entityType: params.entityType,
      entityId: params.entityId,
      previousValues: params.previousValues,
      newValues: params.newValues,
      reason: params.reason,
    }),
  )
}

async function ensureMigratedForRequest(req: AuthRequest) {
  const scope = resolveSchoolScope(req)
  if (scope.schoolId) {
    await ensureSchoolDefaultVersion(scope.tenantId || '', scope.schoolId)
  }
}

async function resolveCurrentAcademicYear(tenantFilter: Record<string, unknown>) {
  return (
    (await AcademicYearModel.findOne({ ...tenantFilter, isCurrent: true }).lean()) ??
    (await AcademicYearModel.findOne({ ...tenantFilter, status: 'active' }).sort({ createdAt: -1 }).lean()) ??
    (await AcademicYearModel.findOne(tenantFilter).sort({ createdAt: -1 }).lean())
  )
}

async function resolveBellScheduleForSlot(
  tenantFilter: Record<string, unknown>,
  academicYearId: string,
  divisionId?: string,
): Promise<IBellSchedule | null> {
  if (!academicYearId) return null
  const schedules = await BellScheduleModel.find({ ...tenantFilter, academicYearId }).lean()
  if (!schedules.length) return null
  if (divisionId) {
    const divMatch = schedules.find((s) => s.divisionId === divisionId)
    if (divMatch) return divMatch
  }
  return schedules.find((s) => !s.divisionId) ?? schedules[0]
}

function checkBellScheduleBounds(
  bell: IBellSchedule | null,
  dayOfWeek: string,
  period: number,
) {
  if (!bell) return
  const dayIdx = DAY_TO_INDEX[dayOfWeek.toLowerCase()]
  if (dayIdx === undefined) {
    throw new AppError(400, `Invalid day of week: ${dayOfWeek}`, 'INVALID_DAY', {
      field: 'dayOfWeek',
    })
  }

  const timing = bell.dayTimings?.find((dt) => dt.dayIndex === dayIdx)
  const isWorking = timing
    ? timing.enabled
    : Array.isArray(bell.workingDays) && bell.workingDays.length === 7
      ? Boolean(bell.workingDays[dayIdx])
      : true

  if (!isWorking) {
    throw new AppError(
      400,
      `${dayOfWeek} is configured as a non-working day in bell schedule "${bell.name}"`,
      'NON_WORKING_DAY',
      { field: 'dayOfWeek' },
    )
  }

  if (!Number.isFinite(period) || period < 1 || (bell.lessonsPerDay > 0 && period > bell.lessonsPerDay)) {
    throw new AppError(
      400,
      `Period ${period} is outside bell schedule bounds (1..${bell.lessonsPerDay})`,
      'PERIOD_OUT_OF_BOUNDS',
      { field: 'period' },
    )
  }
}

function dutyAppliesToDay(pattern: string, dayOfWeek: string): boolean {
  const lower = pattern.toLowerCase().trim()
  if (!lower || lower === 'weekly') return true
  if (lower.includes('daily') || lower.includes('every day')) return true
  const dayIdx = DAY_TO_INDEX[dayOfWeek.toLowerCase()]
  if (lower.includes('weekday')) return dayIdx !== undefined && dayIdx <= 4

  const mentionedDays = new Set<number>()
  for (const alias of DAY_ALIASES) {
    if (alias.tokens.some((tok) => new RegExp(`\\b${tok}\\b`, 'i').test(lower))) {
      mentionedDays.add(alias.index)
    }
  }
  if (mentionedDays.size === 0) return true
  return dayIdx !== undefined && mentionedDays.has(dayIdx)
}

function evaluateStaffDutyOverlap(
  duties: Array<{
    id: string
    dutyType: string
    dayPattern?: string
    slotsPerWeek: number
    minutesPerSlot: number
    notes?: string
  }>,
  dayOfWeek: string,
  period: number,
  startTime: string,
  endTime: string,
  bell: IBellSchedule | null,
): { hardConflictMessage?: string; warnings: SlotWarning[] } {
  const warnings: SlotWarning[] = []
  const slotStart = toMinutes(startTime)
  const slotEnd = toMinutes(endTime)

  for (const duty of duties) {
    const pattern = duty.dayPattern || ''
    if (!dutyAppliesToDay(pattern, dayOfWeek)) continue

    const combinedText = `${pattern} ${duty.notes || ''}`
    const explicitPeriods: number[] = []
    const periodRegex = /\b(?:p|period)\s*#?\s*(\d+)\b/gi
    let match: RegExpExecArray | null
    while ((match = periodRegex.exec(combinedText)) !== null) {
      explicitPeriods.push(Number(match[1]))
    }

    const timeRangeMatch = combinedText.match(/(\d{1,2}:\d{2})\s*[-–to]+\s*(\d{1,2}:\d{2})/i)
    let timeOverlaps = false
    if (timeRangeMatch && slotStart >= 0 && slotEnd > slotStart) {
      const dStart = toMinutes(timeRangeMatch[1])
      const dEnd = toMinutes(timeRangeMatch[2])
      if (dStart >= 0 && dEnd > dStart) {
        timeOverlaps = slotStart < dEnd && slotEnd > dStart
      }
    }

    const assemblyPeriod = bell?.assemblyPeriod && bell.assemblyPeriod > 0 ? bell.assemblyPeriod : 1
    const isMorningPeriodClash =
      (duty.dutyType === 'Morning Registration' && period === 1) ||
      (duty.dutyType === 'Assembly' && period === assemblyPeriod && Boolean(bell?.assemblySlot))

    if (explicitPeriods.includes(period) || timeOverlaps || isMorningPeriodClash) {
      return {
        hardConflictMessage: `Teacher has "${duty.dutyType}" duty (${pattern || 'Weekly'}) clashing with ${dayOfWeek} period ${period}`,
        warnings,
      }
    }

    warnings.push({
      code: 'STAFF_DUTY_WARNING',
      field: 'teacherId',
      message: `Teacher holds "${duty.dutyType}" duty (${duty.slotsPerWeek} slot(s)/wk, ${pattern || 'Weekly'})`,
    })
  }

  return { warnings }
}

/**
 * Validates all Phase 1 hard constraints before creating or updating a TimetableSlot.
 * Returns normalized slot fields (keeping display strings synced) and non-blocking duty warnings.
 */
export async function validateSlotPlacement(
  req: AuthRequest,
  rawPayload: Record<string, unknown>,
  excludeSlotId?: string,
): Promise<{ payload: Record<string, unknown>; warnings: SlotWarning[] }> {
  const tenantFilter = buildTenantFilter(req)

  const timetableVersionId = str(rawPayload.timetableVersionId)
  if (!timetableVersionId) {
    throw new AppError(
      400,
      'timetableVersionId is required to place or update a slot',
      'MISSING_VERSION',
      { field: 'timetableVersionId' },
    )
  }

  const version = await TimetableVersionModel.findOne({
    ...tenantFilter,
    id: timetableVersionId,
  }).lean()
  if (!version) {
    throw new AppError(404, 'Timetable version not found', 'VERSION_NOT_FOUND', {
      field: 'timetableVersionId',
    })
  }

  if (IMMUTABLE_VERSION_STATUSES.has(version.status)) {
    throw new AppError(
      400,
      `Timetable version "${version.name}" is ${version.status} and read-only. Create a new Draft to make changes.`,
      'VERSION_IMMUTABLE',
      { field: 'timetableVersionId' },
    )
  }

  const dayOfWeek = str(rawPayload.dayOfWeek).toLowerCase()
  const period = Number(rawPayload.period)
  const startTime = str(rawPayload.startTime)
  const endTime = str(rawPayload.endTime)
  const teacherId = str(rawPayload.teacherId)

  if (!dayOfWeek || DAY_TO_INDEX[dayOfWeek] === undefined) {
    throw new AppError(400, 'Valid dayOfWeek is required', 'INVALID_DAY', { field: 'dayOfWeek' })
  }
  if (!Number.isFinite(period) || period < 1) {
    throw new AppError(400, 'Valid period number is required', 'INVALID_PERIOD', {
      field: 'period',
    })
  }
  if (!teacherId) {
    throw new AppError(400, 'teacherId is required', 'MISSING_TEACHER', { field: 'teacherId' })
  }

  // Resolve Class & Section (accept IDs or legacy labels)
  let classId = str(rawPayload.classId)
  let sectionId = str(rawPayload.sectionId)
  let classLabel = str(rawPayload.class)
  let sectionLabel = str(rawPayload.section)

  let classDoc = classId
    ? await SchoolClassModel.findOne({ ...tenantFilter, id: classId }).lean()
    : null
  if (!classDoc && classLabel) {
    classDoc = await SchoolClassModel.findOne({
      ...tenantFilter,
      status: 'active',
      $or: [{ gradeLabel: classLabel }, { name: classLabel }],
    }).lean()
  }
  if (classDoc) {
    classId = classDoc.id
    classLabel = classDoc.gradeLabel || classDoc.name
  }

  const sectionDoc = classDoc?.sections?.find((s) =>
    sectionId
      ? s.id === sectionId
      : s.name.trim().toLowerCase() === sectionLabel.trim().toLowerCase(),
  )
  if (sectionDoc) {
    sectionId = sectionDoc.id
    sectionLabel = sectionDoc.name
  }

  if (!classLabel || !sectionLabel) {
    throw new AppError(400, 'Class and section are required', 'MISSING_CLASS_SECTION', {
      field: !classLabel ? 'class' : 'section',
    })
  }

  const academicYearId = str(rawPayload.academicYearId) || version.academicYearId || classDoc?.academicYearId || ''

  // Resolve Subject
  let subjectId = str(rawPayload.subjectId)
  let subjectName = str(rawPayload.subject)
  let subjectDoc = subjectId
    ? await SubjectModel.findOne({ ...tenantFilter, id: subjectId }).lean()
    : null
  if (!subjectDoc && subjectName) {
    subjectDoc = await SubjectModel.findOne({
      ...tenantFilter,
      $or: [{ name: subjectName }, { code: subjectName.toUpperCase() }],
    }).lean()
  }
  if (subjectDoc) {
    subjectId = subjectDoc.id
    if (!subjectName) subjectName = subjectDoc.name
  }
  if (!subjectName) {
    throw new AppError(400, 'Subject is required', 'MISSING_SUBJECT', { field: 'subject' })
  }

  // Resolve Teacher name
  let teacherName = str(rawPayload.teacherName)
  if (!teacherName) {
    const staff = await StaffModel.findOne({ ...tenantFilter, id: teacherId }).lean()
    teacherName = staff ? `${staff.firstName} ${staff.lastName || ''}`.trim() : 'Teacher'
  }

  // Resolve Room
  let roomId = str(rawPayload.roomId)
  let roomLabel = str(rawPayload.room)
  let roomDoc = roomId ? await RoomModel.findOne({ ...tenantFilter, id: roomId }).lean() : null
  if (!roomDoc && roomLabel) {
    roomDoc = await RoomModel.findOne({
      ...tenantFilter,
      $or: [{ number: roomLabel }, { code: roomLabel }, { name: roomLabel }],
    }).lean()
  }
  if (roomDoc) {
    roomId = roomDoc.id
    if (!roomLabel) {
      roomLabel = roomDoc.name ? `${roomDoc.number} · ${roomDoc.name}` : roomDoc.number
    }
  }

  const baseCollisionQuery: Record<string, unknown> = {
    ...tenantFilter,
    timetableVersionId: version.id,
    dayOfWeek,
    period,
    ...(excludeSlotId ? { id: { $ne: excludeSlotId } } : {}),
  }

  // 1. Teacher Collision
  const teacherConflict = await TimetableModel.findOne({
    ...baseCollisionQuery,
    teacherId,
  }).lean()
  if (teacherConflict) {
    throw new AppError(
      400,
      `Teacher ${teacherName} already has a class on ${dayOfWeek} period ${period} (${teacherConflict.class}-${teacherConflict.section}: ${teacherConflict.subject})`,
      'TEACHER_CONFLICT',
      { field: 'teacherId', conflictingSlotId: teacherConflict.id },
    )
  }

  // 2. Room Collision
  if (roomId) {
    const roomConflict = await TimetableModel.findOne({
      ...baseCollisionQuery,
      roomId,
    }).lean()
    if (roomConflict) {
      throw new AppError(
        400,
        `Room "${roomLabel || roomId}" is already booked on ${dayOfWeek} period ${period} (${roomConflict.class}-${roomConflict.section}: ${roomConflict.subject})`,
        'ROOM_CONFLICT',
        { field: 'roomId', conflictingSlotId: roomConflict.id },
      )
    }
  }

  // 3. Class + Section Collision
  const classSectionConflict = await TimetableModel.findOne({
    ...baseCollisionQuery,
    ...(classId && sectionId
      ? {
          $or: [
            { classId, sectionId },
            { class: classLabel, section: sectionLabel },
          ],
        }
      : { class: classLabel, section: sectionLabel }),
  }).lean()
  if (classSectionConflict) {
    throw new AppError(
      400,
      `Class ${classLabel}-${sectionLabel} already has "${classSectionConflict.subject}" scheduled on ${dayOfWeek} period ${period}`,
      'CLASS_SECTION_CONFLICT',
      { field: 'period', conflictingSlotId: classSectionConflict.id },
    )
  }

  // 4. Room Capacity Check
  if (roomDoc && typeof roomDoc.capacity === 'number' && roomDoc.capacity > 0) {
    const enrolledCount = await StudentModel.countDocuments({
      ...tenantFilter,
      class: classLabel,
      section: sectionLabel,
      status: 'active',
    })
    const configuredCapacity = sectionDoc?.capacity ?? classDoc?.capacity ?? 0
    const requiredCapacity = Math.max(enrolledCount, configuredCapacity)

    if (requiredCapacity > roomDoc.capacity) {
      throw new AppError(
        400,
        `Room "${roomLabel}" capacity (${roomDoc.capacity}) is smaller than ${classLabel}-${sectionLabel} requirement (${requiredCapacity})`,
        'ROOM_CAPACITY_EXCEEDED',
        { field: 'roomId' },
      )
    }
  }

  // 5. Bell Schedule Bounds
  const bellSchedule = await resolveBellScheduleForSlot(
    tenantFilter,
    academicYearId,
    classDoc?.divisionId,
  )
  checkBellScheduleBounds(bellSchedule, dayOfWeek, period)

  // 6. Staff Duty Overlap
  const duties = await StaffDutyModel.find({
    ...tenantFilter,
    staffId: teacherId,
  }).lean()
  const dutyEval = evaluateStaffDutyOverlap(
    duties,
    dayOfWeek,
    period,
    startTime,
    endTime,
    bellSchedule,
  )
  if (dutyEval.hardConflictMessage && rawPayload.ignoreDutyWarning !== true) {
    throw new AppError(400, dutyEval.hardConflictMessage, 'STAFF_DUTY_CONFLICT', {
      field: 'teacherId',
    })
  }

  const normalizedPayload: Record<string, unknown> = {
    ...rawPayload,
    timetableVersionId: version.id,
    academicYearId,
    classId: classId || undefined,
    sectionId: sectionId || undefined,
    subjectId: subjectId || undefined,
    roomId: roomId || undefined,
    isLocked: Boolean(rawPayload.isLocked),
    class: classLabel,
    section: sectionLabel,
    dayOfWeek,
    period,
    startTime,
    endTime,
    subject: subjectName,
    teacherId,
    teacherName,
    room: roomLabel || undefined,
  }
  delete normalizedPayload.ignoreDutyWarning

  return { payload: normalizedPayload, warnings: dutyEval.warnings }
}

async function assertVersionReadyToPublish(
  tenantFilter: Record<string, unknown>,
  version: ITimetableVersion,
  slots: ITimetableSlot[],
) {
  const teacherMap = new Map<string, string>()
  const roomMap = new Map<string, string>()
  const classSectionMap = new Map<string, string>()

  const [classes, rooms, bellSchedules] = await Promise.all([
    SchoolClassModel.find({ ...tenantFilter, status: 'active' }).lean(),
    RoomModel.find(tenantFilter).lean(),
    BellScheduleModel.find({ ...tenantFilter, academicYearId: version.academicYearId }).lean(),
  ])

  const classById = new Map(classes.map((c) => [c.id, c]))
  const classByLabel = new Map(classes.map((c) => [(c.gradeLabel || c.name).toLowerCase(), c]))
  const roomById = new Map(rooms.map((r) => [r.id, r]))

  for (const slot of slots) {
    const tKey = `${slot.teacherId}::${slot.dayOfWeek}::${slot.period}`
    if (teacherMap.has(tKey)) {
      throw new AppError(
        400,
        `Teacher conflict on ${slot.dayOfWeek} period ${slot.period} (${slot.teacherName})`,
        'TEACHER_CONFLICT',
        { field: 'teacherId', conflictingSlotId: teacherMap.get(tKey) },
      )
    }
    teacherMap.set(tKey, slot.id)

    if (slot.roomId) {
      const rKey = `${slot.roomId}::${slot.dayOfWeek}::${slot.period}`
      if (roomMap.has(rKey)) {
        throw new AppError(
          400,
          `Room conflict on ${slot.dayOfWeek} period ${slot.period} (${slot.room || slot.roomId})`,
          'ROOM_CONFLICT',
          { field: 'roomId', conflictingSlotId: roomMap.get(rKey) },
        )
      }
      roomMap.set(rKey, slot.id)
    }

    const csKey = `${slot.classId || slot.class}::${slot.sectionId || slot.section}::${slot.dayOfWeek}::${slot.period}`
    if (classSectionMap.has(csKey)) {
      throw new AppError(
        400,
        `Class ${slot.class}-${slot.section} has overlapping slots on ${slot.dayOfWeek} period ${slot.period}`,
        'CLASS_SECTION_CONFLICT',
        { field: 'period', conflictingSlotId: classSectionMap.get(csKey) },
      )
    }
    classSectionMap.set(csKey, slot.id)

    const cls =
      (slot.classId ? classById.get(slot.classId) : undefined) ??
      classByLabel.get(slot.class.toLowerCase())
    const bell =
      (cls?.divisionId ? bellSchedules.find((b) => b.divisionId === cls.divisionId) : undefined) ??
      bellSchedules.find((b) => !b.divisionId) ??
      bellSchedules[0] ??
      null
    checkBellScheduleBounds(bell, slot.dayOfWeek, slot.period)

    if (slot.roomId) {
      const rm = roomById.get(slot.roomId)
      if (rm && typeof rm.capacity === 'number' && rm.capacity > 0) {
        const sec = cls?.sections?.find((s) =>
          slot.sectionId ? s.id === slot.sectionId : s.name.toLowerCase() === slot.section.toLowerCase(),
        )
        const enrolled = await StudentModel.countDocuments({
          ...tenantFilter,
          class: slot.class,
          section: slot.section,
          status: 'active',
        })
        const reqCap = Math.max(enrolled, sec?.capacity ?? cls?.capacity ?? 0)
        if (reqCap > rm.capacity) {
          throw new AppError(
            400,
            `Room "${slot.room || rm.number}" capacity (${rm.capacity}) is exceeded by ${slot.class}-${slot.section} (${reqCap})`,
            'ROOM_CAPACITY_EXCEEDED',
            { field: 'roomId', conflictingSlotId: slot.id },
          )
        }
      }
    }
  }
}

export const timetableService = {
  ...base,

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    await ensureMigratedForRequest(req)

    const parsed = parseListQuery(query)
    const { page, search, sortBy, sortOrder, status, extra } = parsed
    const limit = Math.min(1000, Math.max(1, Number(query.limit) || parsed.limit))
    const tenantFilter = buildTenantFilter(req)
    const isManager = TIMETABLE_MANAGE_ROLES.has(req.user?.role || '')

    const filter: Record<string, unknown> = { ...tenantFilter }
    if (status) filter.status = status

    const requestedVersionId = extra.timetableVersionId
    const requestedYearId = extra.academicYearId

    if (!isManager || !requestedVersionId) {
      const versionQuery: Record<string, unknown> = {
        ...tenantFilter,
        status: { $in: PUBLISHED_READ_STATUSES },
      }
      if (requestedYearId) {
        versionQuery.academicYearId = requestedYearId
      } else {
        const currentYear = await resolveCurrentAcademicYear(tenantFilter)
        if (currentYear) versionQuery.academicYearId = currentYear.id
      }
      const activeVersions = await TimetableVersionModel.find(versionQuery).select('id').lean()
      if (!activeVersions.length) {
        return paginate([], page, limit)
      }
      filter.timetableVersionId = { $in: activeVersions.map((v) => v.id) }
    } else {
      filter.timetableVersionId = requestedVersionId
    }

    const passthrough = { ...extra }
    delete passthrough.timetableVersionId
    delete passthrough.academicYearId
    Object.assign(filter, passthrough)

    let items = (await TimetableModel.find(filter).lean()) as unknown as Record<string, unknown>[]
    items = searchFilter(items, search, ['subject', 'teacherName', 'room'])
    items = sortItems(items, sortBy, sortOrder)
    return paginate(items, page, limit)
  },

  async create(req: AuthRequest, body: Record<string, unknown>) {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'create timetable slots')
    const { payload, warnings } = await validateSlotPlacement(req, body)
    const created = (await base.create(req, payload)) as Record<string, unknown>

    await writeAuditLog(req, {
      tenantId: String(created.tenantId || req.user?.tenantId || ''),
      schoolId: String(created.schoolId || req.user?.schoolId || ''),
      timetableVersionId: String(created.timetableVersionId),
      action: 'slot_created',
      entityType: 'timetable_slot',
      entityId: String(created.id),
      newValues: created,
    })

    await invalidateTimetableCaches()
    return warnings.length > 0 ? { ...created, warnings } : created
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'update timetable slots')
    const existing = (await base.getById(req, id)) as Record<string, unknown>

    const merged: Record<string, unknown> = {
      ...existing,
      ...body,
      timetableVersionId: body.timetableVersionId ?? existing.timetableVersionId,
    }
    const { payload, warnings } = await validateSlotPlacement(req, merged, id)
    const updated = (await base.update(req, id, payload)) as Record<string, unknown>

    await writeAuditLog(req, {
      tenantId: String(updated.tenantId || existing.tenantId || req.user?.tenantId || ''),
      schoolId: String(updated.schoolId || existing.schoolId || req.user?.schoolId || ''),
      timetableVersionId: String(updated.timetableVersionId || existing.timetableVersionId),
      action: 'slot_updated',
      entityType: 'timetable_slot',
      entityId: id,
      previousValues: existing,
      newValues: updated,
    })

    await invalidateTimetableCaches()
    return warnings.length > 0 ? { ...updated, warnings } : updated
  },

  async remove(req: AuthRequest, id: string) {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'delete timetable slots')
    const existing = (await base.getById(req, id)) as unknown as ITimetableSlot
    const tenantFilter = buildTenantFilter(req)

    if (existing.timetableVersionId) {
      const version = await TimetableVersionModel.findOne({
        ...tenantFilter,
        id: existing.timetableVersionId,
      }).lean()
      if (version && IMMUTABLE_VERSION_STATUSES.has(version.status)) {
        throw new AppError(
          400,
          `Cannot delete slots from ${version.status} version "${version.name}". Create a draft first.`,
          'VERSION_IMMUTABLE',
          { field: 'timetableVersionId' },
        )
      }
    }

    const removed = await base.remove(req, id)
    await writeAuditLog(req, {
      tenantId: existing.tenantId,
      schoolId: existing.schoolId,
      timetableVersionId: existing.timetableVersionId || '',
      action: 'slot_deleted',
      entityType: 'timetable_slot',
      entityId: id,
      previousValues: existing as unknown as Record<string, unknown>,
    })

    await invalidateTimetableCaches()
    return removed
  },

  // ── Version Management ─────────────────────────────────────────────────────

  async listVersions(req: AuthRequest, query: Record<string, unknown> = {}) {
    await ensureMigratedForRequest(req)
    const tenantFilter = buildTenantFilter(req)
    const isManager = TIMETABLE_MANAGE_ROLES.has(req.user?.role || '')
    const filter: Record<string, unknown> = { ...tenantFilter }

    if (query.academicYearId) filter.academicYearId = str(query.academicYearId)
    if (query.divisionId) filter.divisionId = str(query.divisionId)
    if (!isManager) {
      filter.status = { $in: PUBLISHED_READ_STATUSES }
    } else if (query.status) {
      filter.status = str(query.status)
    }

    return TimetableVersionModel.find(filter)
      .sort({ versionNumber: -1, createdAt: -1 })
      .lean()
  },

  async createVersion(req: AuthRequest, body: Record<string, unknown>) {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'create timetable versions')
    const scope = resolveSchoolScope(req)
    const tenantFilter = buildTenantFilter(req)
    if (!scope.schoolId) {
      throw new AppError(400, 'School scope is required', 'SCHOOL_REQUIRED')
    }

    let academicYearId = str(body.academicYearId)
    if (!academicYearId) {
      const currentYear = await resolveCurrentAcademicYear(tenantFilter)
      academicYearId = currentYear?.id || 'ay-default'
    }

    const divisionId = str(body.divisionId)
    const sourceVersionId = str(body.sourceVersionId)

    let sourceVersion: ITimetableVersion | null = null
    if (sourceVersionId) {
      sourceVersion = await TimetableVersionModel.findOne({
        ...tenantFilter,
        id: sourceVersionId,
      }).lean()
      if (!sourceVersion) {
        throw new AppError(404, 'Source timetable version not found', 'SOURCE_VERSION_NOT_FOUND', {
          field: 'sourceVersionId',
        })
      }
    }

    const latest = await TimetableVersionModel.findOne({
      ...tenantFilter,
      academicYearId,
    })
      .sort({ versionNumber: -1 })
      .lean()

    const versionNumber = (latest?.versionNumber ?? 0) + 1
    const yearDoc =
      academicYearId !== 'ay-default'
        ? await AcademicYearModel.findOne({ ...tenantFilter, id: academicYearId }).lean()
        : null

    const name =
      str(body.name) ||
      `${yearDoc?.label || 'School'} Timetable v${versionNumber}`

    const version = withTimestamps({
      id: `ttv-${uuidv4().slice(0, 8)}`,
      tenantId: scope.tenantId || yearDoc?.tenantId || '',
      schoolId: scope.schoolId,
      academicYearId,
      divisionId,
      name,
      versionNumber,
      status: 'draft' as const,
      effectiveFrom: str(body.effectiveFrom) || yearDoc?.start || undefined,
      effectiveTo: str(body.effectiveTo) || yearDoc?.end || undefined,
      sourceVersionId: sourceVersion?.id,
    })

    await TimetableVersionModel.create(version)

    let clonedCount = 0
    if (sourceVersion) {
      const sourceSlots = await TimetableModel.find({
        ...tenantFilter,
        timetableVersionId: sourceVersion.id,
      }).lean()

      if (sourceSlots.length > 0) {
        const clonedDocs = sourceSlots.map((slot) =>
          withTimestamps({
            id: `tt-${uuidv4().slice(0, 8)}`,
            tenantId: version.tenantId,
            schoolId: version.schoolId,
            timetableVersionId: version.id,
            academicYearId: version.academicYearId,
            classId: slot.classId,
            sectionId: slot.sectionId,
            subjectId: slot.subjectId,
            roomId: slot.roomId,
            isLocked: Boolean(slot.isLocked),
            class: slot.class,
            section: slot.section,
            dayOfWeek: slot.dayOfWeek,
            period: slot.period,
            startTime: slot.startTime,
            endTime: slot.endTime,
            subject: slot.subject,
            teacherId: slot.teacherId,
            teacherName: slot.teacherName,
            room: slot.room,
          }),
        )
        await TimetableModel.insertMany(clonedDocs)
        clonedCount = clonedDocs.length
      }
    }

    await writeAuditLog(req, {
      tenantId: version.tenantId,
      schoolId: version.schoolId,
      timetableVersionId: version.id,
      action: 'version_created',
      entityType: 'timetable_version',
      entityId: version.id,
      newValues: { ...version, clonedSlotCount: clonedCount },
      reason: sourceVersion ? `Cloned from ${sourceVersion.name}` : 'Empty draft created',
    })

    await invalidateTimetableCaches()
    return version
  },

  async publishVersion(req: AuthRequest, id: string, reason?: string) {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'publish timetable versions')
    const tenantFilter = buildTenantFilter(req)
    const version = await TimetableVersionModel.findOne({ ...tenantFilter, id }).lean()
    if (!version) {
      throw new AppError(404, 'Timetable version not found', 'VERSION_NOT_FOUND')
    }
    if (version.status === 'active') {
      throw new AppError(400, 'Timetable version is already active', 'ALREADY_ACTIVE')
    }
    if (version.status === 'superseded' || version.status === 'archived') {
      throw new AppError(
        400,
        `Cannot publish a ${version.status} version`,
        'INVALID_VERSION_STATUS',
      )
    }

    const slots = await TimetableModel.find({
      ...tenantFilter,
      timetableVersionId: version.id,
    }).lean()

    await assertVersionReadyToPublish(tenantFilter, version, slots)

    const now = new Date().toISOString()
    await TimetableVersionModel.updateMany(
      {
        ...tenantFilter,
        academicYearId: version.academicYearId,
        divisionId: version.divisionId || '',
        status: { $in: PUBLISHED_READ_STATUSES },
        id: { $ne: version.id },
      },
      { $set: { status: 'superseded', updatedAt: now } },
    )

    const updated = await TimetableVersionModel.findOneAndUpdate(
      { ...tenantFilter, id: version.id },
      {
        $set: {
          status: 'active',
          publishedBy: req.user?.sub || req.user?.email || 'system',
          publishedAt: now,
          updatedAt: now,
        },
      },
      { new: true },
    ).lean()

    await writeAuditLog(req, {
      tenantId: version.tenantId,
      schoolId: version.schoolId,
      timetableVersionId: version.id,
      action: 'version_published',
      entityType: 'timetable_version',
      entityId: version.id,
      previousValues: { status: version.status },
      newValues: { status: 'active', publishedAt: now, slotCount: slots.length },
      reason,
    })

    await invalidateTimetableCaches()
    return updated
  },

  async getVersionAuditLogs(req: AuthRequest, versionId: string) {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'view timetable audit logs')
    const tenantFilter = buildTenantFilter(req)
    return TimetableAuditLogModel.find({
      ...tenantFilter,
      timetableVersionId: versionId,
    })
      .sort({ createdAt: -1 })
      .limit(200)
      .lean()
  },

  // ── Phase 2: Personal Schedule, Today & Analytics ─────────────────────────

  async getMyTimetable(req: AuthRequest, query: Record<string, unknown> = {}) {
    return resolvePersonalScheduleContext(req, query)
  },

  async getTodaySchedule(req: AuthRequest, query: Record<string, unknown> = {}) {
    const ctx = await resolvePersonalScheduleContext(req, query)
    const now = new Date()
    const requestedDate = str(query.date)
    const targetDateObj =
      requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
        ? new Date(`${requestedDate}T12:00:00`)
        : now
    const dateStr =
      requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
        ? requestedDate
        : formatLocalDateYmd(now)

    const dayIndex = (targetDateObj.getDay() + 6) % 7
    const dayOfWeek = INDEX_TO_DAY[dayIndex]

    const holiday = ctx.academicYear?.holidays?.find((h) => h.date === dateStr)
    if (holiday) {
      return {
        date: dateStr,
        dayOfWeek,
        isHoliday: true,
        reason: holiday.name || 'School Holiday',
        lessons: [],
        currentLesson: null,
        nextLesson: null,
        bellSchedule: ctx.bellSchedule,
        version: ctx.version,
        meta: ctx.meta,
      }
    }

    if (!ctx.workingDays.includes(dayOfWeek)) {
      return {
        date: dateStr,
        dayOfWeek,
        isHoliday: true,
        reason: 'Non-working day / Weekend',
        lessons: [],
        currentLesson: null,
        nextLesson: null,
        bellSchedule: ctx.bellSchedule,
        version: ctx.version,
        meta: ctx.meta,
      }
    }

    const baseLessons = ctx.slots
      .filter((s) => s.dayOfWeek.toLowerCase() === dayOfWeek)
      .sort((a, b) => a.period - b.period || toMinutes(a.startTime) - toMinutes(b.startTime))

    const tenantFilter = buildTenantFilter(req)
    let lessons: Array<ITimetableSlot & Record<string, unknown>> = baseLessons.map((l) => ({ ...l }))

    if (ctx.role === 'student' || ctx.role === 'parent') {
      const slotIds = lessons.map((l) => l.id)
      if (slotIds.length > 0) {
        const covers = await SubstitutionRequestModel.find({
          ...tenantFilter,
          date: dateStr,
          originalSlotId: { $in: slotIds },
          status: { $in: ['assigned', 'acknowledged', 'completed'] },
        }).lean()
        const coverBySlot = new Map(covers.map((c) => [c.originalSlotId, c]))
        lessons = lessons.map((l) => {
          const cover = coverBySlot.get(l.id)
          if (!cover || !cover.substituteTeacherId) return l
          return {
            ...l,
            originalTeacherName: l.teacherName,
            teacherId: cover.substituteTeacherId,
            teacherName: cover.substituteTeacherName || 'Substitute Teacher',
            isSubstituted: true,
            substituteTeacherName: cover.substituteTeacherName || 'Substitute Teacher',
          }
        })
      }
    } else {
      const staffId = typeof ctx.meta?.staffId === 'string' ? ctx.meta.staffId : undefined
      const teacherIds = [...new Set([staffId, req.user?.sub].filter((x): x is string => Boolean(x)))]
      if (teacherIds.length > 0) {
        const covers = await SubstitutionRequestModel.find({
          ...tenantFilter,
          date: dateStr,
          substituteTeacherId: { $in: teacherIds },
          status: { $in: ['assigned', 'acknowledged', 'completed'] },
        }).lean()

        if (covers.length > 0) {
          const coverIds = covers.map((c) => c.id)
          const deliveries = await SubstitutionDeliveryRecordModel.find({
            ...tenantFilter,
            substitutionRequestId: { $in: coverIds },
          }).lean()
          const deliveryMap = new Map(deliveries.map((d) => [d.substitutionRequestId, d]))

          for (const cover of covers) {
            lessons.push({
              id: `cover-${cover.id}`,
              tenantId: cover.tenantId,
              schoolId: cover.schoolId,
              timetableVersionId: cover.timetableVersionId,
              academicYearId: cover.academicYearId,
              classId: cover.classId,
              sectionId: cover.sectionId,
              subjectId: cover.subjectId,
              roomId: cover.roomId,
              isLocked: false,
              class: cover.class,
              section: cover.section,
              dayOfWeek: cover.dayOfWeek,
              period: cover.period,
              startTime: cover.startTime || '08:00',
              endTime: cover.endTime || '08:40',
              subject: cover.subject,
              teacherId: cover.substituteTeacherId || '',
              teacherName: cover.substituteTeacherName || 'Substitute',
              room: cover.room,
              createdAt: cover.createdAt,
              updatedAt: cover.updatedAt,
              isSubstitutionCover: true,
              substitutionRequestId: cover.id,
              substitutionStatus: cover.status,
              absentTeacherName: cover.absentTeacherName,
              deliveryRecord: deliveryMap.get(cover.id) ?? null,
            })
          }
          lessons.sort((a, b) => a.period - b.period || toMinutes(a.startTime) - toMinutes(b.startTime))
        }
      }
    }

    const nowMinutes = now.getHours() * 60 + now.getMinutes()
    let currentLesson: (ITimetableSlot & Record<string, unknown>) | null = null
    let nextLesson: (ITimetableSlot & Record<string, unknown>) | null = null

    for (const lesson of lessons) {
      const startMin = toMinutes(lesson.startTime)
      const endMin = toMinutes(lesson.endTime)
      if (startMin >= 0 && endMin > startMin) {
        if (nowMinutes >= startMin && nowMinutes < endMin) {
          currentLesson = lesson
        } else if (!nextLesson && startMin > nowMinutes) {
          nextLesson = lesson
        }
      }
    }

    return {
      date: dateStr,
      dayOfWeek,
      isHoliday: false,
      reason: null,
      lessons,
      currentLesson,
      nextLesson,
      bellSchedule: ctx.bellSchedule,
      version: ctx.version,
      meta: ctx.meta,
    }
  },

  async getAnalytics(req: AuthRequest, query: Record<string, unknown> = {}) {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'view timetable analytics')
    await ensureMigratedForRequest(req)

    const tenantFilter = buildTenantFilter(req)
    const scope = resolveSchoolScope(req)
    const schoolId = scope.schoolId || req.user?.schoolId || 'default'

    const currentYear = await resolveCurrentAcademicYear(tenantFilter)
    let versionId = str(query.timetableVersionId)
    let version: ITimetableVersion | null = null

    if (versionId) {
      version = await TimetableVersionModel.findOne({ ...tenantFilter, id: versionId }).lean()
    } else {
      const versionFilter: Record<string, unknown> = {
        ...tenantFilter,
        status: { $in: PUBLISHED_READ_STATUSES },
        ...(currentYear ? { academicYearId: currentYear.id } : {}),
      }
      version =
        (await TimetableVersionModel.findOne(versionFilter).sort({ versionNumber: -1 }).lean()) ??
        (await TimetableVersionModel.findOne({
          ...tenantFilter,
          ...(currentYear ? { academicYearId: currentYear.id } : {}),
        })
          .sort({ versionNumber: -1, createdAt: -1 })
          .lean())
      versionId = version?.id || ''
    }

    if (!versionId || !version) {
      return {
        version: null,
        summary: {
          totalScheduledSlots: 0,
          avgTeacherUtilizationPct: 0,
          avgRoomUtilizationPct: 0,
          overloadedTeachersCount: 0,
          weeklySlotsCapacity: 0,
        },
        teacherWorkload: [],
        roomUtilisation: [],
      }
    }

    const cacheKey = `timetable:analytics:${schoolId}:${versionId}`
    const cached = await cacheGet<Record<string, unknown>>(cacheKey)
    if (cached) return cached

    const [slots, staffList, workloads, subjects, classes, duties, rooms, bellSchedules] =
      await Promise.all([
        TimetableModel.find({ ...tenantFilter, timetableVersionId: versionId }).lean(),
        StaffModel.find({ ...tenantFilter, status: 'active', staffCategory: { $ne: 'non_academic' } }).lean(),
        SubjectWorkloadModel.find(tenantFilter).lean(),
        SubjectModel.find(tenantFilter).lean(),
        SchoolClassModel.find({ ...tenantFilter, status: 'active' }).lean(),
        StaffDutyModel.find(tenantFilter).lean(),
        RoomModel.find(tenantFilter).lean(),
        BellScheduleModel.find({
          ...tenantFilter,
          academicYearId: version.academicYearId,
        }).lean(),
      ])

    const defaultBell = bellSchedules.find((b) => !b.divisionId) ?? bellSchedules[0] ?? null
    const workingDays = deriveWorkingDaysList(defaultBell, currentYear?.weekends)
    const lessonsPerDay = defaultBell?.lessonsPerDay && defaultBell.lessonsPerDay > 0 ? defaultBell.lessonsPerDay : 8
    const weeklySlotsCapacity = workingDays.length * lessonsPerDay

    // Expected workload per teacher from SubjectWorkloadModel
    const sectionsByGrade = new Map(classes.map((c) => [c.id, c.sections.length]))
    const subjectById = new Map(subjects.map((s) => [s.id, s]))
    const expectedByTeacher = new Map<string, number>()

    for (const wl of workloads) {
      if (wl.allocations && wl.allocations.length > 0) {
        for (const alloc of wl.allocations) {
          if (!alloc.teacherId) continue
          expectedByTeacher.set(
            alloc.teacherId,
            (expectedByTeacher.get(alloc.teacherId) ?? 0) + (alloc.lessons || 0),
          )
        }
      } else if (wl.teacherId) {
        const sub = subjectById.get(wl.subjectId)
        let total = wl.hoursPerWeek || sub?.lessonsPerWeek || 0
        if (sub && sub.gradeIds.length > 0) {
          const overrides = (wl.sectionCountOverrides ?? {}) as Record<string, number>
          const gradeLessons = (sub.gradeLessons ?? {}) as Record<string, number>
          let sum = 0
          for (const gid of sub.gradeIds) {
            const secCount =
              overrides[gid] !== undefined ? Number(overrides[gid]) : (sectionsByGrade.get(gid) ?? 0)
            const lpw =
              gradeLessons[gid] !== undefined
                ? Number(gradeLessons[gid])
                : wl.hoursPerWeek || sub.lessonsPerWeek || 0
            sum += secCount * lpw
          }
          total = sum
        }
        expectedByTeacher.set(wl.teacherId, (expectedByTeacher.get(wl.teacherId) ?? 0) + total)
      }
    }

    const dutiesByTeacher = new Map<string, number>()
    for (const d of duties) {
      dutiesByTeacher.set(d.staffId, (dutiesByTeacher.get(d.staffId) ?? 0) + (d.slotsPerWeek || 0))
    }

    const scheduledByTeacher = new Map<string, number>()
    const teacherNameLookup = new Map<string, string>()
    for (const slot of slots) {
      scheduledByTeacher.set(slot.teacherId, (scheduledByTeacher.get(slot.teacherId) ?? 0) + 1)
      if (!teacherNameLookup.has(slot.teacherId)) {
        teacherNameLookup.set(slot.teacherId, slot.teacherName)
      }
    }

    const relevantStaffIds = new Set<string>()
    for (const st of staffList) {
      if (
        st.staffCategory === 'academic' ||
        scheduledByTeacher.has(st.id) ||
        expectedByTeacher.has(st.id)
      ) {
        relevantStaffIds.add(st.id)
      }
    }
    for (const tid of scheduledByTeacher.keys()) relevantStaffIds.add(tid)
    for (const tid of expectedByTeacher.keys()) relevantStaffIds.add(tid)

    const staffById = new Map(staffList.map((s) => [s.id, s]))

    const teacherWorkload = [...relevantStaffIds]
      .map((tid) => {
        const st = staffById.get(tid)
        const teacherName = st
          ? `${st.firstName} ${st.lastName || ''}`.trim()
          : teacherNameLookup.get(tid) || tid
        const scheduledPeriods = scheduledByTeacher.get(tid) ?? 0
        const expectedWorkload = expectedByTeacher.get(tid) ?? 0
        const dutySlots = dutiesByTeacher.get(tid) ?? 0
        const freePeriods = Math.max(0, weeklySlotsCapacity - scheduledPeriods - dutySlots)
        const utilizationPct =
          weeklySlotsCapacity > 0
            ? Math.min(100, Math.round((scheduledPeriods / weeklySlotsCapacity) * 100))
            : 0
        const isOverloaded =
          (expectedWorkload > 0 && scheduledPeriods > expectedWorkload) ||
          scheduledPeriods + dutySlots > weeklySlotsCapacity ||
          utilizationPct > 85

        return {
          teacherId: tid,
          teacherName,
          department: st?.department || '',
          scheduledPeriods,
          expectedWorkload,
          dutySlots,
          freePeriods,
          utilizationPct,
          isOverloaded,
        }
      })
      .sort((a, b) => b.scheduledPeriods - a.scheduledPeriods || a.teacherName.localeCompare(b.teacherName))

    // Room Utilisation
    const roomSlotsById = new Map<string, number>()
    const roomSlotsByLabel = new Map<string, number>()
    for (const slot of slots) {
      if (slot.roomId) {
        roomSlotsById.set(slot.roomId, (roomSlotsById.get(slot.roomId) ?? 0) + 1)
      } else if (slot.room) {
        const key = slot.room.trim().toLowerCase()
        roomSlotsByLabel.set(key, (roomSlotsByLabel.get(key) ?? 0) + 1)
      }
    }

    const roomUtilisation = rooms
      .map((rm) => {
        const label = rm.name ? `${rm.number} · ${rm.name}` : rm.number
        const byId = roomSlotsById.get(rm.id) ?? 0
        const byLabel =
          (rm.number ? roomSlotsByLabel.get(rm.number.trim().toLowerCase()) ?? 0 : 0) +
          (rm.name ? roomSlotsByLabel.get(label.trim().toLowerCase()) ?? 0 : 0)
        const occupiedSlots = byId + byLabel
        const utilizationPct =
          weeklySlotsCapacity > 0
            ? Math.min(100, Math.round((occupiedSlots / weeklySlotsCapacity) * 100))
            : 0

        return {
          roomId: rm.id,
          roomLabel: label,
          kind: rm.kind,
          capacity: rm.capacity ?? null,
          occupiedSlots,
          totalAvailableSlots: weeklySlotsCapacity,
          utilizationPct,
        }
      })
      .sort((a, b) => b.occupiedSlots - a.occupiedSlots || a.roomLabel.localeCompare(b.roomLabel))

    const avgTeacherUtilizationPct = teacherWorkload.length
      ? Math.round(
          teacherWorkload.reduce((sum, t) => sum + t.utilizationPct, 0) / teacherWorkload.length,
        )
      : 0
    const avgRoomUtilizationPct = roomUtilisation.length
      ? Math.round(
          roomUtilisation.reduce((sum, r) => sum + r.utilizationPct, 0) / roomUtilisation.length,
        )
      : 0
    const overloadedTeachersCount = teacherWorkload.filter((t) => t.isOverloaded).length

    const result = {
      version,
      summary: {
        totalScheduledSlots: slots.length,
        avgTeacherUtilizationPct,
        avgRoomUtilizationPct,
        overloadedTeachersCount,
        weeklySlotsCapacity,
      },
      teacherWorkload,
      roomUtilisation,
    }

    await cacheSet(cacheKey, result, 120)
    return result
  },
}
