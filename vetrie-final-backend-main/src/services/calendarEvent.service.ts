import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter, resolveSchoolScope } from '../middleware/tenantScope.js'
import { AcademicYearModel } from '../models/AcademicYear.js'
import { CalendarModel, type ICalendarEvent, type ICalendarParticipant } from '../models/CalendarEvent.js'
import { DepartmentModel } from '../models/Department.js'
import { ParentModel } from '../models/Parent.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { StaffModel } from '../models/Staff.js'
import { StudentModel } from '../models/Student.js'
import { StudentParentLinkModel } from '../models/StudentParentLink.js'
import { TimetableModel } from '../models/Timetable.js'
import { User } from '../models/User.js'
import { withTimestamps } from '../models/base.js'
import { AppError, paginate, parseListQuery, searchFilter, sortItems } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { createEntityService } from './base/entity.service.js'
import { addDaysYmd } from './attendanceReport.service.js'

const base = createEntityService({
  model: CalendarModel,
  resource: 'calendar',
  searchKeys: ['title', 'description'],
})

const BLOCK_ALLOWED_ROLES = new Set(['admin', 'super_admin', 'principal', 'hod', 'hr', 'teacher'])
const MANDATORY_BLOCK_ROLES = new Set(['admin', 'super_admin', 'principal', 'hod', 'hr'])
const STAFF_ROLES = new Set(['admin', 'super_admin', 'principal', 'hod', 'teacher', 'hr', 'staff', 'cre', 'crm', 'accounts', 'accountant', 'inventory'])
const ACADEMIC_STAFF_ROLES = new Set(['teacher', 'hod', 'principal'])
const ADMIN_STAFF_ROLES = new Set(['admin', 'hr', 'staff', 'cre', 'crm', 'accounts', 'accountant', 'inventory'])

const DEFAULT_CATEGORY_COLOR: Record<'event' | 'meeting' | 'holiday', string> = {
  event: '#008C95',
  meeting: '#1D4ED8',
  holiday: '#EA580C',
}

function validateDates(startRaw: unknown, endRaw: unknown) {
  const start = String(startRaw || '').slice(0, 10)
  const end = String(endRaw || start).slice(0, 10)
  if (!start) throw new AppError(400, 'Start date is required')
  if (end < start) throw new AppError(400, 'End date cannot be earlier than start date')
  return { start, end }
}

function toMinutes(hhmm?: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim())
  if (!m) return null
  const hh = Number(m[1])
  const mm = Number(m[2])
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null
  return hh * 60 + mm
}

function minutesToHHmm(total: number): string {
  const hh = Math.floor(total / 60)
  const mm = total % 60
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

function validateMeetingLink(mode?: string, link?: string): string | undefined {
  const trimmed = String(link || '').trim()
  if (!trimmed) return undefined
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new AppError(400, 'Please enter a valid Google Meet or meeting URL (e.g. https://meet.google.com/xxx-xxxx-xxx)')
  }
  if (!['https:', 'http:'].includes(parsed.protocol)) {
    throw new AppError(400, 'Meeting URL must start with https:// or http://')
  }
  if (mode === 'in_person') return undefined
  return parsed.toString()
}

function inferCategory(evt: { category?: string; type?: string }): 'event' | 'meeting' | 'holiday' {
  if (evt.category === 'holiday' || evt.category === 'meeting' || evt.category === 'event') {
    return evt.category
  }
  if (evt.type === 'holiday') return 'holiday'
  if (evt.type === 'meeting') return 'meeting'
  return 'event'
}

interface CalendarCallerContext {
  userId: string
  role: string
  email: string
  tenantId: string
  schoolId: string
  department?: string
  staffId?: string
  isAcademicStaff: boolean
  isAdminStaff: boolean
  isClassTeacher: boolean
  isSubjectTeacher: boolean
  isCoordinator: boolean
  studentId?: string
  parentId?: string
  grades: Set<string>
  sections: Set<string> // "Grade::Section"
}

