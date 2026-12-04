import { Badge } from '@/components/ui'
import { HR_STATUS_LABELS, type HrRequisitionStatus } from '../types/requisition'

const variant: Partial<Record<HrRequisitionStatus, 'warning' | 'secondary' | 'success' | 'danger' | 'outline'>> = {
  hod_raised: 'warning',
  principal_review: 'warning',
  hr_initiated: 'secondary',
  job_posted: 'secondary',
  screening: 'secondary',
  interview: 'secondary',
  final_selection: 'warning',
  offer_released: 'warning',
  offer_accepted: 'success',
  onboarding: 'success',
  hired: 'success',
  induction: 'outline',
  appraisal: 'outline',
  lifecycle: 'outline',
  exit_initiated: 'outline',
  fnf_settlement: 'outline',
  exit_closed: 'outline',
  rejected: 'danger',
  on_hold: 'outline',
  withdrawn: 'outline',
}

export function HrStatusBadge({ status }: { status: HrRequisitionStatus }) {
  return (
    <Badge variant={variant[status] ?? 'outline'}>
      {HR_STATUS_LABELS[status] ?? status}
    </Badge>
  )
}
