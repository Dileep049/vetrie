import { useMemo, useState } from 'react'
import {
  Ban,
  Calendar,
  CalendarDays,
  CalendarOff,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  HelpCircle,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react'
import type { CalendarCategory, CalendarEvent } from '@/features/academics/types/calendar'
import type { TableColumn } from '@/types/common'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import {
  useCalendarEvents,
  useCalendarMutations,
  useCalendarOptions,
  useEventsForDate,
} from '@/features/academics/hooks/useAcademics'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { CalendarEventFormDialog } from '@/features/academics/components/CalendarEventFormDialog'
import { CalendarMeetingFormDialog } from '@/features/academics/components/calendar/CalendarMeetingFormDialog'
import { CalendarHolidayFormDialog } from '@/features/academics/components/calendar/CalendarHolidayFormDialog'
import { MonthCalendar } from '@/features/academics/components/MonthCalendar'
import { EventTypeBadge } from '@/features/academics/components/StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Badge,
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  DataTable,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  RowActionsMenu,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui'

type CategoryTab = 'all' | CalendarCategory

const CATEGORY_TABS: Array<{ id: CategoryTab; label: string; dotClass?: string }> = [
  { id: 'all', label: 'All' },
  { id: 'event', label: 'Events', dotClass: 'bg-teal-600' },
  { id: 'meeting', label: 'Meetings', dotClass: 'bg-blue-600' },
  { id: 'holiday', label: 'Holidays', dotClass: 'bg-orange-600' },
]

function getCategoryColor(evt: CalendarEvent): string {
  const cat = evt.category ?? (evt.type === 'holiday' ? 'holiday' : evt.type === 'meeting' ? 'meeting' : 'event')
  if (cat === 'meeting') return '#1D4ED8'
  if (cat === 'holiday') return '#EA580C'
  return evt.color || '#008C95'
}

function getCategory(evt: CalendarEvent): CalendarCategory {
  return evt.category ?? (evt.type === 'holiday' ? 'holiday' : evt.type === 'meeting' ? 'meeting' : 'event')
}

export default function CalendarPage() {
  const { user } = useAuth()
  const scope = useTenantScope()
  const { can } = usePermissions()
  const today = new Date()
  const [categoryTab, setCategoryTab] = useState<CategoryTab>('all')
  const [calendarView, setCalendarView] = useState<'month' | 'week' | 'day'>('month')
  const [viewDate, setViewDate] = useState({ year: today.getFullYear(), month: today.getMonth() })
  const [selectedDate, setSelectedDate] = useState(
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`,
  )
  const [typeFilter, setTypeFilter] = useState('all')

  // Separate clean dialogs for Event / Meeting / Holiday sharing single Calendar backend
  const [dialogMode, setDialogMode] = useState<CalendarCategory | null>(null)
  const [editing, setEditing] = useState<CalendarEvent | null>(null)
  const [deleting, setDeleting] = useState<CalendarEvent | null>(null)
  const [cancellingMeeting, setCancellingMeeting] = useState<CalendarEvent | null>(null)

  const monthKey = `${viewDate.year}-${String(viewDate.month + 1).padStart(2, '0')}`
  const { data, isLoading, isError, refetch } = useCalendarEvents({
    ...scope,
    month: monthKey,
    category: categoryTab,
    type: typeFilter !== 'all' ? typeFilter : undefined,
    limit: 100,
  })
  const { data: dayEvents = [] } = useEventsForDate({
    ...scope,
    date: selectedDate,
    category: categoryTab,
  })
  const { data: calendarOptions } = useCalendarOptions(Boolean(scope.tenantId))
  const { create, update, respond, cancelMeeting, remove } = useCalendarMutations()

  const prevMonth = () => {
    setViewDate((d) => {
      const m = d.month === 0 ? 11 : d.month - 1
      const y = d.month === 0 ? d.year - 1 : d.year
      return { year: y, month: m }
    })
  }

  const nextMonth = () => {
    setViewDate((d) => {
      const m = d.month === 11 ? 0 : d.month + 1
      const y = d.month === 11 ? d.year + 1 : d.year
      return { year: y, month: m }
    })
  }

  const openCreate = (mode: CalendarCategory) => {
    setEditing(null)
    setDialogMode(mode)
  }

  const openEdit = (evt: CalendarEvent) => {
    setEditing(evt)
    setDialogMode(getCategory(evt))
  }

  const canModifyEvent = (evt: CalendarEvent) => {
    if (!can('calendar.update') && evt.organizerId !== user?.id) return false
    if (!evt.organizerId) return can('calendar.update')
    return (
      evt.organizerId === user?.id ||
      ['admin', 'super_admin', 'principal'].includes(user?.role || '')
    )
  }

  const getMyParticipant = (evt: CalendarEvent) =>
    evt.participants?.find(
      (p) =>
        (p.userId && p.userId === user?.id) ||
        (user?.email && p.email?.toLowerCase() === user.email.toLowerCase()),
    )

  const columns: TableColumn<CalendarEvent>[] = useMemo(
    () => [
      {
        id: 'title',
        header: 'Title',
        accessorKey: 'title',
        sortable: true,
        cell: (row) => {
          const cat = getCategory(row)
          const isPrivate = row.audienceScopes?.length === 1 && row.audienceScopes[0] === 'only_me'
          return (
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-medium">{row.title}</span>
                {isPrivate && (
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                    <Lock className="h-2.5 w-2.5 mr-0.5" /> Private
                  </Badge>
                )}
                {cat === 'meeting' && row.blockCalendar && row.meetingStatus !== 'cancelled' && (
                  <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-700 text-[10px] px-1.5 py-0">
                    Busy
                  </Badge>
                )}
                {row.meetingStatus === 'cancelled' && (
                  <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700 text-[10px] px-1.5 py-0">
                    Cancelled
                  </Badge>
                )}
              </div>
              {row.startTime && row.endTime && (
                <p className="text-[11px] text-[var(--color-muted)]">
                  {row.startTime} – {row.endTime}
                </p>
              )}
            </div>
          )
        },
      },
      {
        id: 'type',
        header: 'Category / Type',
        cell: (row) => <EventTypeBadge type={row.type} category={getCategory(row)} />,
      },
      {
        id: 'dates',
        header: 'Dates',
        cell: (row) => (
          <span className="text-sm">
            {formatDate(row.startDate)}
            {row.endDate !== row.startDate && ` – ${formatDate(row.endDate)}`}
          </span>
        ),
      },
      {
        id: 'details',
        header: 'Location / Link',
        cell: (row) => (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {row.location && <span>{row.location}</span>}
            {row.meetingLink && (
              <a
                href={row.meetingLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 font-medium text-blue-700 hover:bg-blue-100"
              >
                <Video className="h-3 w-3" /> Join Meeting <ExternalLink className="h-2.5 w-2.5" />
              </a>
            )}
            {!row.location && !row.meetingLink && '—'}
          </div>
        ),
      },
      {
        id: 'audience',
        header: 'Audience / Participants',
        cell: (row) => {
          if (getCategory(row) === 'meeting') {
            return (
              <span className="text-xs text-[var(--color-muted)]">
                {row.participants?.length ?? 0} participant(s)
              </span>
            )
          }
          return (
            <span className="text-xs text-[var(--color-muted)] capitalize">
              {(row.audienceScopes ?? ['all_users']).map((s) => s.replace(/_/g, ' ')).join(', ')}
            </span>
          )
        },
      },
    ],
    [],
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendar"
        description="School events, internal meetings, and holidays across configured calendars."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Month / Week / Day View Switch */}
            <div className="inline-flex rounded-lg border border-[var(--color-border)] p-0.5 bg-white">
              {(['month', 'week', 'day'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setCalendarView(v)}
                  className={`px-3 py-1 text-xs font-medium rounded-md capitalize cursor-pointer ${
                    calendarView === v
                      ? 'bg-[var(--color-primary)] text-white'
                      : 'text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>

            {can('calendar.create') && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button>
                    <Plus className="h-4 w-4 mr-1.5" /> Create <ChevronDown className="h-4 w-4 ml-1.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem onClick={() => openCreate('event')}>
                    <CalendarDays className="h-4 w-4 mr-2 text-teal-600" /> New Event
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => openCreate('meeting')}>
                    <Users className="h-4 w-4 mr-2 text-blue-600" /> New Meeting
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => openCreate('holiday')}>
                    <CalendarOff className="h-4 w-4 mr-2 text-orange-600" /> New Holiday
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        }
      />

      {/* Shared Calendar Category Tabs + Distinct Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-1">
          {CATEGORY_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCategoryTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                categoryTab === t.id
                  ? 'bg-[var(--color-secondary)] text-white shadow-xs'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
              }`}
            >
              {t.dotClass && (
                <span className={`h-2 w-2 rounded-full ${categoryTab === t.id ? 'bg-white' : t.dotClass}`} />
              )}
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--color-muted)]">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-teal-600" /> Events</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Meetings</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-orange-600" /> Holidays</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {calendarView !== 'day' && (
          <Card className="lg:col-span-1">
            <CardContent className="p-6">
              <MonthCalendar
                year={viewDate.year}
                month={viewDate.month}
                events={data?.data ?? []}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                onPrevMonth={prevMonth}
                onNextMonth={nextMonth}
              />
            </CardContent>
          </Card>
        )}

        <Card className={calendarView === 'day' ? 'lg:col-span-3' : 'lg:col-span-2'}>
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                {calendarView === 'week'
                  ? `Week of ${formatDate(selectedDate)}`
                  : formatDate(selectedDate)}
              </h3>
            </div>

            {calendarView === 'week' ? (
              <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
                {Array.from({ length: 7 }, (_, idx) => {
                  const [sy, sm, sd] = selectedDate.split('-').map(Number)
                  const baseUtc = new Date(Date.UTC(sy, (sm || 1) - 1, sd || 1))
                  const dayOffset = idx - baseUtc.getUTCDay()
                  const cellDate = new Date(baseUtc.getTime() + dayOffset * 86_400_000)
                  const dateIso = `${cellDate.getUTCFullYear()}-${String(cellDate.getUTCMonth() + 1).padStart(2, '0')}-${String(cellDate.getUTCDate()).padStart(2, '0')}`
                  const cellEvents = (data?.data ?? []).filter(
                    (e) =>
                      String(e.startDate).slice(0, 10) <= dateIso &&
                      String(e.endDate || e.startDate).slice(0, 10) >= dateIso,
                  )
                  return (
                    <div
                      key={dateIso}
                      onClick={() => setSelectedDate(dateIso)}
                      className={`rounded-lg border p-2 min-h-[120px] cursor-pointer space-y-1.5 ${
                        dateIso === selectedDate
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/5'
                          : 'border-[var(--color-border)]'
                      }`}
                    >
                      <p className="text-xs font-semibold">
                        {cellDate.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', timeZone: 'UTC' })}
                      </p>
                      {cellEvents.map((evt) => {
                        const catColor = getCategoryColor(evt)
                        return (
                          <button
                            key={evt.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              if (canModifyEvent(evt)) openEdit(evt)
                            }}
                            className="w-full text-left text-[11px] rounded px-1.5 py-1 truncate font-medium bg-[var(--color-surface)] text-[var(--color-foreground)] hover:opacity-85"
                            style={{ borderLeft: `3px solid ${catColor}` }}
                            title={evt.title}
                          >
                            {evt.startTime ? `${evt.startTime} ` : ''}{evt.title}
                          </button>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            ) : dayEvents.length === 0 ? (
              <p className="text-sm text-[var(--color-muted)] py-8 text-center">
                No scheduled items on this date.
              </p>
            ) : (
              <div className="space-y-3">
                {dayEvents.map((evt) => {
                  const cat = getCategory(evt)
                  const borderCol = getCategoryColor(evt)
                  const isPrivate = evt.audienceScopes?.length === 1 && evt.audienceScopes[0] === 'only_me'
                  const myParticipant = cat === 'meeting' ? getMyParticipant(evt) : undefined

                  return (
                    <div
                      key={evt.id}
                      className="rounded-xl border border-[var(--color-border)] p-4 space-y-2.5"
                      style={{ borderLeftWidth: 4, borderLeftColor: borderCol }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-[var(--color-foreground)]">{evt.title}</p>
                            <EventTypeBadge type={evt.type} category={cat} />
                            {isPrivate && (
                              <Badge variant="outline" className="text-[11px]">
                                <Lock className="h-3 w-3 mr-1" /> Only Me
                              </Badge>
                            )}
                            {cat === 'meeting' && evt.blockCalendar && evt.meetingStatus !== 'cancelled' && (
                              <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-700 text-[11px]">
                                Busy Slot
                              </Badge>
                            )}
                            {evt.meetingStatus === 'cancelled' && (
                              <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700 text-[11px]">
                                Cancelled
                              </Badge>
                            )}
                            {evt.meetingStatus === 'rescheduled' && (
                              <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700 text-[11px]">
                                Rescheduled
                              </Badge>
                            )}
                            {cat === 'holiday' && evt.excludeFromWorkingDays !== false && (
                              <Badge variant="outline" className="border-orange-200 bg-orange-50 text-orange-800 text-[11px]">
                                Excluded from Working Days
                              </Badge>
                            )}
                          </div>

                          {(evt.startTime || evt.organizerName || evt.department) && (
                            <p className="text-xs text-[var(--color-muted)] flex flex-wrap items-center gap-3">
                              {evt.startTime && evt.endTime && (
                                <span className="inline-flex items-center gap-1 font-medium text-[var(--color-foreground)]">
                                  <Clock className="h-3 w-3" /> {evt.startTime} – {evt.endTime}
                                </span>
                              )}
                              {evt.organizerName && <span>Organizer: {evt.organizerName}</span>}
                              {evt.department && <span>Dept: {evt.department}</span>}
                            </p>
                          )}

                          {evt.agenda && (
                            <p className="text-xs text-[var(--color-foreground)]">
                              <strong>Agenda:</strong> {evt.agenda}
                            </p>
                          )}
                          {evt.description && (
                            <p className="text-sm text-[var(--color-muted)]">{evt.description}</p>
                          )}
                          {evt.location && (
                            <p className="text-xs text-[var(--color-muted)] flex items-center gap-1">
                              <MapPin className="h-3 w-3" /> {evt.location}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {evt.meetingLink && evt.meetingStatus !== 'cancelled' && (
                            <a
                              href={evt.meetingLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                            >
                              <Video className="h-3.5 w-3.5" /> Join Meeting <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          {canModifyEvent(evt) && (
                            <>
                              <Button size="sm" variant="ghost" onClick={() => openEdit(evt)} aria-label={`Edit ${evt.title}`}>
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              {cat === 'meeting' && evt.meetingStatus !== 'cancelled' && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-amber-700"
                                  title="Cancel Meeting"
                                  onClick={() => setCancellingMeeting(evt)}
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {can('calendar.delete') && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-[var(--color-danger)]"
                                  onClick={() => setDeleting(evt)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {/* Participant RSVP / Responses */}
                      {cat === 'meeting' && evt.meetingStatus !== 'cancelled' && (myParticipant || (evt.participants?.length ?? 0) > 0) && (
                        <div className="pt-2 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-[var(--color-muted)]">
                            {evt.participants?.length ?? 0} participant(s) invited
                            {myParticipant && (
                              <>
                                {' · '}Your status:{' '}
                                <strong className="capitalize text-[var(--color-foreground)]">
                                  {myParticipant.responseStatus}
                                </strong>
                                {!myParticipant.slotBlocked && ' (Slot released)'}
                              </>
                            )}
                          </span>
                          {myParticipant && (
                            <div className="flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant={myParticipant.responseStatus === 'accepted' ? 'default' : 'outline'}
                                className="h-7 px-2 text-xs"
                                onClick={() => respond.mutate({ id: evt.id, responseStatus: 'accepted' })}
                              >
                                <Check className="h-3 w-3 mr-1" /> Accept
                              </Button>
                              <Button
                                size="sm"
                                variant={myParticipant.responseStatus === 'tentative' ? 'default' : 'outline'}
                                className="h-7 px-2 text-xs"
                                onClick={() => respond.mutate({ id: evt.id, responseStatus: 'tentative' })}
                              >
                                <HelpCircle className="h-3 w-3 mr-1" /> Tentative
                              </Button>
                              <Button
                                size="sm"
                                variant={myParticipant.responseStatus === 'declined' ? 'destructive' : 'outline'}
                                className="h-7 px-2 text-xs"
                                onClick={() => respond.mutate({ id: evt.id, responseStatus: 'declined' })}
                              >
                                <X className="h-3 w-3 mr-1" /> Decline
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-6">
          <DataTable
            data={data?.data ?? []}
            columns={columns}
            isLoading={isLoading}
            isError={isError}
            onRetry={refetch}
            exportFilename={`calendar-${categoryTab}`}
            toolbar={
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-40 h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="event">Event</SelectItem>
                  <SelectItem value="meeting">Meeting</SelectItem>
                  <SelectItem value="holiday">Holiday</SelectItem>
                  <SelectItem value="exam">Exam</SelectItem>
                  <SelectItem value="sports">Sports</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            }
            emptyTitle="No calendar items"
            emptyDescription="Create an event, internal meeting, or holiday using the + Create menu."
            renderMobileCard={(row) => (
              <div className="space-y-2">
                <div className="flex justify-between gap-2">
                  <p className="font-semibold">{row.title}</p>
                  <EventTypeBadge type={row.type} category={getCategory(row)} />
                </div>
                <p className="text-sm text-[var(--color-muted)]">
                  {formatDate(row.startDate)}
                  {row.endDate !== row.startDate && ` – ${formatDate(row.endDate)}`}
                  {row.startTime && row.endTime ? ` · ${row.startTime}–${row.endTime}` : ''}
                </p>
                {row.meetingLink && (
                  <a
                    href={row.meetingLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700"
                  >
                    <Video className="h-3.5 w-3.5" /> Join Meeting
                  </a>
                )}
                {canModifyEvent(row) && (
                  <Button size="sm" variant="outline" className="w-full" onClick={() => openEdit(row)}>
                    <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                  </Button>
                )}
              </div>
            )}
            rowActions={(row) =>
              canModifyEvent(row) ? (
                <RowActionsMenu>
                  <DropdownMenuItem onClick={() => openEdit(row)}>
                    <Pencil className="mr-2 h-4 w-4" /> Edit
                  </DropdownMenuItem>
                  {getCategory(row) === 'meeting' && row.meetingStatus !== 'cancelled' && (
                    <DropdownMenuItem onClick={() => setCancellingMeeting(row)}>
                      <Ban className="mr-2 h-4 w-4 text-amber-600" /> Cancel Meeting
                    </DropdownMenuItem>
                  )}
                  {can('calendar.delete') && (
                    <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => setDeleting(row)}>
                      <Trash2 className="mr-2 h-4 w-4" /> Delete
                    </DropdownMenuItem>
                  )}
                </RowActionsMenu>
              ) : null
            }
          />
        </CardContent>
      </Card>

      <CalendarEventFormDialog
        open={dialogMode === 'event'}
        onOpenChange={(v) => { if (!v) { setDialogMode(null); setEditing(null) } }}
        event={editing}
        defaultDate={selectedDate}
        options={calendarOptions}
        isLoading={create.isPending || update.isPending}
        onSubmit={(payload) => {
          const full = { ...payload, ...scope }
          if (editing) {
            update.mutate({ id: editing.id, data: full }, { onSuccess: () => { setDialogMode(null); setEditing(null) } })
          } else {
            create.mutate(full, { onSuccess: () => setDialogMode(null) })
          }
        }}
      />

      <CalendarMeetingFormDialog
        open={dialogMode === 'meeting'}
        onOpenChange={(v) => { if (!v) { setDialogMode(null); setEditing(null) } }}
        event={editing}
        defaultDate={selectedDate}
        options={calendarOptions}
        isLoading={create.isPending || update.isPending}
        onSubmit={(payload) => {
          const full = { ...payload, ...scope }
          if (editing) {
            update.mutate({ id: editing.id, data: full }, { onSuccess: () => { setDialogMode(null); setEditing(null) } })
          } else {
            create.mutate(full, { onSuccess: () => setDialogMode(null) })
          }
        }}
      />

      <CalendarHolidayFormDialog
        open={dialogMode === 'holiday'}
        onOpenChange={(v) => { if (!v) { setDialogMode(null); setEditing(null) } }}
        event={editing}
        defaultDate={selectedDate}
        options={calendarOptions}
        isLoading={create.isPending || update.isPending}
        onSubmit={(payload) => {
          const full = { ...payload, ...scope }
          if (editing) {
            update.mutate({ id: editing.id, data: full }, { onSuccess: () => { setDialogMode(null); setEditing(null) } })
          } else {
            create.mutate(full, { onSuccess: () => setDialogMode(null) })
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(cancellingMeeting)}
        onOpenChange={() => setCancellingMeeting(null)}
        title="Cancel meeting?"
        description={`Cancel "${cancellingMeeting?.title}" and release reserved calendar slots for all participants?`}
        confirmLabel="Cancel Meeting"
        variant="destructive"
        isLoading={cancelMeeting.isPending}
        onConfirm={() =>
          cancellingMeeting &&
          cancelMeeting.mutate(cancellingMeeting.id, { onSuccess: () => setCancellingMeeting(null) })
        }
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={() => setDeleting(null)}
        title="Delete calendar item?"
        description={`Delete "${deleting?.title}"?`}
        confirmLabel="Delete"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
