import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import {
  StudentModel,
  type IStudent,
  type IStudentStatusHistoryEntry,
  type StudentStatus,
  type StudentStatusAction,
} from '../models/Student.js'
import type { StudentTimelineEventType } from '../models/StudentTimelineEvent.js'
import { AppError } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { studentAuthService } from './studentAuth.service.js'
import { createStudentTimelineEvent } from './studentTimeline.service.js'

const STATUS_ACTIONS = new Set<StudentStatusAction>([
  'transfer',
  'campus_transfer',
  'withdrawal',
  'dropout',
  'graduation',
  'reactivate',
])

const ACTION_TARGET_STATUS: Record<StudentStatusAction, StudentStatus> = {
  transfer: 'transferred',
  campus_transfer: 'active',
  withdrawal: 'withdrawn',
  dropout: 'dropped_out',
  graduation: 'graduated',
  reactivate: 'active',
}

const ACTION_TIMELINE_TYPE: Record<StudentStatusAction, StudentTimelineEventType> = {
  transfer: 'transfer',
  campus_transfer: 'campus_transfer',
  withdrawal: 'withdrawal',
  dropout: 'dropout',
  graduation: 'graduation',
  reactivate: 'enrollment',
}

const ACTION_TITLES: Record<StudentStatusAction, string> = {
  transfer: 'Student transferred out',
  campus_transfer: 'Campus transfer',
  withdrawal: 'Student withdrawn',
  dropout: 'Student marked as dropout',
  graduation: 'Student graduated',
  reactivate: 'Student reactivated',
}

function actorLabel(req: AuthRequest) {
  return req.user?.email || req.user?.sub || 'System'
}

function canManageStatus(req: AuthRequest): boolean {
  if (req.user?.role === 'student') return false
  const role = req.user?.role
  return Boolean(role && ['admin', 'principal', 'hr', 'hod', 'super_admin'].includes(role))
}

async function invalidateCaches() {
  await Promise.all([
    cacheDelPattern('cache:*/school/students*'),
    cacheDelPattern('cache:*/school/stats*'),
  ])
}

function buildStatusPayload(student: IStudent, req: AuthRequest) {
  const history = [...(student.statusHistory || [])].sort(
    (a, b) => new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime(),
  )
  return {
    currentStatus: student.status,
    campus: student.campus,
    class: student.class,
    section: student.section,
    withdrawalDate: student.withdrawalDate,
    transferDate: student.transferDate,
    dropoutDate: student.dropoutDate,
    graduationDate: student.graduationDate,
    history,
    canManageStatus: canManageStatus(req),
  }
}

export const studentStatusService = {
  canManageStatus,

  async getStatus(req: AuthRequest, studentId: string) {
    await studentAuthService.assertStudentProfileAccess(req, studentId)
    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({ id: studentId, ...tenantFilter }).lean()
    if (!student) throw new AppError(404, 'Student not found')
    return buildStatusPayload(student as IStudent, req)
  },

  async applyAction(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    if (!canManageStatus(req)) {
      throw new AppError(403, 'You do not have permission to change student status')
    }

    const action = String(body.action || '') as StudentStatusAction
    if (!STATUS_ACTIONS.has(action)) {
      throw new AppError(400, 'Invalid status action')
    }

    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({ id: studentId, ...tenantFilter })
    if (!student) throw new AppError(404, 'Student not found')

    const fromStatus = String(student.status)
    const toStatus = ACTION_TARGET_STATUS[action]
    const effectiveDate = String(body.effectiveDate || new Date().toISOString().slice(0, 10))
    const reason = body.reason ? String(body.reason).trim() : undefined
    const notes = body.notes ? String(body.notes).trim() : undefined
    const recordedBy = actorLabel(req)

    if (action === 'reactivate' && fromStatus === 'active') {
      throw new AppError(400, 'Student is already active')
    }

    if (['withdrawal', 'dropout', 'graduation', 'transfer'].includes(action) && fromStatus !== 'active') {
      throw new AppError(400, `Cannot apply ${action} while student status is ${fromStatus}`)
    }

    const metadata: Record<string, unknown> = {
      action,
      fromStatus,
      toStatus,
      reason,
      fromClass: student.class,
      fromSection: student.section,
      fromCampus: student.campus,
    }

    const $set: Record<string, unknown> = {
      status: toStatus,
      updatedAt: new Date().toISOString(),
    }

    if (action === 'transfer') {
      const destinationSchool = String(body.destinationSchool || '').trim()
      if (!destinationSchool) throw new AppError(400, 'Destination school is required for transfer')
      metadata.destinationSchool = destinationSchool
      metadata.destinationClass = body.destinationClass ? String(body.destinationClass) : undefined
      $set.transferDate = effectiveDate
    }

    if (action === 'campus_transfer') {
      const toCampus = String(body.toCampus || '').trim()
      const toClass = String(body.toClass || student.class || '').trim()
      const toSection = String(body.toSection || student.section || '').trim()
      if (!toCampus) throw new AppError(400, 'Destination campus is required')
      if (!toClass || !toSection) throw new AppError(400, 'Class and section are required for campus transfer')
      metadata.toCampus = toCampus
      metadata.toClass = toClass
      metadata.toSection = toSection
      metadata.toBatch = body.toBatch ? String(body.toBatch) : undefined
      $set.campus = toCampus
      $set.class = toClass
      $set.section = toSection
      if (body.toBatch !== undefined) $set.batch = String(body.toBatch || '').trim() || undefined
    }

    if (action === 'withdrawal') {
      $set.withdrawalDate = effectiveDate
    }

    if (action === 'dropout') {
      $set.dropoutDate = effectiveDate
    }

    if (action === 'graduation') {
      $set.graduationDate = effectiveDate
    }

    if (action === 'reactivate') {
      delete $set.withdrawalDate
      delete $set.dropoutDate
      delete $set.transferDate
      delete $set.graduationDate
    }

    const historyEntry: IStudentStatusHistoryEntry = {
      id: `ssh-${uuidv4().slice(0, 8)}`,
      action,
      fromStatus,
      toStatus,
      effectiveDate,
      reason,
      notes,
      recordedBy,
      metadata,
    }

    const history = [historyEntry, ...(student.statusHistory || [])].slice(0, 100)
    $set.statusHistory = history

    const updateOp: { $set: Record<string, unknown>; $unset?: Record<string, string> } = { $set }
    if (action === 'reactivate') {
      updateOp.$unset = {
        withdrawalDate: '',
        dropoutDate: '',
        transferDate: '',
        graduationDate: '',
      }
    }

    await StudentModel.updateOne({ id: studentId, ...tenantFilter }, updateOp)

    const descriptionParts = [
      reason,
      notes,
      action === 'transfer' && metadata.destinationSchool
        ? `To ${metadata.destinationSchool}`
        : null,
      action === 'campus_transfer' && metadata.toCampus
        ? `Campus ${metadata.fromCampus || '—'} → ${metadata.toCampus}, Class ${metadata.toClass}-${metadata.toSection}`
        : null,
    ].filter(Boolean)

    await createStudentTimelineEvent({
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId,
      type: ACTION_TIMELINE_TYPE[action],
      title: ACTION_TITLES[action],
      description: descriptionParts.join(' · ') || undefined,
      occurredAt: new Date(effectiveDate).toISOString(),
      recordedBy,
      metadata,
    })

    await invalidateCaches()
    const updated = await StudentModel.findOne({ id: studentId, ...tenantFilter }).lean()
    return buildStatusPayload(updated as IStudent, req)
  },
}
