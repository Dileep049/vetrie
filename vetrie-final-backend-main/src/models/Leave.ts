import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type StaffLeaveType = 'casual' | 'sick' | 'earned' | 'unpaid' | 'medical'
export type StaffLeaveStatus =
  | 'pending_manager'
  | 'pending_hr'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'pending'

export interface ILeaveApprovalEntry {
  id: string
  step: 'manager' | 'hr' | 'staff'
  action: 'submit' | 'approve' | 'reject' | 'cancel'
  actorId?: string
  actorName?: string
  comment?: string
  at: string
}

export interface ILeaveRequest {
  id: string
  tenantId: string
  schoolId: string
  staffId: string
  staffName: string
  leaveType: string
  startDate: string
  endDate: string
  days: number
  reason: string
  status: string
  approvedBy?: string
  attachmentUrl?: string
  managerId?: string
  managerName?: string
  approvalHistory?: ILeaveApprovalEntry[]
  createdAt: string
  updatedAt: string
}

const leaveSchema = defineSchoolScopedSchema(
  {
    staffId: { type: String, required: true, index: true },
    staffName: { type: String, required: true },
    leaveType: { type: String, required: true },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    days: { type: Number, required: true },
    reason: { type: String, required: true },
    status: { type: String, default: 'pending_manager', index: true },
    approvedBy: String,
    attachmentUrl: String,
    managerId: String,
    managerName: String,
    approvalHistory: { type: [Object], default: undefined },
  },
  'leave_requests',
  [{ status: 1 }],
)

export const LeaveModel = model<ILeaveRequest>('LeaveRequest', leaveSchema)
