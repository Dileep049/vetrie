import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter, resolveSchoolScope } from '../middleware/tenantScope.js'
import { AcademicYearModel } from '../models/AcademicYear.js'
import { BellScheduleModel, type IBellSchedule } from '../models/BellSchedule.js'
import { ClassSubjectAssignmentModel } from '../models/ClassSubjectAssignment.js'
import { DepartmentModel } from '../models/Department.js'
import { LeaveModel } from '../models/Leave.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { StaffModel } from '../models/Staff.js'
import { StaffAttendanceModel } from '../models/StaffAttendance.js'
import { StaffDutyModel } from '../models/StaffDuty.js'
import { SubjectModel } from '../models/Subject.js'
import { SubjectWorkloadModel } from '../models/SubjectWorkload.js'
import {
  SubstitutionDeliveryRecordModel,
  type ISubstitutionDeliveryRecord,
} from '../models/SubstitutionDeliveryRecord.js'
import {
  SubstitutionRequestModel,
  type ISubstitutionRequest,
  type SubstitutionSource,
} from '../models/SubstitutionRequest.js'
import { TimetableModel } from '../models/Timetable.js'
import { TimetableVersionModel } from '../models/TimetableVersion.js'
import { User } from '../models/User.js'
import { withTimestamps } from '../models/base.js'
import { cacheDelPattern } from '../config/redis.js'
import { AppError } from '../utils/response.js'
import {
  deriveWorkingDaysList,
  doesDutyClashWithSlot,
  INDEX_TO_DAY,
} from '../utils/timetableHelpers.js'
import { assertRole } from './base/schoolScope.js'
import { notificationService } from './notification.service.js'
import { TIMETABLE_MANAGE_ROLES } from './timetable.service.js'
import { ensureSchoolDefaultVersion } from './timetableMigration.service.js'

const ACTIVE_COVER_STATUSES = ['assigned', 'acknowledged', 'completed'] as const
const PROTECTED_COVER_STATUSES = new Set(['assigned', 'acknowledged', 'completed'])

function str(v: unknown): string {
  return v === undefined || v === null ? '' : String(v).trim()
}