async function resolveCallerContext(req: AuthRequest): Promise<CalendarCallerContext> {
  const scope = resolveSchoolScope(req)
  const tenantId = String(scope.tenantId || req.user?.tenantId || '')
  const schoolId = String(scope.schoolId || req.user?.schoolId || '')
  const userId = String(req.user?.sub || '')
  const role = String(req.user?.role || '')
  const email = String(req.user?.email || '').toLowerCase()

  const [userDoc, staffDoc] = await Promise.all([
    userId ? User.findOne({ id: userId }).select('department designation studentId parentId').lean() : null,
    email && schoolId
      ? StaffModel.findOne({
          tenantId,
          schoolId,
          email: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
        }).lean()
      : null,
  ])

  const grades = new Set<string>()
  const sections = new Set<string>()
  let isClassTeacher = false
  let isSubjectTeacher = false
  let isCoordinator = false

  if (staffDoc) {
    if (staffDoc.classTeacherEligible || staffDoc.academicRoles?.includes('class_teacher')) {
      isClassTeacher = true
    }
    if (
      (staffDoc.teachingSubjects && staffDoc.teachingSubjects.length > 0) ||
      staffDoc.academicRoles?.includes('subject_teacher')
    ) {
      isSubjectTeacher = true
    }
    if (staffDoc.coordinatorEligible || role === 'hod' || staffDoc.academicRoles?.includes('coordinator')) {
      isCoordinator = true
    }
    ;(staffDoc.eligibleGrades || []).forEach((g) => grades.add(g))
  } else if (role === 'hod') {
    isCoordinator = true
  } else if (role === 'teacher') {
    isSubjectTeacher = true
  }

  if (schoolId && staffDoc?.id) {
    const [assignedClasses, assignedSlots] = await Promise.all([
      SchoolClassModel.find({
        tenantId,
        schoolId,
        status: 'active',
        $or: [
          { coordinatorId: staffDoc.id },
          { 'sections.classTeacherId': staffDoc.id },
          { 'sections.classTeacherIds': staffDoc.id },
          { 'sections.coordinatorId': staffDoc.id },
        ],
      })
        .select('gradeLabel name sections')
        .lean(),
      TimetableModel.find({ tenantId, schoolId, teacherId: staffDoc.id })
        .select('class section')
        .lean(),
    ])
    for (const cls of assignedClasses) {
      const g = cls.gradeLabel || cls.name
      if (g) grades.add(g)
      if (cls.coordinatorId === staffDoc.id) isCoordinator = true
      for (const sec of cls.sections || []) {
        if (
          sec.classTeacherId === staffDoc.id ||
          sec.classTeacherIds?.includes(staffDoc.id)
        ) {
          isClassTeacher = true
          if (g && sec.name) sections.add(`${g}::${sec.name}`)
        }
        if (sec.coordinatorId === staffDoc.id) {
          isCoordinator = true
          if (g && sec.name) sections.add(`${g}::${sec.name}`)
        }
      }
    }
    for (const sl of assignedSlots) {
      isSubjectTeacher = true
      if (sl.class) grades.add(sl.class)
      if (sl.class && sl.section) sections.add(`${sl.class}::${sl.section}`)
    }
  }

  const studentId = req.user?.studentId || userDoc?.studentId
  if (role === 'student' && studentId && schoolId) {
    const stu = await StudentModel.findOne({ id: studentId, tenantId, schoolId })
      .select('class section')
      .lean()
    if (stu?.class) {
      grades.add(stu.class)
      if (stu.section) sections.add(`${stu.class}::${stu.section}`)
    }
  }

  const parentId = req.user?.parentId || userDoc?.parentId
  if (role === 'parent' && parentId && schoolId) {
    const links = await StudentParentLinkModel.find({ tenantId, schoolId, parentId }).lean()
    const childIds = links.map((l) => l.studentId)
    if (childIds.length > 0) {
      const kids = await StudentModel.find({ id: { $in: childIds }, tenantId, schoolId })
        .select('class section')
        .lean()
      for (const k of kids) {
        if (k.class) {
          grades.add(k.class)
          if (k.section) sections.add(`${k.class}::${k.section}`)
        }
      }
    }
  }

  const dept = staffDoc?.department || userDoc?.department || undefined
  const isAcademicStaff =
    ACADEMIC_STAFF_ROLES.has(role) || staffDoc?.staffCategory === 'academic'
  const isAdminStaff =
    ADMIN_STAFF_ROLES.has(role) || staffDoc?.staffCategory === 'non_academic'

  return {
    userId,
    role,
    email,
    tenantId,
    schoolId,
    department: dept,
    staffId: staffDoc?.id,
    isAcademicStaff,
    isAdminStaff,
    isClassTeacher,
    isSubjectTeacher,
    isCoordinator,
    studentId,
    parentId,
    grades,
    sections,
  }
}

