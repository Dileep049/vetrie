import { Badge } from '@/components/ui'
import type { StudentStatus } from '../types/student'
import { STUDENT_STATUS_LABELS } from '../types/student'
import {
  STAFF_LIFECYCLE_LABELS,
  type StaffLifecyclePhase,
  type StaffStatus,
} from '../types/staff'
import type { ParentStatus } from '../types/parent'
import {
  ADMISSION_STATUS_LABELS,
  normalizeAdmissionStatus,
  type AdmissionStatus,
} from '../types/admission'

const staffVariant: Record<StaffStatus, 'success' | 'warning' | 'outline' | 'danger'> = {
  active: 'success',
  on_leave: 'warning',
  resigned: 'outline',
  terminated: 'danger',
}

const studentVariant: Record<StudentStatus, 'success' | 'outline' | 'secondary' | 'warning' | 'danger'> = {
  active: 'success',
  inactive: 'outline',
  graduated: 'secondary',
  transferred: 'warning',
  withdrawn: 'danger',
  dropped_out: 'danger',
}

const parentVariant: Record<ParentStatus, 'success' | 'outline'> = {
  active: 'success',
  inactive: 'outline',
}

const admissionVariant: Partial<Record<AdmissionStatus, 'warning' | 'secondary' | 'success' | 'danger' | 'outline'>> = {
  enquiry_new: 'warning',
  enquiry_contacted: 'secondary',
  enquiry_interested: 'secondary',
  counselling: 'secondary',
  campus_visit: 'secondary',
  registration: 'warning',
  application_issued: 'secondary',
  application_submitted: 'secondary',
  verification: 'warning',
  test_scheduled: 'secondary',
  test_completed: 'secondary',
  interview_scheduled: 'secondary',
  interview_completed: 'secondary',
  evaluation: 'warning',
  offer_sent: 'success',
  fee_pending: 'warning',
  enrolled: 'success',
  waitlisted: 'outline',
  rejected: 'danger',
  closed: 'outline',
  withdrawn: 'outline',
  pending: 'warning',
  under_review: 'secondary',
  approved: 'success',
}

export function StudentStatusBadge({ status }: { status: StudentStatus }) {
  return (
    <Badge variant={studentVariant[status]} className="capitalize">
      {STUDENT_STATUS_LABELS[status] ?? status}
    </Badge>
  )
}

export function StaffStatusBadge({ status }: { status: StaffStatus }) {
  const label = status === 'on_leave' ? 'On Leave' : status
  return <Badge variant={staffVariant[status]} className="capitalize">{label}</Badge>
}

const lifecycleVariant: Record<StaffLifecyclePhase, 'success' | 'warning' | 'secondary' | 'outline' | 'danger'> = {
  induction: 'warning',
  appraisal: 'secondary',
  lifecycle: 'success',
  exit_initiated: 'warning',
  exit_acknowledged: 'warning',
  exit_notice: 'warning',
  exit_handover: 'warning',
  exit_clearance: 'warning',
  exit_interview: 'secondary',
  fnf_settlement: 'warning',
  exit_documents: 'secondary',
  exit_access: 'danger',
  exit_closed: 'outline',
}

export function StaffLifecycleBadge({ phase }: { phase?: StaffLifecyclePhase }) {
  const resolved = phase || 'lifecycle'
  return <Badge variant={lifecycleVariant[resolved]}>{STAFF_LIFECYCLE_LABELS[resolved]}</Badge>
}

export function ParentStatusBadge({ status }: { status: ParentStatus }) {
  return <Badge variant={parentVariant[status]} className="capitalize">{status}</Badge>
}

export function AdmissionStatusBadge({ status }: { status: AdmissionStatus }) {
  const normalized = normalizeAdmissionStatus(status)
  return (
    <Badge variant={admissionVariant[normalized] ?? 'outline'}>
      {ADMISSION_STATUS_LABELS[normalized] ?? status}
    </Badge>
  )
}
