import type { TransactionType, TransactionStatus } from '../types/accounts'
import type { FeeStructureStatus, FeePaymentStatus } from '../types/fees'
import { Badge } from '@/components/ui'

export function TransactionTypeBadge({ type }: { type: TransactionType }) {
  return (
    <Badge variant={type === 'income' ? 'success' : 'danger'} className="capitalize">
      {type}
    </Badge>
  )
}

export function TransactionStatusBadge({ status }: { status: TransactionStatus }) {
  const variant: Record<TransactionStatus, 'warning' | 'success' | 'secondary'> = {
    pending: 'warning', completed: 'success', cancelled: 'secondary',
  }
  return <Badge variant={variant[status]} className="capitalize">{status}</Badge>
}

export function FeeStructureStatusBadge({ status }: { status: FeeStructureStatus }) {
  return <Badge variant={status === 'active' ? 'success' : 'secondary'} className="capitalize">{status}</Badge>
}

export function FeePaymentStatusBadge({ status }: { status: FeePaymentStatus }) {
  const variant: Record<FeePaymentStatus, 'success' | 'warning' | 'danger' | 'secondary'> = {
    paid: 'success', partial: 'warning', pending: 'secondary', overdue: 'danger',
  }
  return <Badge variant={variant[status]} className="capitalize">{status}</Badge>
}
