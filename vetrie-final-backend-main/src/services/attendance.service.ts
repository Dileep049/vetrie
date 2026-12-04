import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter, resolveSchoolScope } from '../middleware/tenantScope.js'
import { AttendanceModel } from '../models/Attendance.js'
import { StudentModel } from '../models/Student.js'
import { withTimestamps } from '../models/base.js'
import { AppError } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { avatarService } from './avatar.service.js'
import { createEntityService } from './base/entity.service.js'
import {
  removeStudentTimelineEventBySource,
  upsertStudentTimelineEvent,
} from './studentTimeline.service.js'

const base = createEntityService({
  model: AttendanceModel,
  resource: 'attendance',
  searchKeys: ['studentName', 'rollNumber'],
})

function actorLabel(req: AuthRequest) {
  return req.user?.email || req.user?.sub || 'System'
}

function attendanceTitle(status: string, date: string) {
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

  await upsertStudentTimelineEvent({
    tenantId,
    schoolId,
    studentId: record.studentId,
    type: 'attendance',
    sourceId: record.id,
    title: attendanceTitle(record.status, record.date),
    description: record.remarks || undefined,
    occurredAt: `${record.date}T12:00:00.000Z`,
    recordedBy: record.markedBy || actorLabel(req),
    metadata: {
      date: record.date,
      status: record.status,
    },
  })
}

export const attendanceService = {
  ...base,

  async markSession(
    req: AuthRequest,
    body: {
      tenantId?: string
      schoolId?: string
      date: string
      class: string
      section: string
      records: Array<{
        studentId: string
        studentName?: string
        rollNumber?: string
        status: string
        remarks?: string
      }>
      markedBy?: string
    },
  ) {
    const tenantFilter = buildTenantFilter(req)
    const scope = resolveSchoolScope(req)
    const { date, class: className, section, records = [], markedBy } = body
    if (!date || !className || !section) {
      throw new AppError(400, 'date, class, and section are required')
    }

    const studentIds = records.map((r) => r.studentId).filter(Boolean)
    const students = studentIds.length
      ? await StudentModel.find({ ...tenantFilter, id: { $in: studentIds } })
          .select('id firstName lastName rollNumber tenantId schoolId')
          .lean()
      : []
    const studentMap = new Map(students.map((s) => [s.id, s]))

    const saved = []

    for (const entry of records) {
      if (!entry.studentId) continue
      const stu = studentMap.get(entry.studentId)
      const existing = await AttendanceModel.findOne({
        ...tenantFilter,
        date,
        class: className,
        section,
        studentId: entry.studentId,
      })

      const resolvedStudentName =
        entry.studentName?.trim() ||
        existing?.studentName ||
        (stu ? `${stu.firstName} ${stu.lastName}`.trim() : 'Student')
      const resolvedRollNumber =
        entry.rollNumber ?? existing?.rollNumber ?? stu?.rollNumber

      const record = withTimestamps(
        {
          id: existing?.id ?? `att-${uuidv4().slice(0, 8)}`,
          tenantId:
            tenantFilter.tenantId ||
            scope.tenantId ||
            body.tenantId ||
            stu?.tenantId ||
            existing?.tenantId ||
            '',
          schoolId:
            tenantFilter.schoolId ||
            scope.schoolId ||
            body.schoolId ||
            stu?.schoolId ||
            existing?.schoolId ||
            '',
          date,
          class: className,
          section,
          studentId: entry.studentId,
          studentName: resolvedStudentName,
          rollNumber: resolvedRollNumber,
          status: entry.status,
          remarks: entry.remarks,
          markedBy: markedBy || actorLabel(req),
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

  async getSession(req: AuthRequest, query: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const { date, class: className, section } = query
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
    return { students, records }
  },

  async getSummary(req: AuthRequest, query: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const { date, class: className, section } = query
    const records = await AttendanceModel.find({
      ...tenantFilter,
      date,
      class: className,
      section,
    }).lean()
    const total = records.length
    const present = records.filter((r) => r.status === 'present').length
    const absent = records.filter((r) => r.status === 'absent').length
    const late = records.filter((r) => r.status === 'late').length
    const excused = records.filter((r) => r.status === 'excused').length
    return {
      date,
      class: className,
      section,
      total,
      present,
      absent,
      late,
      excused,
      percentage: total > 0 ? Math.round(((present + late) / total) * 100) : 0,
    }
  },
}
