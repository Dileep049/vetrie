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

  const eventCategoriesByDate = useMemo(() => {
    const map = new Map<string, Set<'event' | 'meeting' | 'holiday'>>()
    events.forEach((e) => {
      const cat: 'event' | 'meeting' | 'holiday' =
        e.category ?? (e.type === 'holiday' ? 'holiday' : e.type === 'meeting' ? 'meeting' : 'event')
      const startStr = String(e.startDate || '').slice(0, 10)
      const endStr = String(e.endDate || startStr).slice(0, 10)
      const [sy, sm, sd] = startStr.split('-').map(Number)
      const [ey, em, ed] = endStr.split('-').map(Number)
      if (!sy || !sm || !sd || !ey || !em || !ed) return
      const startUtc = Date.UTC(sy, sm - 1, sd)
      const endUtc = Date.UTC(ey, em - 1, ed)
      for (let t = startUtc; t <= endUtc; t += 86_400_000) {
        const dt = new Date(t)
        const dKey = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`
        const s = map.get(dKey) ?? new Set()
        s.add(cat)
        map.set(dKey, s)
      }
    })
    return map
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
          const cats = eventCategoriesByDate.get(date)
          const dayNum = parseInt(date.split('-')[2], 10)

          return (
            <button
              key={date}
              type="button"
              onClick={() => onSelectDate(date)}
              className={`
                relative flex flex-col items-center justify-center rounded-lg p-2 text-sm transition-colors cursor-pointer
                ${isSelected ? 'bg-[var(--color-primary)] text-white' : 'hover:bg-[var(--color-muted)]/10'}
                ${isToday && !isSelected ? 'ring-2 ring-[var(--color-primary)] ring-offset-1' : ''}
              `}
            >
              {dayNum}
              {cats && cats.size > 0 && (
                <span className="absolute bottom-1 flex items-center gap-0.5">
                  {cats.has('event') && (
                    <span className={`h-1.5 w-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-teal-600'}`} />
                  )}
                  {cats.has('meeting') && (
                    <span className={`h-1.5 w-1.5 rounded-full ${isSelected ? 'bg-blue-100' : 'bg-blue-600'}`} />
                  )}
                  {cats.has('holiday') && (
                    <span className={`h-1.5 w-1.5 rounded-full ${isSelected ? 'bg-orange-100' : 'bg-orange-600'}`} />
                  )}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
