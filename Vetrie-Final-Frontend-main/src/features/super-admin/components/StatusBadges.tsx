import { Badge } from '@/components/ui'
import type { SchoolStatus, SubscriptionStatus } from '../types'

const schoolStatusVariant: Record<SchoolStatus, 'success' | 'warning' | 'danger' | 'outline'> = {
  active: 'success',
  pending: 'warning',
  inactive: 'outline',
  suspended: 'danger',
}

const subscriptionStatusVariant: Record<SubscriptionStatus, 'success' | 'warning' | 'danger' | 'outline' | 'secondary'> = {
  active: 'success',
  trial: 'warning',
  expired: 'danger',
  cancelled: 'outline',
  suspended: 'danger',
}

export function SchoolStatusBadge({ status }: { status: SchoolStatus }) {
  return (
    <Badge variant={schoolStatusVariant[status]} className="capitalize">
      {status}
    </Badge>
  )
}

export function SubscriptionStatusBadge({ status }: { status: SubscriptionStatus }) {
  return (
    <Badge variant={subscriptionStatusVariant[status]} className="capitalize">
      {status}
    </Badge>
  )
}

export function ActiveBadge({ active }: { active: boolean }) {
  return (
    <Badge variant={active ? 'success' : 'outline'}>
      {active ? 'Active' : 'Inactive'}
    </Badge>
  )
}