function canCallerViewCalendarEvent(event: Partial<ICalendarEvent>, ctx: CalendarCallerContext): boolean {
  const scopes = event.audienceScopes && event.audienceScopes.length > 0 ? event.audienceScopes : null

  // Strictly private events ("only_me") MUST only appear for organizer — never exposed to others or exports
  if (scopes && scopes.length === 1 && scopes[0] === 'only_me') {
    return Boolean(ctx.userId && event.organizerId === ctx.userId)
  }
  if (scopes?.includes('only_me') && scopes.length === 1) {
    return Boolean(ctx.userId && event.organizerId === ctx.userId)
  }

  // Organizer always sees their own created events/meetings
  if (ctx.userId && event.organizerId && event.organizerId === ctx.userId) {
    return true
  }

  // Explicit meeting participant always sees their meeting
  if (event.participants?.length) {
    const isPart = event.participants.some(
      (p) =>
        (p.userId && p.userId === ctx.userId) ||
        (ctx.staffId && p.staffId && p.staffId === ctx.staffId) ||
        (ctx.email && p.email && p.email.toLowerCase() === ctx.email),
    )
    if (isPart) return true
  }

  // Meetings without audienceScopes are visible only to organizer + participants (+ admins if school-wide)
  const category = inferCategory(event)
  if (!scopes) {
    if (category === 'meeting') {
      return ['admin', 'super_admin', 'principal'].includes(ctx.role) && !event.participants?.length
    }
    if (event.class && ctx.role === 'student') {
      return ctx.grades.has(event.class)
    }
    return true
  }

  const targets = event.audienceTargets || {}

  for (const s of scopes) {
    if (s === 'only_me') {
      if (ctx.userId && event.organizerId === ctx.userId) return true
    } else if (s === 'all_users') {
      return true
    } else if (s === 'all_students' && ctx.role === 'student') {
      return true
    } else if (s === 'all_parents' && ctx.role === 'parent') {
      return true
    } else if (s === 'all_staff' && (STAFF_ROLES.has(ctx.role) || Boolean(ctx.staffId))) {
      return true
    } else if (s === 'academic_staff' && ctx.isAcademicStaff) {
      return true
    } else if (s === 'administrative_staff' && ctx.isAdminStaff) {
      return true
    } else if (s === 'class_teachers' && ctx.isClassTeacher) {
      return true
    } else if (s === 'subject_teachers' && ctx.isSubjectTeacher) {
      return true
    } else if (s === 'coordinators' && ctx.isCoordinator) {
      return true
    } else if (s === 'selected_departments') {
      if (ctx.department && (targets.departments || []).includes(ctx.department)) return true
    } else if (s === 'selected_grades') {
      if ((targets.grades || []).some((g) => ctx.grades.has(g))) return true
    } else if (s === 'selected_sections') {
      if ((targets.sections || []).some((sec) => ctx.sections.has(sec))) return true
    } else if (s === 'selected_students') {
      if (ctx.studentId && (targets.studentIds || []).includes(ctx.studentId)) return true
    } else if (s === 'selected_parents') {
      if (ctx.parentId && (targets.parentIds || []).includes(ctx.parentId)) return true
    } else if (s === 'selected_staff') {
      if (ctx.staffId && (targets.staffIds || []).includes(ctx.staffId)) return true
    } else if (s === 'individual_users') {
      if (ctx.userId && (targets.userIds || []).includes(ctx.userId)) return true
    }
  }

  // Permitted admins see school events EXCEPT private `only_me` or un-shared personal meetings
  if (['admin', 'super_admin', 'principal'].includes(ctx.role) && !scopes.includes('only_me')) {
    return true
  }

  return false
}

async function syncHolidayWithAcademicYears(
  tenantId: string,
  schoolId: string,
  event: ICalendarEvent,
  mode: 'upsert' | 'remove',
) {
  if (!tenantId || !schoolId) return
  const sourcePrefix = `calhol_${event.id}_`
  const years = await AcademicYearModel.find({ tenantId, schoolId })
  const now = new Date().toISOString()

  for (const year of years) {
    // Strip previous entries synced from this calendar holiday
    const retained = (year.holidays || []).filter((h) => !String(h.id || '').startsWith(sourcePrefix))

    if (mode === 'upsert' && event.excludeFromWorkingDays !== false) {
      const start = String(event.startDate || '').slice(0, 10)
      const end = String(event.endDate || start).slice(0, 10)
      const existingDates = new Set(retained.map((h) => String(h.date || '').slice(0, 10)))

      const termStarts = (year.terms || []).map((t) => String(t.start || '').slice(0, 10)).filter(Boolean)
      const termEnds = (year.terms || []).map((t) => String(t.end || '').slice(0, 10)).filter(Boolean)
      const effectiveStart = [year.start ? String(year.start).slice(0, 10) : '', ...termStarts]
        .filter(Boolean)
        .sort()[0]
      const effectiveEnd = [year.end ? String(year.end).slice(0, 10) : '', ...termEnds]
        .filter(Boolean)
        .sort()
        .reverse()[0]

      let cur = start
      let safety = 0
      while (cur && cur <= end && safety < 370) {
        const inYearStart = !effectiveStart || cur >= effectiveStart
        const inYearEnd = !effectiveEnd || cur <= effectiveEnd
        if (inYearStart && inYearEnd && !existingDates.has(cur)) {
          retained.push({
            id: `${sourcePrefix}${cur}`,
            date: cur,
            name: event.title,
            type: event.holidayCategory || 'school',
          })
          existingDates.add(cur)
        }
        cur = addDaysYmd(cur, 1)
        safety += 1
      }
    }

    year.holidays = retained
    year.updatedAt = now
    await year.save()
  }

  await cacheDelPattern('cache:*/academics*')
  await cacheDelPattern('cache:*/academic_years*')
  await cacheDelPattern('cache:*/attendance*')
}

