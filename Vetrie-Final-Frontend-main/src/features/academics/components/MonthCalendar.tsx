import { useMemo } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { CalendarEvent } from '../types/calendar'
import { Button } from '@/components/ui'

interface MonthCalendarProps {
  year: number
  month: number
  events: CalendarEvent[]
  selectedDate: string
  onSelectDate: (date: string) => void
  onPrevMonth: () => void
  onNextMonth: () => void
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function MonthCalendar({
  year, month, events, selectedDate, onSelectDate, onPrevMonth, onNextMonth,
}: MonthCalendarProps) {
  const monthLabel = new Date(year, month).toLocaleString('default', { month: 'long', year: 'numeric' })

  const eventDates = useMemo(() => {
    const set = new Set<string>()
    events.forEach((e) => {
      const start = new Date(e.startDate)
      const end = new Date(e.endDate)
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        set.add(d.toISOString().split('T')[0])
      }
    })
    return set
  }, [events])

  const days = useMemo(() => {
    const firstDay = new Date(year, month, 1)
    const lastDay = new Date(year, month + 1, 0)
    const startPad = firstDay.getDay()
    const totalDays = lastDay.getDate()
    const cells: (string | null)[] = []

    for (let i = 0; i < startPad; i++) cells.push(null)
    for (let d = 1; d <= totalDays; d++) {
      const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      cells.push(date)
    }
    return cells
  }, [year, month])

  const today = new Date().toISOString().split('T')[0]

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Button variant="outline" size="sm" onClick={onPrevMonth}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <h3 className="font-semibold">{monthLabel}</h3>
        <Button variant="outline" size="sm" onClick={onNextMonth}>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {WEEKDAYS.map((d) => (
          <div key={d} className="text-center text-xs font-medium text-[var(--color-muted)] py-1">
            {d}
          </div>
        ))}
        {days.map((date, i) => {
          if (!date) return <div key={`pad-${i}`} />
          const isSelected = date === selectedDate
          const isToday = date === today
          const hasEvent = eventDates.has(date)
          const dayNum = parseInt(date.split('-')[2], 10)

          return (
            <button
              key={date}
              type="button"
              onClick={() => onSelectDate(date)}
              className={`
                relative flex flex-col items-center justify-center rounded-lg p-2 text-sm transition-colors
                ${isSelected ? 'bg-[var(--color-primary)] text-white' : 'hover:bg-[var(--color-muted)]/10'}
                ${isToday && !isSelected ? 'ring-2 ring-[var(--color-primary)] ring-offset-1' : ''}
              `}
            >
              {dayNum}
              {hasEvent && (
                <span
                  className={`absolute bottom-1 h-1 w-1 rounded-full ${isSelected ? 'bg-white' : 'bg-[var(--color-primary)]'}`}
                />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
