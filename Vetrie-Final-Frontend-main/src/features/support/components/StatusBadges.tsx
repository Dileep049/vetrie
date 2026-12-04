import type { TicketPriority, TicketStatus, TicketCategory } from '../types'
import { Badge } from '@/components/ui'

const priorityVariant: Record<TicketPriority, 'secondary' | 'default' | 'warning' | 'danger'> = {
  low: 'secondary',
  medium: 'default',
  high: 'warning',
  urgent: 'danger',
}

const statusVariant: Record<TicketStatus, 'default' | 'warning' | 'success' | 'secondary'> = {
  open: 'default',
  in_progress: 'warning',
  resolved: 'success',
  closed: 'secondary',
}

export function TicketPriorityBadge({ priority }: { priority: TicketPriority }) {
  return (
    <Badge variant={priorityVariant[priority]} className="capitalize">
      {priority}
    </Badge>
  )
}

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  return (
    <Badge variant={statusVariant[status]} className="capitalize">
      {status.replace('_', ' ')}
    </Badge>
  )
}

export function TicketCategoryBadge({ category }: { category: TicketCategory }) {
  return (
    <Badge variant="secondary" className="capitalize">
      {category.replace('_', ' ')}
    </Badge>
  )
}
