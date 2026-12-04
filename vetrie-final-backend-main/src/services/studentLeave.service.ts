import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { AttendanceModel } from '../models/Attendance.js'
import { ParentModel } from '../models/Parent.js'
import { SchoolModel } from '../models/School.js'
import { StaffModel } from '../models/Staff.js'
import { StudentModel, type IStudent } from '../models/Student.js'
import {
  StudentLeaveModel,
  type IStudentLeave,
  type StudentLeaveSession,
  type StudentLeaveStatus,
  type StudentLeaveType,
} from '../models/StudentLeave.js'
import { User } from '../models/User.js'
import { withTimestamps } from '../models/base.js'
import { AppError } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { assertParentChildAccess, resolveParentIdForUser } from './parentPortal.service.js'
import { notificationService } from './notification.service.js'

const LEAVE_TYPES = new Set<StudentLeaveType>(['medical', 'normal', 'half_day'])
const OVERRIDE_ROLES = new Set(['admin', 'principal', 'super_admin'])

function actorLabel(req: AuthRequest) {
  return req.user?.email || req.user?.sub || 'System'
}

function eachDateInclusive(start: string, end: string): string[] {
  const dates: string[] = []
  const cursor = new Date(`${start}T00:00:00.000Z`)
  const last = new Date(`${end}T00:00:00.000Z`)
  if (Number.isNaN(cursor.getTime()) || Number.isNaN(last.getTime())) return dates
  while (cursor <= last) {
    dates.push(cursor.toISOString().slice(0, 10))
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return dates
}

async function resolveStaffId(req: AuthRequest): Promise<string | null> {
  const tenantFilter = buildTenantFilter(req)
  const byId = await StaffModel.findOne({ id: req.user?.sub, ...tenantFilter }).select('id').lean()
  if (byId) return byId.id
  const email = req.user?.email
  if (!email) return null
  const byEmail = await StaffModel.findOne({ email, ...tenantFilter }).select('id').lean()
  return byEmail?.id ?? null
}

function canOverride(req: AuthRequest) {
  return Boolean(req.user?.role && OVERRIDE_ROLES.has(req.user.role))
}

async function findUsersForStaffIds(staffIds: string[], tenantFilter: Record<string, unknown>) {
  const ids = [...new Set(staffIds.filter(Boolean))]
  if (!ids.length) return []
  const staff = await StaffModel.find({ id: { $in: ids }, ...tenantFilter }).lean()
  const emails = staff.map((s) => s.email.toLowerCase())
  const users = await User.find({
    $or: [{ id: { $in: ids } }, { email: { $in: emails } }],
  }).select('id email role').lean()
  return users
}

async function findParentUsers(student: IStudent, tenantFilter: Record<string, unknown>) {
  const parentId = student.parentId
  const parent = parentId
    ? await ParentModel.findOne({ id: parentId, ...tenantFilter }).lean()
    : null
  const query: Record<string, unknown>[] = []
  if (parentId) query.push({ parentId })
  if (parent?.email) query.push({ email: parent.email.toLowerCase() })
  if (!query.length) return []
  return User.find({ $or: query, role: 'parent' }).select('id email role').lean()
}

async function notifyLeaveStaff(
  req: AuthRequest,
  leave: IStudentLeave,
  student: IStudent,
  title: string,
  message: string,
  type: 'leave_submitted' | 'leave_approved' | 'leave_rejected',
) {
  const tenantFilter = buildTenantFilter(req)
  const staffIds = [student.classTeacherId, student.sectionCoordinatorId].filter(Boolean) as string[]
  const users = await findUsersForStaffIds(staffIds, tenantFilter)
  await notificationService.notifyUsers({
    tenantId: leave.tenantId,
    schoolId: leave.schoolId,
    settingKey: 'facultyReminders',
    users,
    type,
    title,
    message,
    studentId: leave.studentId,
    sourceType: 'student_leave',
    sourceId: `${type}:${leave.id}:${leave.status}`,
  })
}

async function notifyLeaveParents(
  req: AuthRequest,
  leave: IStudentLeave,
  student: IStudent,
  title: string,
  message: string,
  type: 'leave_submitted' | 'leave_approved' | 'leave_rejected',
) {
  const tenantFilter = buildTenantFilter(req)
  const users = await findParentUsers(student, tenantFilter)
  await notificationService.notifyUsers({
    tenantId: leave.tenantId,
    schoolId: leave.schoolId,
    settingKey: 'parentLeaveUpdates',
    users,
    type,
    title,
    message,
    studentId: leave.studentId,
    sourceType: 'student_leave',
    sourceId: `${type}:${leave.id}:parent`,
  })
}

async function markDatesExcused(req: AuthRequest, leave: IStudentLeave, student: IStudent) {
  const tenantFilter = buildTenantFilter(req)
  const dates = eachDateInclusive(leave.startDate, leave.endDate)
  for (const date of dates) {
    const existing = await AttendanceModel.findOne({
      ...tenantFilter,
      date,
      studentId: student.id,
    })
    const record = withTimestamps(
      {
        id: existing?.id ?? `att-${uuidv4().slice(0, 8)}`,
        tenantId: student.tenantId,
        schoolId: student.schoolId,
        date,
        class: student.class,
        section: student.section,
        studentId: student.id,
        studentName: `${student.firstName} ${student.lastName}`,
        rollNumber: student.rollNumber,
        status: 'excused',
        remarks: `Approved ${leave.leaveType} leave`,
        markedBy: actorLabel(req),
      },
      existing?.toObject(),
    )
    if (existing) {
      await AttendanceModel.updateOne({ id: existing.id }, { $set: record })
    } else {
      await AttendanceModel.create(record)
    }
  }
  await cacheDelPattern('cache:*/attendance*')
}

function mapLeave(leave: IStudentLeave) {
  return {
    id: leave.id,
    tenantId: leave.tenantId,
    schoolId: leave.schoolId,
    studentId: leave.studentId,
    studentName: leave.studentName,
    class: leave.class,
    section: leave.section,
    parentId: leave.parentId,
    leaveType: leave.leaveType,
    session: leave.session,
    startDate: leave.startDate,
    endDate: leave.endDate,
    reason: leave.reason,
    attachmentUrl: leave.attachmentUrl,
    status: leave.status,
    exitSlipRequired: leave.exitSlipRequired,
    exitSlipNumber: leave.exitSlipNumber,
    approvalHistory: leave.approvalHistory || [],
    createdAt: leave.createdAt,
    updatedAt: leave.updatedAt,
  }
}

export const studentLeaveService = {
  async list(req: AuthRequest, query: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const filter: Record<string, unknown> = { ...tenantFilter }
    if (query.studentId) filter.studentId = String(query.studentId)
    if (query.status) filter.status = String(query.status)

    if (req.user?.role === 'parent') {
      const parentId = await resolveParentIdForUser(req)
      filter.parentId = parentId
      if (query.studentId) {
        await assertParentChildAccess(req, String(query.studentId))
      }
    }

    if (query.inbox === 'mine' && req.user?.role !== 'parent') {
      const staffId = await resolveStaffId(req)
      if (staffId && !canOverride(req)) {
        const students = await StudentModel.find({
          ...tenantFilter,
          $or: [{ classTeacherId: staffId }, { sectionCoordinatorId: staffId }],
        }).select('id').lean()
        filter.studentId = { $in: students.map((s) => s.id) }
      }
    }

    const items = await StudentLeaveModel.find(filter).sort({ createdAt: -1 }).limit(200).lean()
    return items.map((item) => mapLeave(item as IStudentLeave))
  },

  async getById(req: AuthRequest, id: string) {
    const tenantFilter = buildTenantFilter(req)
    const leave = await StudentLeaveModel.findOne({ id, ...tenantFilter }).lean()
    if (!leave) throw new AppError(404, 'Leave application not found')
    if (req.user?.role === 'parent') {
      await assertParentChildAccess(req, leave.studentId)
    }
    return mapLeave(leave as IStudentLeave)
  },

  async apply(req: AuthRequest, body: Record<string, unknown>) {
    if (req.user?.role !== 'parent') {
      throw new AppError(403, 'Only parents can apply for student leave')
    }
    const studentId = String(body.studentId || '').trim()
    if (!studentId) throw new AppError(400, 'Student is required')
    await assertParentChildAccess(req, studentId)

    const leaveType = String(body.leaveType || '') as StudentLeaveType
    if (!LEAVE_TYPES.has(leaveType)) throw new AppError(400, 'Invalid leave type')

    const startDate = String(body.startDate || '').trim()
    const endDate = String(body.endDate || body.startDate || '').trim()
    const reason = String(body.reason || '').trim()
    if (!startDate || !endDate) throw new AppError(400, 'Leave date is required')
    if (!reason) throw new AppError(400, 'Reason is required')
    if (endDate < startDate) throw new AppError(400, 'End date cannot be before start date')

    let session: StudentLeaveSession = 'full'
    if (leaveType === 'half_day') {
      session = String(body.session || 'morning') === 'afternoon' ? 'afternoon' : 'morning'
    }

    const attachmentUrl = body.attachmentUrl ? String(body.attachmentUrl) : undefined
    if (leaveType === 'medical' && !attachmentUrl) {
      throw new AppError(400, 'Supporting document is required for medical leave')
    }

    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({ id: studentId, ...tenantFilter }).lean()
    if (!student) throw new AppError(404, 'Student not found')
    const parentId = await resolveParentIdForUser(req)

    const exitSlipRequired = leaveType === 'half_day' || (leaveType === 'medical' && startDate === endDate)
    const now = new Date().toISOString()
    const leave = await StudentLeaveModel.create({
      id: `slv-${uuidv4().slice(0, 8)}`,
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      studentName: `${student.firstName} ${student.lastName}`,
      class: student.class,
      section: student.section,
      parentId: parentId || student.parentId,
      leaveType,
      session,
      startDate,
      endDate: leaveType === 'half_day' ? startDate : endDate,
      reason,
      attachmentUrl,
      status: 'pending_class_teacher',
      exitSlipRequired,
      approvalHistory: [{
        id: uuidv4(),
        step: 'parent',
        action: 'submit',
        actorId: req.user?.sub,
        actorName: actorLabel(req),
        comment: reason,
        at: now,
      }],
      createdAt: now,
      updatedAt: now,
    })

    const mapped = mapLeave(leave.toObject() as IStudentLeave)
    await notifyLeaveStaff(
      req,
      mapped as IStudentLeave,
      student as IStudent,
      'Student leave pending',
      `${mapped.studentName} applied for ${leaveType.replace('_', ' ')} leave (${mapped.startDate} – ${mapped.endDate}).`,
      'leave_submitted',
    )
    return mapped
  },

  async cancel(req: AuthRequest, id: string) {
    if (req.user?.role !== 'parent') {
      throw new AppError(403, 'Only the parent can cancel a pending application')
    }
    const tenantFilter = buildTenantFilter(req)
    const leave = await StudentLeaveModel.findOne({ id, ...tenantFilter })
    if (!leave) throw new AppError(404, 'Leave application not found')
    await assertParentChildAccess(req, leave.studentId)
    if (leave.status !== 'pending_class_teacher') {
      throw new AppError(400, 'Only applications awaiting class teacher review can be cancelled')
    }
    leave.status = 'cancelled'
    leave.approvalHistory = [
      ...(leave.approvalHistory || []),
      {
        id: uuidv4(),
        step: 'parent',
        action: 'cancel',
        actorId: req.user?.sub,
        actorName: actorLabel(req),
        at: new Date().toISOString(),
      },
    ]
    leave.updatedAt = new Date().toISOString()
    await leave.save()
    return mapLeave(leave.toObject() as IStudentLeave)
  },

  async applyAction(req: AuthRequest, id: string, body: Record<string, unknown>) {
    if (req.user?.role === 'parent' || req.user?.role === 'student') {
      throw new AppError(403, 'You cannot approve or reject leave applications')
    }
    const action = String(body.action || '')
    if (action !== 'approve' && action !== 'reject') {
      throw new AppError(400, 'Action must be approve or reject')
    }
    const comment = body.comment ? String(body.comment) : undefined
    const tenantFilter = buildTenantFilter(req)
    const leave = await StudentLeaveModel.findOne({ id, ...tenantFilter })
    if (!leave) throw new AppError(404, 'Leave application not found')

    const student = await StudentModel.findOne({ id: leave.studentId, ...tenantFilter }).lean()
    if (!student) throw new AppError(404, 'Student not found')

    const staffId = await resolveStaffId(req)
    const override = canOverride(req)
    const now = new Date().toISOString()

    if (leave.status === 'pending_class_teacher') {
      const isTeacher = Boolean(staffId && student.classTeacherId && staffId === student.classTeacherId)
      if (!isTeacher && !override) {
        throw new AppError(403, 'Only the class teacher can review this application')
      }
      leave.status = action === 'approve' ? 'pending_section_coordinator' : 'rejected'
      leave.approvalHistory = [
        ...(leave.approvalHistory || []),
        {
          id: uuidv4(),
          step: 'class_teacher',
          action,
          actorId: req.user?.sub,
          actorName: actorLabel(req),
          comment,
          at: now,
        },
      ]
    } else if (leave.status === 'pending_section_coordinator') {
      const isCoordinator = Boolean(
        staffId && student.sectionCoordinatorId && staffId === student.sectionCoordinatorId,
      )
      const coordinatorMissing = !student.sectionCoordinatorId
      if (!isCoordinator && !override && !(coordinatorMissing && override)) {
        if (coordinatorMissing && !override) {
          throw new AppError(403, 'Section coordinator is not assigned. An admin or principal must complete this step.')
        }
        if (!isCoordinator && !override) {
          throw new AppError(403, 'Only the section coordinator can complete this application')
        }
      }
      leave.status = action === 'approve' ? 'approved' : 'rejected'
      leave.approvalHistory = [
        ...(leave.approvalHistory || []),
        {
          id: uuidv4(),
          step: 'section_coordinator',
          action,
          actorId: req.user?.sub,
          actorName: actorLabel(req),
          comment,
          at: now,
        },
      ]
      if (leave.status === 'approved' && leave.exitSlipRequired && !leave.exitSlipNumber) {
        leave.exitSlipNumber = `ES-${new Date().getFullYear()}-${uuidv4().slice(0, 6).toUpperCase()}`
      }
    } else {
      throw new AppError(400, 'This application is no longer awaiting approval')
    }

    leave.updatedAt = now
    await leave.save()
    const mapped = mapLeave(leave.toObject() as IStudentLeave)

    if (mapped.status === 'approved') {
      await markDatesExcused(req, mapped as IStudentLeave, student as IStudent)
      await notifyLeaveParents(
        req,
        mapped as IStudentLeave,
        student as IStudent,
        'Leave approved',
        `${mapped.studentName}'s leave from ${mapped.startDate} to ${mapped.endDate} was approved.`,
        'leave_approved',
      )
    } else if (mapped.status === 'rejected') {
      await notifyLeaveParents(
        req,
        mapped as IStudentLeave,
        student as IStudent,
        'Leave rejected',
        `${mapped.studentName}'s leave application was rejected.`,
        'leave_rejected',
      )
    } else if (mapped.status === 'pending_section_coordinator') {
      await notifyLeaveStaff(
        req,
        mapped as IStudentLeave,
        student as IStudent,
        'Leave awaiting section coordinator',
        `${mapped.studentName}'s leave was approved by the class teacher and needs section coordinator review.`,
        'leave_submitted',
      )
    }

    return mapped
  },

  async getExitSlip(req: AuthRequest, id: string) {
    const leave = await this.getById(req, id)
    if (leave.status !== 'approved' || !leave.exitSlipRequired) {
      throw new AppError(400, 'Exit slip is not available for this application')
    }
    const tenantFilter = buildTenantFilter(req)
    const [student, school] = await Promise.all([
      StudentModel.findOne({ id: leave.studentId, ...tenantFilter }).lean(),
      SchoolModel.findOne({ id: leave.schoolId }).lean(),
    ])
    return {
      schoolName: school?.name,
      schoolAddress: school ? `${school.address}, ${school.city}` : undefined,
      leave,
      student: student
        ? {
            id: student.id,
            firstName: student.firstName,
            lastName: student.lastName,
            class: student.class,
            section: student.section,
            admissionNumber: student.admissionNumber,
            rollNumber: student.rollNumber,
          }
        : null,
    }
  },

  async hasApprovedLeaveOnDate(params: {
    tenantId: string
    schoolId: string
    studentId: string
    date: string
  }) {
    const leave = await StudentLeaveModel.findOne({
      tenantId: params.tenantId,
      schoolId: params.schoolId,
      studentId: params.studentId,
      status: 'approved',
      startDate: { $lte: params.date },
      endDate: { $gte: params.date },
    }).select('id').lean()
    return Boolean(leave)
  },
}
