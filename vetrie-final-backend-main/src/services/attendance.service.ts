import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter, resolveSchoolScope } from '../middleware/tenantScope.js'
import { AttendanceModel, type IAttendanceHistoryEntry } from '../models/Attendance.js'
import { AcademicYearModel } from '../models/AcademicYear.js'
import { StudentModel } from '../models/Student.js'
import { withTimestamps } from '../models/base.js'
import { AppError } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { avatarService } from './avatar.service.js'
import { createEntityService } from './base/entity.service.js'
import {
  buildAttendanceHistoryReport,
  calculateAttendanceMetrics,
  computeMinutesLate,
  getOrCreateAttendanceSettings,
  normalizeAttendanceRecord,
  normalizeHHmm,
  resolveScheduledArrivalTime,
  resolveWorkingDaysContext,
  updateAttendanceSettings,
} from './attendanceReport.service.js'
import {
  removeStudentTimelineEventBySource,
  upsertStudentTimelineEvent,
} from './studentTimeline.service.js'

const ATTENDANCE_EDITOR_ROLES = new Set(['admin', 'super_admin', 'principal', 'hod', 'teacher'])

const base = createEntityService({
  model: AttendanceModel,
  resource: 'attendance',
  searchKeys: ['studentName', 'rollNumber', 'absenceReason', 'lateReason'],
})

function actorLabel(req: AuthRequest) {
  return req.user?.email || req.user?.sub || 'System'
}

function attendanceTitle(status: string, date: string, countInReport?: boolean) {
  if (status === 'absent' && countInReport === false) {
    return `Excluded Absence on ${date}`
  }
  const label = status.charAt(0).toUpperCase() + status.slice(1)
  return `${label} on ${date}`
}

async function syncAttendanceTimeline(
  req: AuthRequest,
  record: {
    id: string
    tenantId?: string
    schoolId?: string
    studentId: string
    date: string
    status: string
    countInReport?: boolean
    absenceReason?: string
    absenceReasonOther?: string
    lateReason?: string
    lateReasonOther?: string
    minutesLate?: number
    remarks?: string
    markedBy?: string
  },
) {
  const tenantId = String(record.tenantId || req.user?.tenantId || '')
  const schoolId = String(record.schoolId || req.user?.schoolId || '')
  if (!tenantId || !schoolId) return

  if (record.status === 'present') {
    await removeStudentTimelineEventBySource({
      tenantId,
      schoolId,
      studentId: record.studentId,
      type: 'attendance',
      sourceId: record.id,
    })
    return
  }

  const reasonDetail =
    record.status === 'absent'
      ? record.absenceReason === 'Other' && record.absenceReasonOther
        ? `Other: ${record.absenceReasonOther}`
        : record.absenceReason
      : record.lateReason === 'Other' && record.lateReasonOther
        ? `Other: ${record.lateReasonOther}`
        : record.lateReason

  const descriptionParts = [
    reasonDetail,
    record.minutesLate ? `${record.minutesLate} min late` : undefined,
    record.remarks,
  ].filter(Boolean)

  await upsertStudentTimelineEvent({
    tenantId,
    schoolId,
    studentId: record.studentId,
    type: 'attendance',
    sourceId: record.id,
    title: attendanceTitle(record.status, record.date, record.countInReport),
    description: descriptionParts.join(' · ') || undefined,
    occurredAt: `${record.date}T12:00:00.000Z`,
    recordedBy: record.markedBy || actorLabel(req),
    metadata: {
      date: record.date,
      status: record.status,
      countInReport: record.countInReport,
      reason: reasonDetail,
      minutesLate: record.minutesLate,
    },
  })
}

export interface MarkAttendanceEntryInput {
  studentId: string
  studentName?: string
  rollNumber?: string
  status: string
  absenceReason?: string
  absenceReasonOther?: string
  countInReport?: boolean
  lateReason?: string
  lateReasonOther?: string
  scheduledArrivalTime?: string
  actualArrivalTime?: string
  minutesLate?: number
  remarks?: string
}