async function hydrateParticipants(
  tenantFilter: Record<string, unknown>,
  rawParticipants: unknown,
  blockCalendar: boolean,
  existingParticipants?: ICalendarParticipant[],
): Promise<ICalendarParticipant[]> {
  if (!Array.isArray(rawParticipants) || rawParticipants.length === 0) return []
  const existingMap = new Map(
    (existingParticipants || []).map((p) => [p.participantKey, p]),
  )

  const userIds: string[] = []
  const staffIds: string[] = []
  for (const item of rawParticipants as Array<Record<string, unknown>>) {
    if (item.userId) userIds.push(String(item.userId))
    if (item.staffId) staffIds.push(String(item.staffId))
  }

  const [users, staffList] = await Promise.all([
    userIds.length
      ? User.find({ id: { $in: userIds } }).select('id firstName lastName email role department').lean()
      : Promise.resolve([]),
    staffIds.length
      ? StaffModel.find({ ...tenantFilter, id: { $in: staffIds } }).select('id firstName lastName email department designation').lean()
      : Promise.resolve([]),
  ])

  const userById = new Map(users.map((u) => [u.id, u]))
  const staffById = new Map(staffList.map((s) => [s.id, s]))

  // Cross-link staff <-> user via email so response checks work cleanly
  const emails = [
    ...users.map((u) => u.email?.toLowerCase()),
    ...staffList.map((s) => s.email?.toLowerCase()),
  ].filter(Boolean) as string[]

  const usersByEmail = emails.length
    ? await User.find({ email: { $in: emails } }).select('id email role').lean()
    : []
  const emailToUser = new Map(usersByEmail.map((u) => [u.email.toLowerCase(), u]))

  const dedup = new Map<string, ICalendarParticipant>()

  for (const raw of rawParticipants as Array<Record<string, unknown>>) {
    const uid = raw.userId ? String(raw.userId) : undefined
    const sid = raw.staffId ? String(raw.staffId) : undefined
    const uDoc = uid ? userById.get(uid) : undefined
    const sDoc = sid ? staffById.get(sid) : undefined
    const email = (uDoc?.email || sDoc?.email || (raw.email ? String(raw.email) : undefined))?.toLowerCase()
    const linkedUser = uDoc || (email ? emailToUser.get(email) : undefined)

    const participantKey = linkedUser?.id || sid || email || String(raw.participantKey || '')
    if (!participantKey || dedup.has(participantKey)) continue

    const name =
      String(raw.name || '').trim() ||
      (sDoc ? `${sDoc.firstName} ${sDoc.lastName}`.trim() : '') ||
      (uDoc ? `${uDoc.firstName} ${uDoc.lastName}`.trim() : '') ||
      email ||
      'Participant'

    const prev = existingMap.get(participantKey)
    const responseStatus = prev?.responseStatus || 'pending'
    dedup.set(participantKey, {
      participantKey,
      userId: linkedUser?.id || uid,
      staffId: sid,
      name,
      email,
      role: linkedUser?.role || sDoc?.designation || (raw.role ? String(raw.role) : undefined),
      department: sDoc?.department || uDoc?.department || (raw.department ? String(raw.department) : undefined),
      responseStatus,
      slotBlocked: blockCalendar && responseStatus !== 'declined',
      respondedAt: prev?.respondedAt,
    })
  }

  return Array.from(dedup.values())
}

