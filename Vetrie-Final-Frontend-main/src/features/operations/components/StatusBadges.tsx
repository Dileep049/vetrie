import type { LeaveStatus, LeaveType, JobStatus } from '../types/hrms'
import type { PayrollRunStatus, PayslipStatus } from '../types/payroll'
import type { StockStatus } from '../types/inventory'
import type { LeadStatus } from '../types/crm'
import { Badge } from '@/components/ui'

export function LeaveStatusBadge({ status }: { status: LeaveStatus }) {
  const variant: Record<LeaveStatus, 'warning' | 'success' | 'danger' | 'secondary'> = {
    pending: 'warning',
    pending_manager: 'warning',
    pending_hr: 'warning',
    approved: 'success',
    rejected: 'danger',
    cancelled: 'secondary',
  }
  return <Badge variant={variant[status] ?? 'secondary'} className="capitalize">{status.replace(/_/g, ' ')}</Badge>
}

export function LeaveTypeBadge({ type }: { type: LeaveType }) {
  return <Badge variant="outline" className="capitalize">{type}</Badge>
}

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const variant: Record<JobStatus, 'success' | 'secondary' | 'warning'> = {
    open: 'success', closed: 'secondary', on_hold: 'warning',
  }
  return <Badge variant={variant[status]} className="capitalize">{status.replace('_', ' ')}</Badge>
}

export function PayrollRunStatusBadge({ status }: { status: PayrollRunStatus }) {
  const variant: Record<PayrollRunStatus, 'secondary' | 'warning' | 'success'> = {
    draft: 'secondary', processed: 'warning', paid: 'success',
  }
  return <Badge variant={variant[status]} className="capitalize">{status}</Badge>
}

export function PayslipStatusBadge({ status }: { status: PayslipStatus }) {
  return <Badge variant={status === 'paid' ? 'success' : 'warning'} className="capitalize">{status}</Badge>
}

export function StockStatusBadge({ status }: { status: StockStatus }) {
  const variant: Record<StockStatus, 'success' | 'warning' | 'danger'> = {
    in_stock: 'success', low_stock: 'warning', out_of_stock: 'danger',
  }
  const label: Record<StockStatus, string> = {
    in_stock: 'In Stock', low_stock: 'Low Stock', out_of_stock: 'Out of Stock',
  }
  return <Badge variant={variant[status]}>{label[status]}</Badge>
}

export function LeadStatusBadge({ status }: { status: LeadStatus }) {
  const variant: Record<LeadStatus, 'default' | 'warning' | 'success' | 'secondary' | 'danger'> = {
    new: 'default', contacted: 'warning', qualified: 'default', converted: 'success', lost: 'danger',
  }
  return <Badge variant={variant[status]} className="capitalize">{status}</Badge>
}
