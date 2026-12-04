import { useMemo, useState } from 'react'
import {
  Award,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  GraduationCap,
  LogOut,
  ShieldAlert,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'
import {
  STUDENT_TIMELINE_COLORS,
  STUDENT_TIMELINE_FILTER_TYPES,
  STUDENT_TIMELINE_LABELS,
  type StudentTimelineEvent,
  type StudentTimelineEventType,
} from '../types/student'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Badge,
  Button,
  Input,
  Textarea,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui'
import { cn } from '@/utils/cn'

const TIMELINE_ICONS: Record<StudentTimelineEventType, LucideIcon> = {
  admission: UserPlus,
  enrollment: GraduationCap,
  academic_progress: BookOpen,
  attendance: CalendarCheck,
  discipline: ShieldAlert,
  achievement: Award,
  transfer: ClipboardList,
  withdrawal: LogOut,
  campus_transfer: ClipboardList,
  dropout: LogOut,
  graduation: GraduationCap,
  communication: ClipboardList,
  other: ClipboardList,
}

type FilterValue = 'all' | StudentTimelineEventType

interface Props {
  events: StudentTimelineEvent[]
  canUpdate?: boolean
  isSubmitting?: boolean
  onAddEvent?: (data: {
    type: StudentTimelineEventType
    title: string
    description?: string
    occurredAt?: string
  }) => void
}

function TimelineEventRow({ event }: { event: StudentTimelineEvent }) {
  const Icon = TIMELINE_ICONS[event.type]
  const color = STUDENT_TIMELINE_COLORS[event.type]

  return (
    <li className="flex gap-2.5">
      <div className="flex flex-col items-center">
        <span
          className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
          style={{ backgroundColor: `${color}20`, color }}
        >
          <Icon className="h-3.5 w-3.5" />
        </span>
        <span className="w-px flex-1 min-h-[0.875rem] bg-[var(--color-border)]" />
      </div>
      <div className="pb-3 min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge
            className="text-[10px] px-1.5 py-0"
            style={{ backgroundColor: `${color}18`, color, borderColor: `${color}40` }}
          >
            {STUDENT_TIMELINE_LABELS[event.type]}
          </Badge>
          <span className="text-xs text-[var(--color-muted)]">{formatDate(event.occurredAt)}</span>
        </div>
        <p className="text-sm font-medium mt-1">{event.title}</p>
        {event.description && (
          <p className="text-xs text-[var(--color-muted)] mt-0.5">{event.description}</p>
        )}
        {event.recordedBy && (
          <p className="text-[10px] text-[var(--color-muted)] mt-1">Recorded by {event.recordedBy}</p>
        )}
      </div>
    </li>
  )
}

export function StudentTimelinePanel({ events, canUpdate, isSubmitting, onAddEvent }: Props) {
  const [filter, setFilter] = useState<FilterValue>('all')
  const [eventType, setEventType] = useState<StudentTimelineEventType>('achievement')
  const [eventTitle, setEventTitle] = useState('')
  const [eventDescription, setEventDescription] = useState('')
  const [occurredDate, setOccurredDate] = useState(() => new Date().toISOString().split('T')[0])

  const filteredEvents = useMemo(() => {
    if (filter === 'all') return events
    return events.filter((event) => event.type === filter)
  }, [events, filter])

  const applyPreset = (type: StudentTimelineEventType, title: string) => {
    setEventType(type)
    setEventTitle(title)
    setEventDescription('')
  }

  const handleSubmit = () => {
    if (!eventTitle.trim() || !onAddEvent) return
    onAddEvent({
      type: eventType,
      title: eventTitle.trim(),
      description: eventDescription.trim() || undefined,
      occurredAt: occurredDate ? new Date(occurredDate).toISOString() : undefined,
    })
    setEventTitle('')
    setEventDescription('')
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold mb-3">Student timeline</h3>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={cn(
              'rounded-full px-2.5 py-1 text-xs font-medium border transition-colors',
              filter === 'all'
                ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                : 'bg-[var(--color-card)] text-[var(--color-muted)] border-[var(--color-border)] hover:border-[var(--color-primary)]/40',
            )}
          >
            All ({events.length})
          </button>
          {STUDENT_TIMELINE_FILTER_TYPES.map((type) => {
            const count = events.filter((event) => event.type === type).length
            if (count === 0) return null
            const color = STUDENT_TIMELINE_COLORS[type]
            return (
              <button
                key={type}
                type="button"
                onClick={() => setFilter(type)}
                className={cn(
                  'rounded-full px-2.5 py-1 text-xs font-medium border transition-colors',
                  filter === type
                    ? 'text-white border-transparent'
                    : 'bg-[var(--color-card)] border-[var(--color-border)] hover:opacity-90',
                )}
                style={filter === type
                  ? { backgroundColor: color, borderColor: color }
                  : { color }}
              >
                {STUDENT_TIMELINE_LABELS[type]} ({count})
              </button>
            )
          })}
        </div>
      </div>

      {filteredEvents.length === 0 ? (
        <p className="text-sm text-[var(--color-muted)]">No timeline events yet.</p>
      ) : (
        <ol className="space-y-0">
          {filteredEvents.map((event) => (
            <TimelineEventRow key={event.id} event={event} />
          ))}
        </ol>
      )}

      {canUpdate && (
        <div className="space-y-2 border-t border-[var(--color-border)] pt-3">
          <p className="text-xs font-medium">Add timeline event</p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => applyPreset('discipline', 'Discipline incident')}
            >
              Discipline incident
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => applyPreset('achievement', 'Achievement')}
            >
              Achievement
            </Button>
          </div>
          <Select value={eventType} onValueChange={(v) => setEventType(v as StudentTimelineEventType)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(STUDENT_TIMELINE_LABELS) as StudentTimelineEventType[]).map((t) => (
                <SelectItem key={t} value={t}>{STUDENT_TIMELINE_LABELS[t]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input label="Title" value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} />
          <Input
            label="Occurred on"
            type="date"
            value={occurredDate}
            onChange={(e) => setOccurredDate(e.target.value)}
          />
          <Textarea
            label="Description"
            value={eventDescription}
            onChange={(e) => setEventDescription(e.target.value)}
          />
          <Button
            size="sm"
            className="w-full"
            disabled={isSubmitting || !eventTitle.trim()}
            onClick={handleSubmit}
          >
            Add event
          </Button>
        </div>
      )}
    </div>
  )
}