export const calendarEventService = {
  ...base,

  async getOptions(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const [departments, classes, staff, students, parents, users] = await Promise.all([
      DepartmentModel.find({ ...tenantFilter, active: true }).select('id name').sort({ name: 1 }).lean(),
      SchoolClassModel.find({ ...tenantFilter, status: 'active' }).sort({ order: 1, gradeLabel: 1 }).lean(),
      StaffModel.find({ ...tenantFilter, status: 'active' })
        .select('id firstName lastName email department designation staffCategory academicRoles')
        .sort({ firstName: 1 })
        .lean(),
      StudentModel.find({ ...tenantFilter, status: 'active' })
        .select('id firstName lastName class section rollNumber')
        .sort({ firstName: 1 })
        .limit(500)
        .lean(),
      ParentModel.find({ ...tenantFilter, status: 'active' })
        .select('id firstName lastName email phone')
        .sort({ firstName: 1 })
        .limit(500)
        .lean(),
      User.find({
        ...(tenantFilter.tenantId ? { tenantId: tenantFilter.tenantId } : {}),
        ...(tenantFilter.schoolId ? { $or: [{ schoolId: tenantFilter.schoolId }, { role: 'super_admin' }] } : {}),
        isActive: true,
      })
        .select('id firstName lastName email role department')
        .sort({ firstName: 1 })
        .limit(500)
        .lean(),
    ])

    const emailToUserId = new Map(users.map((u) => [u.email.toLowerCase(), u.id]))
    const grades = [...new Set(classes.map((c) => c.gradeLabel || c.name).filter(Boolean))]
    const sections = classes.flatMap((c) => {
      const grade = c.gradeLabel || c.name
      return (c.sections || []).map((s) => ({
        key: `${grade}::${s.name}`,
        label: `${grade} - ${s.name}`,
        grade,
        section: s.name,
      }))
    })

    const role = String(req.user?.role || '')
    return {
      departments: departments.map((d) => ({ id: d.id, name: d.name })),
      grades,
      sections,
      staff: staff.map((s) => ({
        id: s.id,
        userId: emailToUserId.get((s.email || '').toLowerCase()),
        name: `${s.firstName} ${s.lastName}`.trim(),
        email: s.email,
        department: s.department,
        designation: s.designation,
        staffCategory: s.staffCategory,
      })),
      students: students.map((st) => ({
        id: st.id,
        name: `${st.firstName} ${st.lastName}`.trim(),
        class: st.class,
        section: st.section,
        rollNumber: st.rollNumber,
      })),
      parents: parents.map((p) => ({
        id: p.id,
        name: `${p.firstName} ${p.lastName}`.trim(),
        email: p.email,
        phone: p.phone,
      })),
      users: users.map((u) => ({
        id: u.id,
        name: `${u.firstName} ${u.lastName}`.trim() || u.email,
        email: u.email,
        role: u.role,
        department: u.department,
      })),
      permissions: {
        canBlockCalendars: BLOCK_ALLOWED_ROLES.has(role),
        canMandatoryBlock: MANDATORY_BLOCK_ROLES.has(role),
      },
    }
  },

  async checkConflicts(req: AuthRequest, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const date = String(body.date || body.startDate || '').slice(0, 10)
    const startTime = String(body.startTime || '').trim()
    const endTime = String(body.endTime || '').trim()
    const excludeEventId = body.excludeEventId ? String(body.excludeEventId) : undefined
    const participantKeys = Array.isArray(body.participantKeys)
      ? body.participantKeys.map(String).filter(Boolean)
      : []

    if (!date || !startTime || !endTime) {
      throw new AppError(400, 'date, startTime, and endTime are required')
    }
    const reqStart = toMinutes(startTime)
    const reqEnd = toMinutes(endTime)
    if (reqStart === null || reqEnd === null || reqEnd <= reqStart) {
      throw new AppError(400, 'End time must be after start time')
    }

    const sameDayEvents = await CalendarModel.find({
      ...tenantFilter,
      startDate: { $lte: date },
      endDate: { $gte: date },
      meetingStatus: { $ne: 'cancelled' },
      ...(excludeEventId ? { id: { $ne: excludeEventId } } : {}),
    }).lean()

    const blockedEvents = sameDayEvents.filter(
      (e) =>
        (e.category === 'meeting' || e.type === 'meeting') &&
        e.blockCalendar !== false &&
        e.startTime &&
        e.endTime,
    )

    const participantStatuses = participantKeys.map((pKey) => {
      const conflicts = []
      for (const ev of blockedEvents) {
        const es = toMinutes(ev.startTime)
        const ee = toMinutes(ev.endTime)
        if (es === null || ee === null) continue
        const overlaps = es < reqEnd && ee > reqStart
        if (!overlaps) continue

        const isOrg = ev.organizerId === pKey
        const matchedPart = (ev.participants || []).find(
          (p) =>
            p.participantKey === pKey ||
            p.userId === pKey ||
            p.staffId === pKey ||
            p.email?.toLowerCase() === pKey.toLowerCase(),
        )
        const isBusy = isOrg || (matchedPart && matchedPart.slotBlocked && matchedPart.responseStatus !== 'declined')
        if (isBusy) {
          conflicts.push({
            eventId: ev.id,
            title: ev.title,
            startTime: ev.startTime,
            endTime: ev.endTime,
          })
        }
      }
      return {
        participantKey: pKey,
        available: conflicts.length === 0,
        conflicts,
      }
    })

    // Suggest conflict-free windows on the same day
    const duration = Math.max(30, reqEnd - reqStart)
    const suggestedSlots: Array<{ startTime: string; endTime: string }> = []
    for (let t = 8 * 60; t + duration <= 18 * 60 && suggestedSlots.length < 5; t += 30) {
      const candStart = t
      const candEnd = t + duration
      const hasAnyConflict = participantKeys.some((pKey) =>
        blockedEvents.some((ev) => {
          const es = toMinutes(ev.startTime)
          const ee = toMinutes(ev.endTime)
          if (es === null || ee === null) return false
          if (!(es < candEnd && ee > candStart)) return false
          const isOrg = ev.organizerId === pKey
          const mp = (ev.participants || []).find(
            (p) => p.participantKey === pKey || p.userId === pKey || p.staffId === pKey,
          )
          return isOrg || (mp && mp.slotBlocked && mp.responseStatus !== 'declined')
        }),
      )
      if (!hasAnyConflict && !(candStart === reqStart && candEnd === reqEnd)) {
        suggestedSlots.push({
          startTime: minutesToHHmm(candStart),
          endTime: minutesToHHmm(candEnd),
        })
      }
    }

    const busyCount = participantStatuses.filter((p) => !p.available).length
    return {
      date,
      startTime,
      endTime,
      hasConflicts: busyCount > 0,
      busyCount,
      participantStatuses,
      suggestedSlots,
    }
  },

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const { page, limit, search, sortBy, sortOrder, status, extra } = parseListQuery(query)
    const tenantFilter = buildTenantFilter(req)
    if (req.user?.role !== 'super_admin' && !tenantFilter.tenantId) {
      throw new AppError(403, 'Tenant scope required')
    }

    const monthParam = extra.month ? String(extra.month).trim() : ''
    const dateParam = extra.date ? String(extra.date).trim().slice(0, 10) : ''
    const categoryParam = extra.category ? String(extra.category).trim().toLowerCase() : ''
    const cleanExtra = { ...extra }
    delete cleanExtra.month
    delete cleanExtra.date
    delete cleanExtra.category

    const filter: Record<string, unknown> = { ...tenantFilter, ...cleanExtra }
    if (status) filter.status = status

    if (/^\d{4}-\d{2}$/.test(monthParam)) {
      const [yStr, mStr] = monthParam.split('-')
      const y = Number(yStr)
      const m = Number(mStr)
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
      const monthStart = `${yStr}-${mStr}-01`
      const monthEnd = `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`
      filter.startDate = { $lte: monthEnd }
      filter.endDate = { $gte: monthStart }
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      filter.startDate = { $lte: dateParam }
      filter.endDate = { $gte: dateParam }
    }

    const callerCtx = await resolveCallerContext(req)
    const rawItems = (await CalendarModel.find(filter).lean()) as unknown as ICalendarEvent[]

    // Enforce audience / private event visibility + category tab filter
    let visible = rawItems
      .filter((ev) => canCallerViewCalendarEvent(ev, callerCtx))
      .filter((ev) => {
        if (!categoryParam || categoryParam === 'all') return true
        return inferCategory(ev) === categoryParam
      })
      .map((ev) => ({
        ...ev,
        category: inferCategory(ev),
      }))

    visible = searchFilter(visible as unknown as Record<string, unknown>[], search, [
      'title',
      'description',
      'location',
      'agenda',
      'department',
    ]) as unknown as Array<ICalendarEvent & { category: 'event' | 'meeting' | 'holiday' }>

    const sorted = sortItems(
      visible as unknown as Record<string, unknown>[],
      sortBy || 'startDate',
      (sortOrder || 'asc') as 'asc' | 'desc',
    )
    return paginate(sorted, page, limit)
  },

  async create(req: AuthRequest, body: Record<string, unknown>) {
    const scope = resolveSchoolScope(req)
    const tenantFilter = buildTenantFilter(req)
    const tenantId = String(scope.tenantId || tenantFilter.tenantId || body.tenantId || '')
    const schoolId = String(scope.schoolId || tenantFilter.schoolId || body.schoolId || '')
    if (!tenantId || !schoolId) throw new AppError(400, 'School scope required')

    const { start, end } = validateDates(body.startDate, body.endDate)
    const type = String(body.type || (body.category === 'holiday' ? 'holiday' : body.category === 'meeting' ? 'meeting' : 'event'))
    const category = inferCategory({
      category: body.category ? String(body.category) : undefined,
      type,
    })

    const role = String(req.user?.role || '')
    const blockCalendar = Boolean(body.blockCalendar)
    const isMandatoryBlocking = Boolean(body.isMandatoryBlocking)
    if (blockCalendar && !BLOCK_ALLOWED_ROLES.has(role)) {
      throw new AppError(403, 'You do not have permission to block participants calendars')
    }
    if (isMandatoryBlocking && !MANDATORY_BLOCK_ROLES.has(role)) {
      throw new AppError(403, 'Only authorized leadership roles can schedule mandatory blocking meetings')
    }

    if (Array.isArray(body.audienceScopes) && body.audienceScopes.length === 0 && category === 'event') {
      throw new AppError(400, 'Please select at least one recipient under Visible To')
    }

    const startTime = body.startTime ? String(body.startTime).trim() : undefined
    const endTime = body.endTime ? String(body.endTime).trim() : undefined
    if (category === 'meeting' && startTime && endTime) {
      const sM = toMinutes(startTime)
      const eM = toMinutes(endTime)
      if (sM === null || eM === null || eM <= sM) {
        throw new AppError(400, 'Meeting end time must be after start time')
      }
    }

    const meetingMode = (body.meetingMode || 'in_person') as 'in_person' | 'online' | 'hybrid'
    const meetingLink =
      category === 'meeting' ? validateMeetingLink(meetingMode, body.meetingLink as string) : undefined

    const organizerUser = req.user?.sub
      ? await User.findOne({ id: req.user.sub }).select('firstName lastName email').lean()
      : null
    const organizerName =
      String(body.organizerName || '').trim() ||
      (organizerUser ? `${organizerUser.firstName} ${organizerUser.lastName}`.trim() : '') ||
      req.user?.email ||
      'Organizer'

    const participants =
      category === 'meeting'
        ? await hydrateParticipants(tenantFilter, body.participants, blockCalendar)
        : undefined

    const color =
      body.color && String(body.color).trim()
        ? String(body.color).trim()
        : DEFAULT_CATEGORY_COLOR[category]

    const audienceScopes = Array.isArray(body.audienceScopes) && body.audienceScopes.length > 0
      ? body.audienceScopes.map(String)
      : category === 'meeting'
        ? undefined
        : ['all_users']

    const doc = withTimestamps<Omit<ICalendarEvent, 'createdAt' | 'updatedAt'> & Record<string, unknown>>({
      id: `cal-${uuidv4().slice(0, 8)}`,
      tenantId,
      schoolId,
      title: String(body.title || '').trim(),
      description: body.description ? String(body.description).trim() : undefined,
      type,
      category,
      startDate: start,
      endDate: end,
      startTime,
      endTime,
      allDay: category === 'holiday' ? body.allDay !== false : Boolean(body.allDay),
      location: body.location ? String(body.location).trim() : undefined,
      class: body.class ? String(body.class).trim() : undefined,
      color,
      organizerId: req.user?.sub,
      organizerName,
      organizerEmail: req.user?.email,
      audienceScopes,
      audienceTargets: body.audienceTargets as ICalendarEvent['audienceTargets'],
      meetingType: category === 'meeting' ? String(body.meetingType || 'internal_discussion') : undefined,
      meetingMode: category === 'meeting' ? meetingMode : undefined,
      meetingLink,
      agenda: category === 'meeting' && body.agenda ? String(body.agenda).trim() : undefined,
      department: category === 'meeting' && body.department ? String(body.department).trim() : undefined,
      blockCalendar: category === 'meeting' ? blockCalendar : false,
      isMandatoryBlocking: category === 'meeting' ? isMandatoryBlocking : false,
      reminderMinutes:
        category === 'meeting' && body.reminderMinutes !== undefined
          ? Number(body.reminderMinutes)
          : undefined,
      participants,
      meetingStatus: category === 'meeting' ? 'scheduled' : undefined,
      holidayCategory:
        category === 'holiday'
          ? ((body.holidayCategory || 'school') as ICalendarEvent['holidayCategory'])
          : undefined,
      campus: category === 'holiday' && body.campus ? String(body.campus).trim() : undefined,
      excludeFromWorkingDays:
        category === 'holiday' ? body.excludeFromWorkingDays !== false : false,
    }) as unknown as ICalendarEvent

    if (!doc.title) throw new AppError(400, 'Title is required')
    await CalendarModel.create(doc)

    if (category === 'holiday') {
      await syncHolidayWithAcademicYears(tenantId, schoolId, doc, 'upsert')
    }

    await cacheDelPattern('cache:*/academics/calendar*')
    return doc
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const existing = await CalendarModel.findOne({ id, ...tenantFilter })
    if (!existing) throw new AppError(404, 'Calendar event not found')

    const isOwner = Boolean(req.user?.sub && existing.organizerId === req.user.sub)
    const isAdmin = Boolean(req.user?.role && ['admin', 'super_admin', 'principal'].includes(req.user.role))
    if (existing.organizerId && !isOwner && !isAdmin) {
      throw new AppError(403, 'Only the event organizer or administrator can edit this entry')
    }

    const category = inferCategory({
      category: (body.category as string) || existing.category,
      type: (body.type as string) || existing.type,
    })

    const nextStart = body.startDate ?? existing.startDate
    const nextEnd = body.endDate ?? existing.endDate
    const { start, end } = validateDates(nextStart, nextEnd)

    const role = String(req.user?.role || '')
    const blockCalendar =
      body.blockCalendar !== undefined ? Boolean(body.blockCalendar) : Boolean(existing.blockCalendar)
    if (body.blockCalendar === true && !BLOCK_ALLOWED_ROLES.has(role)) {
      throw new AppError(403, 'You do not have permission to block participants calendars')
    }

    const meetingMode = (body.meetingMode || existing.meetingMode || 'in_person') as
      | 'in_person'
      | 'online'
      | 'hybrid'
    const meetingLink =
      category === 'meeting'
        ? validateMeetingLink(
            meetingMode,
            body.meetingLink !== undefined ? String(body.meetingLink) : existing.meetingLink,
          )
        : undefined

    const nextParticipants =
      category === 'meeting'
        ? body.participants !== undefined
          ? await hydrateParticipants(tenantFilter, body.participants, blockCalendar, existing.participants)
          : (existing.participants || []).map((p) => ({
              ...p,
              slotBlocked: blockCalendar && p.responseStatus !== 'declined',
            }))
        : existing.participants

    const rescheduled =
      category === 'meeting' &&
      (start !== existing.startDate ||
        (body.startTime !== undefined && body.startTime !== existing.startTime) ||
        (body.endTime !== undefined && body.endTime !== existing.endTime))

    const patch: Partial<ICalendarEvent> = {
      title: body.title !== undefined ? String(body.title).trim() : existing.title,
      description: body.description !== undefined ? String(body.description).trim() : existing.description,
      type: body.type !== undefined ? String(body.type) : existing.type,
      category,
      startDate: start,
      endDate: end,
      startTime: body.startTime !== undefined ? String(body.startTime).trim() : existing.startTime,
      endTime: body.endTime !== undefined ? String(body.endTime).trim() : existing.endTime,
      allDay: body.allDay !== undefined ? Boolean(body.allDay) : existing.allDay,
      location: body.location !== undefined ? String(body.location).trim() : existing.location,
      class: body.class !== undefined ? String(body.class).trim() : existing.class,
      color: body.color !== undefined ? String(body.color).trim() : existing.color,
      audienceScopes:
        Array.isArray(body.audienceScopes) && body.audienceScopes.length > 0
          ? body.audienceScopes.map(String)
          : existing.audienceScopes,
      audienceTargets:
        body.audienceTargets !== undefined
          ? (body.audienceTargets as ICalendarEvent['audienceTargets'])
          : existing.audienceTargets,
      meetingType: body.meetingType !== undefined ? String(body.meetingType) : existing.meetingType,
      meetingMode: category === 'meeting' ? meetingMode : undefined,
      meetingLink,
      agenda: body.agenda !== undefined ? String(body.agenda).trim() : existing.agenda,
      department: body.department !== undefined ? String(body.department).trim() : existing.department,
      blockCalendar: category === 'meeting' ? blockCalendar : false,
      isMandatoryBlocking:
        body.isMandatoryBlocking !== undefined
          ? Boolean(body.isMandatoryBlocking)
          : existing.isMandatoryBlocking,
      reminderMinutes:
        body.reminderMinutes !== undefined ? Number(body.reminderMinutes) : existing.reminderMinutes,
      participants: nextParticipants,
      meetingStatus:
        body.meetingStatus !== undefined
          ? (body.meetingStatus as ICalendarEvent['meetingStatus'])
          : rescheduled
            ? 'rescheduled'
            : existing.meetingStatus,
      holidayCategory:
        body.holidayCategory !== undefined
          ? (body.holidayCategory as ICalendarEvent['holidayCategory'])
          : existing.holidayCategory,
      campus: body.campus !== undefined ? String(body.campus).trim() : existing.campus,
      excludeFromWorkingDays:
        category === 'holiday'
          ? body.excludeFromWorkingDays !== undefined
            ? Boolean(body.excludeFromWorkingDays)
            : existing.excludeFromWorkingDays !== false
          : false,
      updatedAt: new Date().toISOString(),
    }

    await CalendarModel.updateOne({ id }, { $set: patch })
    const updated = (await CalendarModel.findOne({ id }).lean()) as ICalendarEvent

    if (category === 'holiday' || existing.category === 'holiday' || existing.type === 'holiday') {
      await syncHolidayWithAcademicYears(
        existing.tenantId,
        existing.schoolId,
        updated,
        category === 'holiday' ? 'upsert' : 'remove',
      )
    }

    await cacheDelPattern('cache:*/academics/calendar*')
    return updated
  },

  async respondToMeeting(
    req: AuthRequest,
    id: string,
    body: { responseStatus: 'accepted' | 'declined' | 'tentative' },
  ) {
    const tenantFilter = buildTenantFilter(req)
    const event = await CalendarModel.findOne({ id, ...tenantFilter })
    if (!event) throw new AppError(404, 'Meeting not found')
    if (inferCategory(event) !== 'meeting') {
      throw new AppError(400, 'Responses only apply to meetings')
    }

    const status = body.responseStatus
    if (!['accepted', 'declined', 'tentative'].includes(status)) {
      throw new AppError(400, 'Invalid response status')
    }

    const ctx = await resolveCallerContext(req)
    const participants = event.participants || []
    const idx = participants.findIndex(
      (p) =>
        (p.userId && p.userId === ctx.userId) ||
        (ctx.staffId && p.staffId && p.staffId === ctx.staffId) ||
        (ctx.email && p.email && p.email.toLowerCase() === ctx.email),
    )

    if (idx === -1) {
      throw new AppError(403, 'You are not a participant on this meeting')
    }

    const now = new Date().toISOString()
    participants[idx].responseStatus = status
    participants[idx].respondedAt = now
    if (status === 'declined' && !event.isMandatoryBlocking) {
      participants[idx].slotBlocked = false
    } else if (event.blockCalendar) {
      participants[idx].slotBlocked = true
    }

    event.participants = participants
    event.markModified('participants')
    event.updatedAt = now
    await event.save()

    await cacheDelPattern('cache:*/academics/calendar*')
    return event.toObject()
  },

  async cancelMeeting(req: AuthRequest, id: string) {
    const tenantFilter = buildTenantFilter(req)
    const event = await CalendarModel.findOne({ id, ...tenantFilter })
    if (!event) throw new AppError(404, 'Meeting not found')
    const isOwner = Boolean(req.user?.sub && event.organizerId === req.user.sub)
    const isAdmin = Boolean(req.user?.role && ['admin', 'super_admin', 'principal'].includes(req.user.role))
    if (event.organizerId && !isOwner && !isAdmin) {
      throw new AppError(403, 'Only the organizer or administrator can cancel this meeting')
    }

    const now = new Date().toISOString()
    event.meetingStatus = 'cancelled'
    event.blockCalendar = false
    event.participants = (event.participants || []).map((p) => ({ ...p, slotBlocked: false }))
    event.markModified('participants')
    event.updatedAt = now
    await event.save()

    await cacheDelPattern('cache:*/academics/calendar*')
    return event.toObject()
  },

  async remove(req: AuthRequest, id: string) {
    const tenantFilter = buildTenantFilter(req)
    const existing = await CalendarModel.findOne({ id, ...tenantFilter }).lean()
    if (!existing) throw new AppError(404, 'Calendar event not found')

    const isOwner = Boolean(req.user?.sub && existing.organizerId === req.user.sub)
    const isAdmin = Boolean(req.user?.role && ['admin', 'super_admin', 'principal'].includes(req.user.role))
    if (existing.organizerId && !isOwner && !isAdmin) {
      throw new AppError(403, 'Only the organizer or administrator can delete this entry')
    }

    const res = await base.remove(req, id)
    if (existing.category === 'holiday' || existing.type === 'holiday') {
      await syncHolidayWithAcademicYears(existing.tenantId, existing.schoolId, existing, 'remove')
    }
    await cacheDelPattern('cache:*/academics/calendar*')
    return res
  },
}