function formatLocalDateYmd(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function expandDateRange(startDate: string, endDate: string, maxDays = 60): string[] {
  const start = new Date(`${startDate}T12:00:00`)
  const end = new Date(`${(endDate || startDate)}T12:00:00`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return startDate ? [startDate] : []
  }
  const out: string[] = []
  const cursor = new Date(start)
  while (cursor <= end && out.length < maxDays) {
    out.push(formatLocalDateYmd(cursor))
    cursor.setDate(cursor.getDate() + 1)
  }
  return out
}

function getWeekBounds(dateStr: string): { weekStart: string; weekEnd: string } {
  const d = new Date(`${dateStr}T12:00:00`)
  if (Number.isNaN(d.getTime())) return { weekStart: dateStr, weekEnd: dateStr }
  const mondayOffset = (d.getDay() + 6) % 7
  const mon = new Date(d)
  mon.setDate(d.getDate() - mondayOffset)
  const sun = new Date(mon)
  sun.setDate(mon.getDate() + 6)
  return { weekStart: formatLocalDateYmd(mon), weekEnd: formatLocalDateYmd(sun) }
}

async function resolveScope(reqOrScope: AuthRequest | { tenantId: string; schoolId: string }) {
  if ('schoolId' in reqOrScope) {
    return {
      tenantId: reqOrScope.tenantId,
      schoolId: reqOrScope.schoolId,
      tenantFilter: {
        ...(reqOrScope.tenantId ? { tenantId: reqOrScope.tenantId } : {}),
        schoolId: reqOrScope.schoolId,
      },
    }
  }
  const scope = resolveSchoolScope(reqOrScope)
  return {
    tenantId: scope.tenantId || reqOrScope.user?.tenantId || '',
    schoolId: scope.schoolId || reqOrScope.user?.schoolId || '',
    tenantFilter: buildTenantFilter(reqOrScope),
  }
}

async function resolveStaffForRequest(req: AuthRequest) {
  const tenantFilter = buildTenantFilter(req)
  return StaffModel.findOne({
    ...tenantFilter,
    $or: [
      { id: req.user?.sub },
      ...(req.user?.email ? [{ email: req.user.email }] : []),
    ],
  }).lean()
}

async function invalidateSubstitutionCaches() {
  await Promise.all([
    cacheDelPattern('cache:*/academics/substitutions*'),
    cacheDelPattern('cache:*/academics/timetable*'),
  ])
}

/**
 * Idempotent absence -> SubstitutionRequest generator.
 * Never duplicates `{ schoolId, date, originalSlotId }` and never overwrites active/completed covers.
 */
export async function syncAbsencesToSubstitutions(
  reqOrScope: AuthRequest | { tenantId: string; schoolId: string },
  params: {
    teacherId: string
    dates: string[]
    source: SubstitutionSource
    sourceRefId?: string
    periods?: number[]
    notes?: string
  },
): Promise<ISubstitutionRequest[]> {
  const { tenantId, schoolId, tenantFilter } = await resolveScope(reqOrScope)
  if (!schoolId || !params.teacherId || !params.dates.length) return []

  await ensureSchoolDefaultVersion(tenantId, schoolId)

  const year =
    (await AcademicYearModel.findOne({ ...tenantFilter, isCurrent: true }).lean()) ??
    (await AcademicYearModel.findOne({ ...tenantFilter, status: 'active' }).sort({ createdAt: -1 }).lean())
  if (!year) return []

  const activeVersions = await TimetableVersionModel.find({
    ...tenantFilter,
    academicYearId: year.id,
    status: { $in: ['active', 'published'] },
  })
    .sort({ versionNumber: -1 })
    .lean()
  if (!activeVersions.length) return []

  const activeVersionIds = activeVersions.map((v) => v.id)
  const [staff, bellSchedules, teacherSlots, classes] = await Promise.all([
    StaffModel.findOne({ ...tenantFilter, id: params.teacherId }).lean(),
    BellScheduleModel.find({ ...tenantFilter, academicYearId: year.id }).lean(),
    TimetableModel.find({
      ...tenantFilter,
      timetableVersionId: { $in: activeVersionIds },
      teacherId: params.teacherId,
    }).lean(),
    SchoolClassModel.find({ ...tenantFilter, status: 'active' }).lean(),
  ])

  if (!teacherSlots.length) return []

  const classById = new Map(classes.map((c) => [c.id, c]))
  const bellDefault: IBellSchedule | null =
    bellSchedules.find((b) => !b.divisionId) ?? bellSchedules[0] ?? null
  const holidaySet = new Set((year.holidays || []).map((h) => h.date))
  const periodFilter = params.periods?.length ? new Set(params.periods) : null
  const absentTeacherName = staff
    ? `${staff.firstName} ${staff.lastName}`
    : teacherSlots[0]?.teacherName || 'Teacher'

  const touched: ISubstitutionRequest[] = []
  const now = new Date().toISOString()

  for (const date of params.dates) {
    if (!date || holidaySet.has(date)) continue
    const dt = new Date(`${date}T12:00:00`)
    if (Number.isNaN(dt.getTime())) continue
    const dayOfWeek = INDEX_TO_DAY[(dt.getDay() + 6) % 7]

    for (const slot of teacherSlots) {
      if (slot.dayOfWeek.toLowerCase() !== dayOfWeek) continue
      if (periodFilter && !periodFilter.has(slot.period)) continue

      const cls = slot.classId ? classById.get(slot.classId) : undefined
      const bell =
        (cls?.divisionId ? bellSchedules.find((b) => b.divisionId === cls.divisionId) : undefined) ??
        bellDefault
      const workingDays = deriveWorkingDaysList(bell, year.weekends)
      if (!workingDays.includes(dayOfWeek)) continue

      const existing = await SubstitutionRequestModel.findOne({
        schoolId,
        date,
        originalSlotId: slot.id,
      }).lean()

      if (existing) {
        if (!PROTECTED_COVER_STATUSES.has(existing.status) && existing.status === 'cancelled') {
          const updated = await SubstitutionRequestModel.findOneAndUpdate(
            { id: existing.id },
            {
              $set: {
                status: 'pending',
                source: params.source,
                sourceRefId: params.sourceRefId,
                ...(params.notes ? { notes: params.notes } : {}),
                updatedAt: now,
              },
            },
            { new: true },
          ).lean()
          if (updated) touched.push(updated)
        } else {
          touched.push(existing)
        }
        continue
      }

      const doc = withTimestamps({
        id: `sub-${uuidv4().slice(0, 8)}`,
        tenantId: tenantId || slot.tenantId,
        schoolId,
        date,
        dayOfWeek,
        period: slot.period,
        startTime: slot.startTime,
        endTime: slot.endTime,
        academicYearId: slot.academicYearId || year.id,
        timetableVersionId: slot.timetableVersionId || activeVersionIds[0],
        originalSlotId: slot.id,
        absentTeacherId: params.teacherId,
        absentTeacherName,
        classId: slot.classId,
        sectionId: slot.sectionId,
        class: slot.class,
        section: slot.section,
        subjectId: slot.subjectId,
        subject: slot.subject,
        roomId: slot.roomId,
        room: slot.room,
        source: params.source,
        sourceRefId: params.sourceRefId,
        status: 'pending' as const,
        notes: params.notes,
      })

      try {
        await SubstitutionRequestModel.create(doc)
        touched.push(doc)
      } catch (err: unknown) {
        // Ignore E11000 duplicate race on unique { schoolId, date, originalSlotId }
        const dup = await SubstitutionRequestModel.findOne({
          schoolId,
          date,
          originalSlotId: slot.id,
        }).lean()
        if (dup) touched.push(dup)
        else throw err
      }
    }
  }

  if (touched.length > 0) {
    await invalidateSubstitutionCaches()
  }
  return touched
}

async function computeEligibleCandidates(
  tenantFilter: Record<string, unknown>,
  request: ISubstitutionRequest,
  specificTeacherId?: string,
) {
  const { weekStart, weekEnd } = getWeekBounds(request.date)

  const [
    staffList,
    approvedLeaves,
    dayAttendance,
    daySlots,
    dayCovers,
    weekCovers,
    workloads,
    assignments,
    subjects,
    departments,
    duties,
    bellSchedules,
  ] = await Promise.all([
    StaffModel.find({
      ...tenantFilter,
      status: 'active',
      staffCategory: { $ne: 'non_academic' },
      ...(specificTeacherId ? { id: specificTeacherId } : {}),
    }).lean(),
    LeaveModel.find({
      ...tenantFilter,
      status: 'approved',
      startDate: { $lte: request.date },
      endDate: { $gte: request.date },
    })
      .select('staffId')
      .lean(),
    StaffAttendanceModel.find({
      ...tenantFilter,
      date: request.date,
      status: { $in: ['absent', 'half_day', 'on_leave'] },
    })
      .select('staffId')
      .lean(),
    TimetableModel.find({
      ...tenantFilter,
      timetableVersionId: request.timetableVersionId,
      dayOfWeek: request.dayOfWeek,
    }).lean(),
    SubstitutionRequestModel.find({
      ...tenantFilter,
      date: request.date,
      status: { $in: [...ACTIVE_COVER_STATUSES] },
      id: { $ne: request.id },
    }).lean(),
    SubstitutionRequestModel.find({
      ...tenantFilter,
      date: { $gte: weekStart, $lte: weekEnd },
      status: { $in: [...ACTIVE_COVER_STATUSES] },
    })
      .select('substituteTeacherId')
      .lean(),
    SubjectWorkloadModel.find(tenantFilter).lean(),
    ClassSubjectAssignmentModel.find(tenantFilter).lean(),
    SubjectModel.find(tenantFilter).lean(),
    DepartmentModel.find(tenantFilter).lean(),
    StaffDutyModel.find(tenantFilter).lean(),
    BellScheduleModel.find({
      ...tenantFilter,
      academicYearId: request.academicYearId,
    }).lean(),
  ])

  const absentSet = new Set<string>([request.absentTeacherId])
  for (const l of approvedLeaves) absentSet.add(l.staffId)
  for (const a of dayAttendance) absentSet.add(a.staffId)

  const busyAtPeriod = new Set<string>()
  const todayPeriodCount = new Map<string, number>()
  const teacherClassHistory = new Map<string, Set<string>>()

  for (const s of daySlots) {
    todayPeriodCount.set(s.teacherId, (todayPeriodCount.get(s.teacherId) ?? 0) + 1)
    if (s.period === request.period) busyAtPeriod.add(s.teacherId)
    const clsSet = teacherClassHistory.get(s.teacherId) ?? new Set<string>()
    if (s.classId) clsSet.add(s.classId)
    clsSet.add(s.class)
    teacherClassHistory.set(s.teacherId, clsSet)
  }

  for (const c of dayCovers) {
    if (c.substituteTeacherId && c.period === request.period) {
      busyAtPeriod.add(c.substituteTeacherId)
    }
  }

  const weeklyCoverCount = new Map<string, number>()
  for (const wc of weekCovers) {
    if (!wc.substituteTeacherId) continue
    weeklyCoverCount.set(
      wc.substituteTeacherId,
      (weeklyCoverCount.get(wc.substituteTeacherId) ?? 0) + 1,
    )
  }

  const targetSubjectLower = request.subject.trim().toLowerCase()
  const targetSubjectDoc = subjects.find(
    (s) =>
      (request.subjectId && s.id === request.subjectId) ||
      s.name.trim().toLowerCase() === targetSubjectLower ||
      s.code.trim().toLowerCase() === targetSubjectLower,
  )
  const targetDept = targetSubjectDoc?.departmentId
    ? departments.find((d) => d.id === targetSubjectDoc.departmentId)?.name
    : undefined
  const absentStaff = await StaffModel.findOne({
    ...tenantFilter,
    id: request.absentTeacherId,
  })
    .select('department')
    .lean()
  const targetDeptLower = (targetDept || absentStaff?.department || '').trim().toLowerCase()

  const teacherSubjects = new Map<string, Set<string>>()
  const teacherGrades = new Map<string, Set<string>>()

  for (const wl of workloads) {
    const sub = subjects.find((s) => s.id === wl.subjectId)
    const addSubAndGrades = (tid: string, gid?: string) => {
      if (!tid) return
      const sSet = teacherSubjects.get(tid) ?? new Set<string>()
      sSet.add(wl.subjectId)
      if (sub) sSet.add(sub.name.trim().toLowerCase())
      teacherSubjects.set(tid, sSet)
      if (gid) {
        const gSet = teacherGrades.get(tid) ?? new Set<string>()
        gSet.add(gid)
        teacherGrades.set(tid, gSet)
      }
    }
    if (wl.teacherId) {
      for (const gid of sub?.gradeIds || ['']) addSubAndGrades(wl.teacherId, gid)
    }
    for (const alloc of wl.allocations || []) {
      addSubAndGrades(alloc.teacherId, alloc.gradeId)
    }
  }

  for (const a of assignments) {
    const sSet = teacherSubjects.get(a.teacherId) ?? new Set<string>()
    sSet.add(a.subject.trim().toLowerCase())
    teacherSubjects.set(a.teacherId, sSet)
    const gSet = teacherGrades.get(a.teacherId) ?? new Set<string>()
    gSet.add(a.classId)
    gSet.add(a.className)
    teacherGrades.set(a.teacherId, gSet)
  }

  const bellDefault = bellSchedules.find((b) => !b.divisionId) ?? bellSchedules[0] ?? null
  const dutiesByStaff = new Map<string, typeof duties>()
  for (const d of duties) {
    const arr = dutiesByStaff.get(d.staffId) ?? []
    arr.push(d)
    dutiesByStaff.set(d.staffId, arr)
  }

  const candidates = []
  for (const member of staffList) {
    const isAcademic =
      member.staffCategory === 'academic' ||
      teacherSubjects.has(member.id) ||
      todayPeriodCount.has(member.id)
    if (!isAcademic && !specificTeacherId) continue

    const blockedReason = absentSet.has(member.id)
      ? 'Teacher is absent or on leave on this date'
      : busyAtPeriod.has(member.id)
        ? `Teacher already has a class or cover during period ${request.period}`
        : (() => {
            const clash = (dutiesByStaff.get(member.id) || []).find(
              (duty) =>
                doesDutyClashWithSlot(
                  duty,
                  request.dayOfWeek,
                  request.period,
                  request.startTime || '08:00',
                  request.endTime || '08:40',
                  bellDefault,
                ).hardClash,
            )
            return clash ? `Teacher has conflicting duty (${clash.dutyType})` : null
          })()

    if (blockedReason) {
      if (specificTeacherId) {
        throw new AppError(400, blockedReason, 'SUBSTITUTE_UNAVAILABLE', {
          field: 'substituteTeacherId',
        })
      }
      continue
    }

    let score = 0
    const reasons: string[] = []

    const subSet = teacherSubjects.get(member.id)
    const teachesSameSubject =
      Boolean(request.subjectId && subSet?.has(request.subjectId)) ||
      Boolean(subSet?.has(targetSubjectLower))
    if (teachesSameSubject) {
      score += 40
      reasons.push(`Teaches ${request.subject} (+40)`)
    }

    if (targetDeptLower && member.department.trim().toLowerCase() === targetDeptLower) {
      score += 20
      reasons.push(`Same department: ${member.department} (+20)`)
    }

    const gradeSet = teacherGrades.get(member.id)
    const classHist = teacherClassHistory.get(member.id)
    const familiarWithClass =
      (request.classId && (gradeSet?.has(request.classId) || classHist?.has(request.classId))) ||
      gradeSet?.has(request.class) ||
      classHist?.has(request.class)
    if (familiarWithClass) {
      score += 15
      reasons.push(`Familiar with Class ${request.class} (+15)`)
    }

    const weeklyCovers = weeklyCoverCount.get(member.id) ?? 0
    const fairnessBonus = Math.max(0, 25 - weeklyCovers * 5)
    if (fairnessBonus > 0) {
      score += fairnessBonus
      reasons.push(
        weeklyCovers === 0
          ? 'Zero covers this week (+25)'
          : `Low weekly cover load (${weeklyCovers}) (+${fairnessBonus})`,
      )
    }

    const todayPeriods = todayPeriodCount.get(member.id) ?? 0
    if (todayPeriods > 0) {
      const penalty = todayPeriods * 5
      score -= penalty
      reasons.push(`Today load: ${todayPeriods} period(s) (-${penalty})`)
    } else {
      reasons.push('Free schedule today (0 periods)')
    }

    candidates.push({
      teacherId: member.id,
      teacherName: `${member.firstName} ${member.lastName || ''}`.trim(),
      department: member.department,
      score,
      reasons,
      todayPeriods,
      weeklyCovers,
    })
  }

  candidates.sort(
    (a, b) =>
      b.score - a.score ||
      a.weeklyCovers - b.weeklyCovers ||
      a.todayPeriods - b.todayPeriods ||
      a.teacherName.localeCompare(b.teacherName),
  )

  return candidates
}

export const substitutionService = {
  syncAbsencesToSubstitutions,

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'view substitution queue')
    const tenantFilter = buildTenantFilter(req)
    const date = str(query.date) || formatLocalDateYmd(new Date())
    const statusFilter = str(query.status)

    const allForDate = await SubstitutionRequestModel.find({
      ...tenantFilter,
      date,
    })
      .sort({ period: 1, class: 1, section: 1 })
      .lean()

    const nonCancelled = allForDate.filter((r) => r.status !== 'cancelled')
    const absentTeacherIds = new Set(nonCancelled.map((r) => r.absentTeacherId))
    const pendingCount = nonCancelled.filter((r) =>
      ['pending', 'unassigned', 'declined'].includes(r.status),
    ).length
    const assignedCount = nonCancelled.filter((r) =>
      ['assigned', 'acknowledged'].includes(r.status),
    ).length
    const completedCount = nonCancelled.filter((r) => r.status === 'completed').length
    const coveredCount = assignedCount + completedCount
    const coveragePct =
      nonCancelled.length > 0 ? Math.round((coveredCount / nonCancelled.length) * 100) : 100

    const filtered =
      statusFilter && statusFilter !== 'all'
        ? allForDate.filter((r) => r.status === statusFilter)
        : allForDate

    const ids = filtered.map((r) => r.id)
    const deliveries = ids.length
      ? await SubstitutionDeliveryRecordModel.find({
          ...tenantFilter,
          substitutionRequestId: { $in: ids },
        }).lean()
      : []
    const deliveryMap = new Map(deliveries.map((d) => [d.substitutionRequestId, d]))

    return {
      date,
      kpis: {
        absentTeachersCount: absentTeacherIds.size,
        totalRequests: nonCancelled.length,
        pendingCount,
        assignedCount,
        completedCount,
        coveragePct,
      },
      requests: filtered.map((r) => ({
        ...r,
        deliveryRecord: deliveryMap.get(r.id) ?? null,
      })),
    }
  },

  async createManualAbsence(req: AuthRequest, body: Record<string, unknown>) {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'log emergency absence')
    const teacherId = str(body.teacherId)
    const date = str(body.date) || formatLocalDateYmd(new Date())
    if (!teacherId) throw new AppError(400, 'teacherId is required', 'MISSING_TEACHER')

    const periods = Array.isArray(body.periods)
      ? body.periods.map(Number).filter((n) => Number.isFinite(n) && n > 0)
      : undefined
    const notes = str(body.notes) || 'Emergency absence logged manually'

    const requests = await syncAbsencesToSubstitutions(req, {
      teacherId,
      dates: [date],
      source: 'manual',
      sourceRefId: `manual:${req.user?.sub || 'admin'}:${date}`,
      periods,
      notes,
    })

    return { date, createdOrMatchedCount: requests.length, requests }
  },

  async getCandidates(req: AuthRequest, id: string) {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'view substitute candidates')
    const tenantFilter = buildTenantFilter(req)
    const request = await SubstitutionRequestModel.findOne({ ...tenantFilter, id }).lean()
    if (!request) throw new AppError(404, 'Substitution request not found')

    const candidates = await computeEligibleCandidates(tenantFilter, request)
    return { request, candidates }
  },

  async assignSubstitute(req: AuthRequest, id: string, body: Record<string, unknown>) {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'assign substitute teacher')
    const tenantFilter = buildTenantFilter(req)
    const substituteTeacherId = str(body.substituteTeacherId)
    if (!substituteTeacherId) {
      throw new AppError(400, 'substituteTeacherId is required', 'MISSING_SUBSTITUTE', {
        field: 'substituteTeacherId',
      })
    }

    const request = await SubstitutionRequestModel.findOne({ ...tenantFilter, id }).lean()
    if (!request) throw new AppError(404, 'Substitution request not found')
    if (request.status === 'completed' || request.status === 'cancelled') {
      throw new AppError(400, `Cannot assign a ${request.status} cover request`)
    }

    const [candidate] = await computeEligibleCandidates(
      tenantFilter,
      request,
      substituteTeacherId,
    )
    if (!candidate) {
      throw new AppError(400, 'Selected staff member is not eligible', 'SUBSTITUTE_UNAVAILABLE')
    }

    const now = new Date().toISOString()
    const updated = await SubstitutionRequestModel.findOneAndUpdate(
      { ...tenantFilter, id },
      {
        $set: {
          substituteTeacherId: candidate.teacherId,
          substituteTeacherName: candidate.teacherName,
          status: 'assigned',
          assignedBy: req.user?.sub || req.user?.email || 'system',
          assignedAt: now,
          acknowledgedAt: undefined,
          declineReason: undefined,
          ...(body.notes !== undefined ? { notes: str(body.notes) } : {}),
          updatedAt: now,
        },
      },
      { new: true },
    ).lean()

    // Notify substitute via In-App + Email (do NOT expose private HR leave details)
    const staffDoc = await StaffModel.findOne({
      ...tenantFilter,
      id: candidate.teacherId,
    }).lean()
    if (staffDoc) {
      const targetUsers = await User.find({
        schoolId: staffDoc.schoolId,
        $or: [{ id: staffDoc.id }, ...(staffDoc.email ? [{ email: staffDoc.email.toLowerCase() }] : [])],
        isActive: true,
      })
        .select('id email role')
        .lean()

      if (targetUsers.length > 0) {
        await notificationService.notifyUsers({
          req,
          tenantId: request.tenantId,
          schoolId: request.schoolId,
          settingKey: 'facultyReminders',
          users: targetUsers,
          type: 'substitution_assigned',
          title: 'Substitution Cover Assigned',
          message: `You have been assigned cover for Class ${request.class}-${request.section} (${request.subject}) on ${request.date}, Period ${request.period}${request.startTime ? ` (${request.startTime}–${request.endTime})` : ''}${request.room ? ` in ${request.room}` : ''}.`,
          sourceType: 'substitution_request',
          sourceId: `assign:${request.id}:${candidate.teacherId}`,
        })
      }
    }

    await invalidateSubstitutionCaches()
    return updated
  },

  async listMyCovers(req: AuthRequest, query: Record<string, unknown> = {}) {
    const tenantFilter = buildTenantFilter(req)
    const staff = await resolveStaffForRequest(req)
    const teacherIds = [...new Set([staff?.id, req.user?.sub].filter((x): x is string => Boolean(x)))]
    if (!teacherIds.length) return []

    const fromDate = str(query.date) || formatLocalDateYmd(new Date())
    const filter: Record<string, unknown> = {
      ...tenantFilter,
      substituteTeacherId: { $in: teacherIds },
      status: { $in: [...ACTIVE_COVER_STATUSES] },
      date: query.date ? fromDate : { $gte: fromDate },
    }

    const items = await SubstitutionRequestModel.find(filter)
      .sort({ date: 1, period: 1 })
      .limit(100)
      .lean()

    const ids = items.map((i) => i.id)
    const deliveries = ids.length
      ? await SubstitutionDeliveryRecordModel.find({
          ...tenantFilter,
          substitutionRequestId: { $in: ids },
        }).lean()
      : []
    const deliveryMap = new Map(deliveries.map((d) => [d.substitutionRequestId, d]))

    return items.map((item) => ({
      ...item,
      deliveryRecord: deliveryMap.get(item.id) ?? null,
    }))
  },

  async acknowledgeCover(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const request = await SubstitutionRequestModel.findOne({ ...tenantFilter, id }).lean()
    if (!request) throw new AppError(404, 'Substitution request not found')

    const staff = await resolveStaffForRequest(req)
    const teacherIds = new Set([staff?.id, req.user?.sub].filter((x): x is string => Boolean(x)))
    const isManager = TIMETABLE_MANAGE_ROLES.has(req.user?.role || '')
    if (!isManager && (!request.substituteTeacherId || !teacherIds.has(request.substituteTeacherId))) {
      throw new AppError(403, 'You can only respond to substitutions assigned to you')
    }

    const action = str(body.action)
    const reason = str(body.reason)
    const now = new Date().toISOString()

    if (action === 'accept') {
      if (request.status !== 'assigned' && request.status !== 'acknowledged') {
        throw new AppError(400, 'Cover request is not awaiting acknowledgement')
      }
      const updated = await SubstitutionRequestModel.findOneAndUpdate(
        { ...tenantFilter, id },
        { $set: { status: 'acknowledged', acknowledgedAt: now, updatedAt: now } },
        { new: true },
      ).lean()
      await invalidateSubstitutionCaches()
      return updated
    }

    if (action === 'decline') {
      const declinedByName = request.substituteTeacherName || (staff ? `${staff.firstName} ${staff.lastName}` : 'Teacher')
      const updated = await SubstitutionRequestModel.findOneAndUpdate(
        { ...tenantFilter, id },
        {
          $set: {
            status: 'pending',
            substituteTeacherId: undefined,
            substituteTeacherName: undefined,
            declineReason: reason || `Declined by ${declinedByName}`,
            updatedAt: now,
          },
        },
        { new: true },
      ).lean()

      const coordinators = await User.find({
        schoolId: request.schoolId,
        role: { $in: ['admin', 'principal', 'hod'] },
        isActive: true,
      })
        .select('id email role')
        .lean()
      if (coordinators.length > 0) {
        await notificationService.notifyUsers({
          req,
          tenantId: request.tenantId,
          schoolId: request.schoolId,
          settingKey: 'facultyReminders',
          users: coordinators,
          type: 'substitution_declined',
          title: 'Substitution Cover Declined',
          message: `${declinedByName} declined cover for Class ${request.class}-${request.section} (${request.subject}) on ${request.date} Period ${request.period}${reason ? `: "${reason}"` : ''}. Request reopened for assignment.`,
          sourceType: 'substitution_request',
          sourceId: `decline:${request.id}:${now}`,
        })
      }

      await invalidateSubstitutionCaches()
      return updated
    }

    throw new AppError(400, 'action must be accept or decline')
  },

  async recordDelivery(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const request = await SubstitutionRequestModel.findOne({ ...tenantFilter, id }).lean()
    if (!request) throw new AppError(404, 'Substitution request not found')

    const staff = await resolveStaffForRequest(req)
    const teacherIds = new Set([staff?.id, req.user?.sub].filter((x): x is string => Boolean(x)))
    const isManager = TIMETABLE_MANAGE_ROLES.has(req.user?.role || '')
    if (!isManager && (!request.substituteTeacherId || !teacherIds.has(request.substituteTeacherId))) {
      throw new AppError(403, 'You can only log delivery for substitutions assigned to you')
    }
    if (!request.substituteTeacherId) {
      throw new AppError(400, 'Substitution has no assigned teacher yet')
    }

    const now = new Date().toISOString()
    const existing = await SubstitutionDeliveryRecordModel.findOne({
      substitutionRequestId: request.id,
    }).lean()

    const payload: ISubstitutionDeliveryRecord = withTimestamps(
      {
        id: existing?.id ?? `subdel-${uuidv4().slice(0, 8)}`,
        tenantId: request.tenantId,
        schoolId: request.schoolId,
        substitutionRequestId: request.id,
        date: request.date,
        originalSlotId: request.originalSlotId,
        substituteTeacherId: request.substituteTeacherId,
        conducted: body.conducted !== false,
        topicsCovered: str(body.topicsCovered) || undefined,
        homeworkAssigned: str(body.homeworkAssigned) || undefined,
        notes: str(body.notes) || undefined,
        recordedAt: now,
      },
      existing ?? undefined,
    )

    if (existing) {
      await SubstitutionDeliveryRecordModel.updateOne({ id: existing.id }, { $set: payload })
    } else {
      await SubstitutionDeliveryRecordModel.create(payload)
    }

    const updatedRequest = await SubstitutionRequestModel.findOneAndUpdate(
      { ...tenantFilter, id },
      { $set: { status: 'completed', updatedAt: now } },
      { new: true },
    ).lean()

    await invalidateSubstitutionCaches()
    return { request: updatedRequest, deliveryRecord: payload }
  },
}
