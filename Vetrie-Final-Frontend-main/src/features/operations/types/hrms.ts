export type LeaveType = 'casual' | 'sick' | 'earned' | 'unpaid' | 'medical'
export type LeaveStatus =
  | 'pending'
  | 'pending_manager'
  | 'pending_hr'
  | 'approved'
  | 'rejected'
  | 'cancelled'

export interface LeaveApprovalEntry {
  id: string
  step: 'manager' | 'hr' | 'staff'
  action: 'submit' | 'approve' | 'reject' | 'cancel'
  actorId?: string
  actorName?: string
  comment?: string
  at: string
}

export interface LeaveRequest {
  id: string
  tenantId: string
  schoolId: string
  staffId: string
  staffName: string
  leaveType: LeaveType
  startDate: string
  endDate: string
  days: number
  reason: string
  status: LeaveStatus
  approvedBy?: string
  attachmentUrl?: string
  managerId?: string
  managerName?: string
  approvalHistory?: LeaveApprovalEntry[]
  createdAt: string
  updatedAt: string
}

export type JobStatus = 'open' | 'closed' | 'on_hold'

export interface JobPosting {
  id: string
  tenantId: string
  schoolId: string
  title: string
  department: string
  description: string
  positions: number
  status: JobStatus
  postedAt: string
  closingDate?: string
  createdAt: string
  updatedAt: string
}
