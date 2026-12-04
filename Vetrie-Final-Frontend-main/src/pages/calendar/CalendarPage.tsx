import { useState } from 'react'
import { Plus, Pencil, Trash2, MapPin, Calendar } from 'lucide-react'
import type { CalendarEvent } from '@/features/academics/types/calendar'
import type { TableColumn } from '@/types/common'
import { usePermissions } from '@/features/access-control/hooks/usePermissions'
import { useTenantScope } from '@/features/school/hooks/useTenantScope'
import { useCalendarEvents, useEventsForDate, useCalendarMutations } from '@/features/academics/hooks/useAcademics'
import { PageHeader } from '@/features/super-admin/components/PageHeader'
import { CalendarEventFormDialog } from '@/features/academics/components/CalendarEventFormDialog'
import { MonthCalendar } from '@/features/academics/components/MonthCalendar'
import { EventTypeBadge } from '@/features/academics/components/StatusBadges'
import { formatDate } from '@/features/super-admin/utils/formatters'
import {
  Button, Card, CardContent, DataTable, RowActionsMenu, DropdownMenuItem,
  ConfirmDialog,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

export default function CalendarPage() {
  const scope = useTenantScope()
  const { can } = usePermissions()
  const today = new Date()
  const [viewDate, setViewDate] = useState({ year: today.getFullYear(), month: today.getMonth() })
  const [selectedDate, setSelectedDate] = useState(today.toISOString().split('T')[0])
  const [typeFilter, setTypeFilter] = useState('all')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<CalendarEvent | null>(null)
  const [deleting, setDeleting] = useState<CalendarEvent | null>(null)

  const monthKey = `${viewDate.year}-${String(viewDate.month + 1).padStart(2, '0')}`
  const { data, isLoading, isError, refetch } = useCalendarEvents({
    ...scope,
    month: monthKey,
    type: typeFilter !== 'all' ? typeFilter : undefined,
    limit: 50,
  })
  const { data: dayEvents = [] } = useEventsForDate({ ...scope, date: selectedDate })
  const { create, update, remove } = useCalendarMutations()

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

  const columns: TableColumn<CalendarEvent>[] = [
    { id: 'title', header: 'Event', accessorKey: 'title', sortable: true },
    { id: 'type', header: 'Type', cell: (row) => <EventTypeBadge type={row.type} /> },
    { id: 'dates', header: 'Dates', cell: (row) => (
      <span className="text-sm">
        {formatDate(row.startDate)}
        {row.endDate !== row.startDate && ` – ${formatDate(row.endDate)}`}
      </span>
    )},
    { id: 'location', header: 'Location', accessorKey: 'location' },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendar"
        description="School events, holidays, exams, and meetings."
        actions={can('calendar.create') && (
          <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
            <Plus className="h-4 w-4 mr-2" /> New Event
          </Button>
        )}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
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

        <Card className="lg:col-span-2">
          <CardContent className="p-6">
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              {formatDate(selectedDate)}
            </h3>
            {dayEvents.length === 0 ? (
              <p className="text-sm text-[var(--color-muted)] py-8 text-center">No events on this date.</p>
            ) : (
              <div className="space-y-3">
                {dayEvents.map((evt) => (
                  <div
                    key={evt.id}
                    className="flex items-start justify-between rounded-xl border border-[var(--color-border)] p-4"
                    style={{ borderLeftWidth: 4, borderLeftColor: evt.color ?? 'var(--color-primary)' }}
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-medium">{evt.title}</p>
                        <EventTypeBadge type={evt.type} />
                      </div>
                      {evt.description && (
                        <p className="text-sm text-[var(--color-muted)]">{evt.description}</p>
                      )}
                      {evt.location && (
                        <p className="text-xs text-[var(--color-muted)] flex items-center gap-1 mt-1">
                          <MapPin className="h-3 w-3" />{evt.location}
                        </p>
                      )}
                    </div>
                    {can('calendar.update') && (
                      <Button size="sm" variant="ghost" onClick={() => { setEditing(evt); setFormOpen(true) }}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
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
            exportFilename="calendar-events"
            toolbar={
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-36 h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="holiday">Holiday</SelectItem>
                  <SelectItem value="exam">Exam</SelectItem>
                  <SelectItem value="meeting">Meeting</SelectItem>
                  <SelectItem value="event">Event</SelectItem>
                  <SelectItem value="sports">Sports</SelectItem>
                </SelectContent>
              </Select>
            }
            emptyTitle="No events"
            emptyDescription="Create school events and holidays."
            renderMobileCard={(row) => (
              <div className="space-y-2">
                <div className="flex justify-between">
                  <p className="font-semibold">{row.title}</p>
                  <EventTypeBadge type={row.type} />
                </div>
                <p className="text-sm text-[var(--color-muted)]">
                  {formatDate(row.startDate)}
                  {row.endDate !== row.startDate && ` – ${formatDate(row.endDate)}`}
                </p>
                {can('calendar.update') && (
                  <Button size="sm" variant="outline" className="w-full" onClick={() => { setEditing(row); setFormOpen(true) }}>
                    <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                  </Button>
                )}
              </div>
            )}
            rowActions={(row) => (
              <RowActionsMenu>
                {can('calendar.update') && (
                  <DropdownMenuItem onClick={() => { setEditing(row); setFormOpen(true) }}>
                    <Pencil className="mr-2 h-4 w-4" /> Edit
                  </DropdownMenuItem>
                )}
                {can('calendar.delete') && (
                  <DropdownMenuItem className="text-[var(--color-danger)]" onClick={() => setDeleting(row)}>
                    <Trash2 className="mr-2 h-4 w-4" /> Delete
                  </DropdownMenuItem>
                )}
              </RowActionsMenu>
            )}
          />
        </CardContent>
      </Card>

      <CalendarEventFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        event={editing}
        defaultDate={selectedDate}
        isLoading={create.isPending || update.isPending}
        onSubmit={(formData) => {
          const payload = {
            ...formData,
            ...scope,
            description: formData.description || undefined,
            location: formData.location || undefined,
            class: formData.class || undefined,
            color: formData.color || undefined,
          }
          if (editing) {
            update.mutate({ id: editing.id, data: payload }, { onSuccess: () => setFormOpen(false) })
          } else {
            create.mutate(payload, { onSuccess: () => setFormOpen(false) })
          }
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title="Delete event?"
        description={`Delete "${deleting?.title}"?`}
        confirmLabel="Delete"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