export const attendanceService = {
  ...base,

  async getSettings(req: AuthRequest) {
    const scope = resolveSchoolScope(req)
    if (!scope.tenantId || !scope.schoolId) throw new AppError(400, 'School scope required')
    return getOrCreateAttendanceSettings(scope.tenantId, scope.schoolId)
  },

  async saveSettings(req: AuthRequest, body: Record<string, unknown>) {
    return updateAttendanceSettings(req, body)
  },

  async getHistoryReport(req: AuthRequest, query: Record<string, unknown>) {
    return buildAttendanceHistoryReport(req, query)
  },

  async markSession(
    req: AuthRequest,
    body: {
      tenantId?: string
      schoolId?: string
      date: string
      class: string
      section: string
      academicYear?: string
      records: MarkAttendanceEntryInput[]
      markedBy?: string
    },
  ) {
    if (!req.user || !ATTENDANCE_EDITOR_ROLES.has(req.user.role)) {
      throw new AppError(403, 'Not authorized to mark attendance')
    }
    const tenantFilter = buildTenantFilter(req)
    const scope = resolveSchoolScope(req)
    const { date, class: className, section, records = [], markedBy } = body
    if (!date || !className || !section) {
      throw new AppError(400, 'date, class, and section are required')
    }
    const normalizedDate = String(date).slice(0, 10)
    const tenantId = String(tenantFilter.tenantId || scope.tenantId || body.tenantId || '')
    const schoolId = String(tenantFilter.schoolId || scope.schoolId || body.schoolId || '')
    if (!tenantId || !schoolId) throw new AppError(400, 'School scope required')

    const settings = await getOrCreateAttendanceSettings(tenantId, schoolId)
    const reasonRuleMap = new Map(settings.absenceReasons.map((r) => [r.label.toLowerCase(), r]))

    const activeYearDoc = await AcademicYearModel.findOne({
      tenantId,
      schoolId,
      ...(body.academicYear ? { label: body.academicYear } : { isCurrent: true }),
    }).lean()
    const matchedTerm = activeYearDoc?.terms?.find(
      (t) => normalizedDate >= String(t.start).slice(0, 10) && normalizedDate <= String(t.end).slice(0, 10),
    )

    const defaultScheduledArrival = await resolveScheduledArrivalTime(
      { tenantId, schoolId },
      { className, section, date: normalizedDate, academicYearId: activeYearDoc?.id },
    )

    const studentIds = records.map((r) => r.studentId).filter(Boolean)
    const students = studentIds.length
      ? await StudentModel.find({ ...tenantFilter, id: { $in: studentIds } })
          .select('id firstName lastName rollNumber tenantId schoolId academicYear')
          .lean()
      : []
    const studentMap = new Map(students.map((s) => [s.id, s]))

    const actor = actorLabel(req)
    const now = new Date().toISOString()
    const saved = []

    for (const entry of records) {
      if (!entry.studentId) continue
      const stu = studentMap.get(entry.studentId)
      const status = String(entry.status || '').trim().toLowerCase()
      if (status === 'excused') {
        throw new AppError(
          400,
          'Excused status is retired for new attendance. Mark Absent with an authorized absence reason instead.',
        )
      }
      if (!['present', 'absent', 'late'].includes(status)) {
        throw new AppError(400, `Invalid attendance status: ${entry.status}`)
      }

      const existing = await AttendanceModel.findOne({
        ...tenantFilter,
        date: normalizedDate,
        class: className,
        section,
        studentId: entry.studentId,
      })

      let absenceReason: string | undefined
      let absenceReasonOther: string | undefined
      let countInReport = true
      let lateReason: string | undefined
      let lateReasonOther: string | undefined
      let scheduledArrivalTime: string | undefined
      let actualArrivalTime: string | undefined
      let minutesLate: number | undefined

      if (status === 'absent') {
        absenceReason = String(entry.absenceReason || '').trim()
        if (!absenceReason) {
          throw new AppError(400, `Absence reason is required for absent student`)
        }
        if (absenceReason === 'Other') {
          absenceReasonOther = String(entry.absenceReasonOther || '').trim()
          if (!absenceReasonOther) {
            throw new AppError(400, 'Custom absence reason is required when Other is selected')
          }
        }
        const matchedRule = reasonRuleMap.get(absenceReason.toLowerCase())
        countInReport =
          entry.countInReport !== undefined
            ? Boolean(entry.countInReport)
            : matchedRule
              ? matchedRule.defaultCountInReport
              : true
      } else if (status === 'late') {
        lateReason = String(entry.lateReason || '').trim()
        if (!lateReason) {
          throw new AppError(400, `Late reason is required when marking a student Late`)
        }
        if (lateReason === 'Other') {
          lateReasonOther = String(entry.lateReasonOther || '').trim()
          if (!lateReasonOther) {
            throw new AppError(400, 'Custom late reason is required when Other is selected')
          }
        }
        scheduledArrivalTime =
          normalizeHHmm(entry.scheduledArrivalTime) || defaultScheduledArrival
        actualArrivalTime = normalizeHHmm(entry.actualArrivalTime) || scheduledArrivalTime
        minutesLate =
          entry.minutesLate !== undefined && Number.isFinite(Number(entry.minutesLate))
            ? Math.max(0, Number(entry.minutesLate))
            : computeMinutesLate(scheduledArrivalTime, actualArrivalTime) ?? 0
        countInReport = true
      }

      const resolvedStudentName =
        entry.studentName?.trim() ||
        existing?.studentName ||
        (stu ? `${stu.firstName} ${stu.lastName}`.trim() : 'Student')
      const resolvedRollNumber =
        entry.rollNumber ?? existing?.rollNumber ?? stu?.rollNumber

      const historyEntry: IAttendanceHistoryEntry = {
        changedAt: now,
        changedBy: markedBy || actor,
        fromStatus: existing?.status,
        toStatus: status,
        reason:
          status === 'absent'
            ? absenceReasonOther || absenceReason
            : status === 'late'
              ? lateReasonOther || lateReason
              : undefined,
        countInReport,
        remarks: entry.remarks,
        changes: existing
          ? `Updated ${existing.status} -> ${status}`
          : `Marked ${status}`,
      }

      const nextHistory = [...(existing?.history || []), historyEntry].slice(-30)

      const record = withTimestamps(
        {
          id: existing?.id ?? `att-${uuidv4().slice(0, 8)}`,
          tenantId,
          schoolId,
          date: normalizedDate,
          academicYear: body.academicYear || activeYearDoc?.label || stu?.academicYear,
          termId: matchedTerm?.id,
          termName: matchedTerm?.name,
          class: className,
          section,
          studentId: entry.studentId,
          studentName: resolvedStudentName,
          rollNumber: resolvedRollNumber,
          status: status as 'present' | 'absent' | 'late',
          absenceReason,
          absenceReasonOther,
          countInReport,
          lateReason,
          lateReasonOther,
          scheduledArrivalTime,
          actualArrivalTime,
          minutesLate,
          remarks: entry.remarks,
          markedBy: existing?.markedBy || markedBy || actor,
          updatedBy: existing ? markedBy || actor : undefined,
          history: nextHistory,
        },
        existing?.toObject(),
      )

      if (existing) {
        await AttendanceModel.updateOne({ id: existing.id }, { $set: record })
      } else {
        await AttendanceModel.create(record)
      }

      await syncAttendanceTimeline(req, record)
      saved.push(record)
    }

    await cacheDelPattern('cache:*/attendance*')
    await cacheDelPattern('cache:*/school/students*')
    return saved
  },

  async updateRecord(req: AuthRequest, id: string, body: Record<string, unknown>) {
    if (!req.user || !ATTENDANCE_EDITOR_ROLES.has(req.user.role)) {
      throw new AppError(403, 'Not authorized to edit attendance records')
    }
    const tenantFilter = buildTenantFilter(req)
    const existing = await AttendanceModel.findOne({ id, ...tenantFilter })
    if (!existing) throw new AppError(404, 'Attendance record not found')

    const statusRaw = String(body.status ?? existing.status).trim().toLowerCase()
    if (statusRaw === 'excused') {
      throw new AppError(
        400,
        'Excused status cannot be assigned; choose Present, Late, or Absent with an authorized reason.',
      )
    }
    if (!['present', 'absent', 'late'].includes(statusRaw)) {
      throw new AppError(400, `Invalid attendance status: ${statusRaw}`)
    }

    const settings = await getOrCreateAttendanceSettings(existing.tenantId, existing.schoolId)
    const reasonRuleMap = new Map(settings.absenceReasons.map((r) => [r.label.toLowerCase(), r]))

    let absenceReason: string | undefined
    let absenceReasonOther: string | undefined
    let countInReport = true
    let lateReason: string | undefined
    let lateReasonOther: string | undefined
    let scheduledArrivalTime: string | undefined
    let actualArrivalTime: string | undefined
    let minutesLate: number | undefined

    if (statusRaw === 'absent') {
      absenceReason = String(body.absenceReason ?? existing.absenceReason ?? '').trim()
      if (!absenceReason) throw new AppError(400, 'Absence reason is required')
      if (absenceReason === 'Other') {
        absenceReasonOther = String(body.absenceReasonOther ?? existing.absenceReasonOther ?? '').trim()
        if (!absenceReasonOther) {
          throw new AppError(400, 'Custom absence reason is required when Other is selected')
        }
      }
      const matchedRule = reasonRuleMap.get(absenceReason.toLowerCase())
      countInReport =
        body.countInReport !== undefined
          ? Boolean(body.countInReport)
          : existing.countInReport !== undefined && existing.absenceReason === absenceReason
            ? Boolean(existing.countInReport)
            : matchedRule
              ? matchedRule.defaultCountInReport
              : true
    } else if (statusRaw === 'late') {
      lateReason = String(body.lateReason ?? existing.lateReason ?? '').trim()
      if (!lateReason) throw new AppError(400, 'Late reason is required')
      if (lateReason === 'Other') {
        lateReasonOther = String(body.lateReasonOther ?? existing.lateReasonOther ?? '').trim()
        if (!lateReasonOther) {
          throw new AppError(400, 'Custom late reason is required when Other is selected')
        }
      }
      const defaultScheduled = await resolveScheduledArrivalTime(
        { tenantId: existing.tenantId, schoolId: existing.schoolId },
        { className: existing.class, section: existing.section, date: existing.date },
      )
      scheduledArrivalTime =
        normalizeHHmm(body.scheduledArrivalTime ?? existing.scheduledArrivalTime) || defaultScheduled
      actualArrivalTime =
        normalizeHHmm(body.actualArrivalTime ?? existing.actualArrivalTime) || scheduledArrivalTime
      minutesLate =
        body.minutesLate !== undefined && Number.isFinite(Number(body.minutesLate))
          ? Math.max(0, Number(body.minutesLate))
          : computeMinutesLate(scheduledArrivalTime, actualArrivalTime) ?? 0
    }

    const remarks = body.remarks !== undefined ? String(body.remarks) : existing.remarks
    const now = new Date().toISOString()
    const actor = actorLabel(req)

    const historyEntry: IAttendanceHistoryEntry = {
      changedAt: now,
      changedBy: actor,
      fromStatus: existing.status,
      toStatus: statusRaw,
      reason:
        statusRaw === 'absent'
          ? absenceReasonOther || absenceReason
          : statusRaw === 'late'
            ? lateReasonOther || lateReason
            : undefined,
      countInReport,
      remarks,
      changes: `${existing.status} -> ${statusRaw}`,
    }

    const updateDoc = {
      status: statusRaw as 'present' | 'absent' | 'late',
      absenceReason,
      absenceReasonOther,
      countInReport,
      lateReason,
      lateReasonOther,
      scheduledArrivalTime,
      actualArrivalTime,
      minutesLate,
      remarks,
      updatedBy: actor,
      updatedAt: now,
      history: [...(existing.history || []), historyEntry].slice(-30),
    }

    await AttendanceModel.updateOne(
      { id },
      {
        $set: updateDoc,
        ...(statusRaw === 'present'
          ? { $unset: { absenceReason: '', absenceReasonOther: '', lateReason: '', lateReasonOther: '', scheduledArrivalTime: '', actualArrivalTime: '', minutesLate: '' } }
          : {}),
      },
    )

    const updated = await AttendanceModel.findOne({ id }).lean()
    if (updated) {
      await syncAttendanceTimeline(req, updated)
    }

    await cacheDelPattern('cache:*/attendance*')
    await cacheDelPattern('cache:*/school/students*')
    return updated ? normalizeAttendanceRecord(updated) : null
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    return this.updateRecord(req, id, body)
  },

  async getSession(req: AuthRequest, query: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const scope = resolveSchoolScope(req)
    const date = String(query.date || '').slice(0, 10)
    const className = String(query.class || '')
    const section = String(query.section || '')

    const rawStudents = await StudentModel.find({
      ...tenantFilter,
      class: className,
      section,
      status: 'active',
    }).lean()
    const students = await avatarService.enrichStudentsWithAvatarUrl(
      rawStudents as unknown as Record<string, unknown>[],
    )
    const records = await AttendanceModel.find({
      ...tenantFilter,
      date,
      class: className,
      section,
    }).lean()

    const tenantId = String(scope.tenantId || tenantFilter.tenantId || '')
    const schoolId = String(scope.schoolId || tenantFilter.schoolId || '')
    const settings =
      tenantId && schoolId ? await getOrCreateAttendanceSettings(tenantId, schoolId) : undefined

    const activeYearDoc = tenantId && schoolId
      ? await AcademicYearModel.findOne({ tenantId, schoolId, isCurrent: true }).lean()
      : null

    const scheduledArrivalTime =
      tenantId && schoolId
        ? await resolveScheduledArrivalTime(
            { tenantId, schoolId },
            { className, section, date, academicYearId: activeYearDoc?.id },
          )
        : '08:00'

    const workingCtx =
      date && tenantId && schoolId
        ? await resolveWorkingDaysContext(tenantFilter, date, date)
        : undefined
    const holidayName = date ? workingCtx?.holidayMap.get(date) : undefined
    const isOff = date ? workingCtx?.isHolidayOrOff(date) : false

    // Also include per-student late counts for quick threshold warnings while marking
    const report =
      tenantId && schoolId && date && className
        ? await buildAttendanceHistoryReport(req, {
            view: 'day',
            date,
            class: className,
            section,
          })
        : null

    return {
      students,
      records,
      scheduledArrivalTime,
      settings,
      isHolidayOrWeeklyOff: Boolean(isOff),
      holidayName,
      lateMonitoring: report?.lateMonitoring ?? {},
    }
  },

  async getSummary(req: AuthRequest, query: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const scope = resolveSchoolScope(req)
    const date = String(query.date || '').slice(0, 10)
    const className = String(query.class || '')
    const section = String(query.section || '')

    const tenantId = String(scope.tenantId || tenantFilter.tenantId || '')
    const schoolId = String(scope.schoolId || tenantFilter.schoolId || '')
    const settings =
      tenantId && schoolId ? await getOrCreateAttendanceSettings(tenantId, schoolId) : undefined

    const rawRecords = await AttendanceModel.find({
      ...tenantFilter,
      date,
      class: className,
      section,
    }).lean()

    const normalized = rawRecords.map(normalizeAttendanceRecord)
    const metrics = calculateAttendanceMetrics(normalized, {
      countLateAsAttended: settings?.countLateAsAttended ?? true,
    })

    return {
      date,
      class: className,
      section,
      total: normalized.length,
      present: metrics.present,
      absent: metrics.absent,
      excludedAbsences: metrics.excludedAbsences,
      late: metrics.late,
      excused: metrics.excludedAbsences, // legacy alias kept for older callers
      reportableDays: metrics.reportableDays,
      attendedDays: metrics.attendedDays,
      percentage: metrics.percentage,
    }
  },
}
