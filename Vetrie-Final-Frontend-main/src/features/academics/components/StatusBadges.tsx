import type { AttendanceStatus } from '../types/attendance'
import type { CalendarEventType } from '../types/calendar'
import type { CourseStatus } from '../types/lms'
import type { ExamStatus, ExamType } from '../types/exams'
import type { ResultStatus } from '../types/results'
import type { HomeworkStatus } from '../types/homework'
import type { AssignmentStatus, AssignmentType } from '../types/assignment'
import { Badge } from '@/components/ui'

const attendanceVariant: Record<AttendanceStatus, 'success' | 'danger' | 'warning' | 'secondary'> = {
  present: 'success',
  absent: 'danger',
  late: 'warning',
  excused: 'secondary',
}

const eventVariant: Record<CalendarEventType, 'danger' | 'warning' | 'default' | 'success' | 'secondary'> = {
  holiday: 'danger',
  exam: 'warning',
  meeting: 'default',
  event: 'default',
  sports: 'success',
  other: 'secondary',
}

const courseVariant: Record<CourseStatus, 'success' | 'warning' | 'secondary'> = {
  published: 'success',
  draft: 'warning',
  archived: 'secondary',
}

export function AttendanceStatusBadge({ status }: { status: AttendanceStatus }) {
  return (
    <Badge variant={attendanceVariant[status]} className="capitalize">
      {status}
    </Badge>
  )
}

export function EventTypeBadge({ type }: { type: CalendarEventType }) {
  return (
    <Badge variant={eventVariant[type]} className="capitalize">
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
