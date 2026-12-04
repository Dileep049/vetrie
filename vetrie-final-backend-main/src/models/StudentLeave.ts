import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type StudentLeaveType = 'medical' | 'normal' | 'half_day'
export type StudentLeaveSession = 'morning' | 'afternoon' | 'full'
export type StudentLeaveStatus =
  | 'pending_class_teacher'
  | 'pending_section_coordinator'
  | 'approved'
  | 'rejected'
  | 'cancelled'

export type StudentLeaveApprovalStep = 'class_teacher' | 'section_coordinator' | 'parent'
export type StudentLeaveApprovalAction = 'submit' | 'approve' | 'reject' | 'cancel'

export interface IStudentLeaveApprovalEntry {
  id: string
  step: StudentLeaveApprovalStep
  action: StudentLeaveApprovalAction
  actorId?: string
  actorName?: string
  comment?: string
  at: string
}

export interface IStudentLeave {
  id: string
  tenantId: string
  schoolId: string
  studentId: string
  studentName: string
  class: string
  section: string
  parentId?: string
  leaveType: StudentLeaveType
  session?: StudentLeaveSession
  startDate: string
  endDate: string
  reason: string
  attachmentUrl?: string
  status: StudentLeaveStatus
  exitSlipRequired: boolean
  exitSlipNumber?: string
  approvalHistory: IStudentLeaveApprovalEntry[]
  createdAt: string
  updatedAt: string
}

const studentLeaveSchema = defineSchoolScopedSchema(
  {
    studentId: { type: String, required: true, index: true },
    studentName: { type: String, required: true },
    class: { type: String, required: true },
    section: { type: String, required: true },
    parentId: String,
    leaveType: { type: String, required: true },
    session: String,
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    reason: { type: String, required: true },
    attachmentUrl: String,
    status: { type: String, default: 'pending_class_teacher', index: true },
    exitSlipRequired: { type: Boolean, default: false },
    exitSlipNumber: String,
    approvalHistory: { type: [Object], default: [] },
  },
  'student_leave_requests',
  [{ studentId: 1, startDate: -1 }, { status: 1 }],
)

export const StudentLeaveModel = model<IStudentLeave>('StudentLeave', studentLeaveSchema)
