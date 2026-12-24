import type { AttendanceDisplayBadge, AttendanceStatus } from '../types/attendance'
import type { CalendarCategory, CalendarEventType } from '../types/calendar'
import type { CourseStatus } from '../types/lms'
import type { ExamStatus, ExamType } from '../types/exams'
import type { ResultStatus } from '../types/results'
import type { HomeworkStatus } from '../types/homework'
import type { AssignmentStatus, AssignmentType } from '../types/assignment'
import { Badge } from '@/components/ui'

const attendanceClassMap: Record<AttendanceDisplayBadge, string> = {
  present: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  absent: 'border-rose-200 bg-rose-50 text-rose-700',
  late: 'border-orange-200 bg-orange-50 text-orange-700',
  excluded_absence: 'border-blue-200 bg-blue-50 text-blue-700',
}

const ATTENDANCE_BADGE_LABELS: Record<AttendanceDisplayBadge, string> = {
  present: 'Present',
  absent: 'Absent',
  late: 'Late',
  excluded_absence: 'Excluded Absence',
}

const calendarCategoryClass: Record<CalendarCategory, string> = {
  event: 'border-teal-200 bg-teal-50 text-teal-800',
  meeting: 'border-blue-200 bg-blue-50 text-blue-800',
  holiday: 'border-orange-200 bg-orange-50 text-orange-800',
}

const courseVariant: Record<CourseStatus, 'success' | 'warning' | 'secondary'> = {
  published: 'success',
  draft: 'warning',
  archived: 'secondary',
}

export function AttendanceStatusBadge({
  status,
  countInReport,
  displayBadge,
}: {
  status: AttendanceStatus
  countInReport?: boolean
  displayBadge?: AttendanceDisplayBadge
}) {
  const resolved: AttendanceDisplayBadge =
    displayBadge ??
    (status === 'excused'
      ? 'excluded_absence'
      : status === 'absent' && countInReport === false
        ? 'excluded_absence'
        : status)

  return (
    <Badge variant="outline" className={attendanceClassMap[resolved]}>
      {ATTENDANCE_BADGE_LABELS[resolved]}
    </Badge>
  )
}

export function EventTypeBadge({
  type,
  category,
}: {
  type: CalendarEventType
  category?: CalendarCategory
}) {
  const cat: CalendarCategory =
    category ?? (type === 'holiday' ? 'holiday' : type === 'meeting' ? 'meeting' : 'event')
  return (
    <Badge variant="outline" className={`capitalize ${calendarCategoryClass[cat]}`}>
      {type.replace('_', ' ')}
    </Badge>
  )
}

export function CourseStatusBadge({ status }: { status: CourseStatus }) {
  return (
    <Badge variant={courseVariant[status]} className="capitalize">
      {status}
    </Badge>
  )
}

const examVariant: Record<ExamStatus, 'warning' | 'default' | 'success' | 'secondary'> = {
  scheduled: 'warning',
  ongoing: 'default',
  completed: 'success',
  cancelled: 'secondary',
}

const resultVariant: Record<ResultStatus, 'warning' | 'success' | 'danger'> = {
  draft: 'warning',
  published: 'success',
  withheld: 'danger',
}

const homeworkVariant: Record<HomeworkStatus, 'default' | 'success' | 'warning' | 'danger'> = {
  assigned: 'default',
  submitted: 'warning',
  graded: 'success',
  overdue: 'danger',
}

const assignmentVariant: Record<AssignmentStatus, 'default' | 'secondary' | 'success'> = {
  open: 'default',
  closed: 'secondary',
  graded: 'success',
}

export function ExamStatusBadge({ status }: { status: ExamStatus }) {
  return (
    <Badge variant={examVariant[status]} className="capitalize">
      {status.replace('_', ' ')}
    </Badge>
  )
}

export function ExamTypeBadge({ type }: { type: ExamType }) {
  return (
    <Badge variant="secondary" className="capitalize">
      {type.replace('_', ' ')}
    </Badge>
  )
}

export function ResultStatusBadge({ status }: { status: ResultStatus }) {
  return (
    <Badge variant={resultVariant[status]} className="capitalize">
      {status}
    </Badge>
  )
}

export function HomeworkStatusBadge({ status }: { status: HomeworkStatus }) {
  return (
    <Badge variant={homeworkVariant[status]} className="capitalize">
      {status}
    </Badge>
  )
}

export function AssignmentStatusBadge({ status }: { status: AssignmentStatus }) {
  return (
    <Badge variant={assignmentVariant[status]} className="capitalize">
      {status}
    </Badge>
  )
}

export function AssignmentTypeBadge({ type }: { type: AssignmentType }) {
  return (
    <Badge variant="secondary" className="capitalize">
      {type.replace('_', ' ')}
    </Badge>
  )
}
