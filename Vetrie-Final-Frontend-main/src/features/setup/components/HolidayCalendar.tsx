import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/utils/cn'
import { WEEKDAY_LABELS } from '../utils/setupUtils'

function ymd(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function parseYm(date: string): [number, number] {
  const [y, m] = date.split('-').map(Number)
  return [y, (m || 1) - 1]
}

export function HolidayCalendar({
  holidayDates,
  weekends,
  ranges,
  onToggle,
}: {
  holidayDates: string[]
  /** Monday-first closed-day flags. */
  weekends: boolean[]
  /** Term windows; days outside all of them are shaded. */
  ranges: { start: string; end: string }[]
  onToggle: (date: string) => void
}) {
  const valid = ranges.filter((r) => r.start && r.end)
  const minDate = valid.length ? valid.map((r) => r.start).sort()[0] : ''
  const maxDate = valid.length ? valid.map((r) => r.end).sort().reverse()[0] : ''
  const [[year, month], setCursor] = useState<[number, number]>(() =>
    minDate ? parseYm(minDate) : [new Date().getFullYear(), new Date().getMonth()],
  )

  const ymValue = (y: number, m: number) => y * 12 + m
  const minYm = minDate ? parseYm(minDate) : null
  const maxYm = maxDate ? parseYm(maxDate) : null
  const canPrev = !minYm || ymValue(year, month) > ymValue(...minYm)
  const canNext = !maxYm || ymValue(year, month) < ymValue(...maxYm)
  const shift = (delta: number) => {
    const total = ymValue(year, month) + delta
    setCursor([Math.floor(total / 12), total % 12])
  }

  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]
  const holidaySet = new Set(holidayDates)
  const monthLabel = new Date(year, month, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

  return (
    <div className="rounded-xl border border-[var(--color-border)] p-3">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" disabled={!canPrev} onClick={() => shift(-1)} className="rounded p-1 disabled:opacity-30" aria-label="Previous month">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <p className="text-sm font-semibold">{monthLabel}</p>
        <button type="button" disabled={!canNext} onClick={() => shift(1)} className="rounded p-1 disabled:opacity-30" aria-label="Next month">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {WEEKDAY_LABELS.map((d) => (
          <span key={d} className="py-1 font-semibold text-[var(--color-muted)]">{d}</span>
        ))}
        {cells.map((day, index) => {
          if (day === null) return <span key={`blank-${index}`} />
          const date = ymd(year, month, day)
          const weekday = (firstWeekday + day - 1) % 7
          const closed = weekends[weekday]
          const inTerm = valid.some((r) => date >= r.start && date <= r.end)
          const holiday = holidaySet.has(date)
          return (
            <button
              key={date}
              type="button"
              disabled={closed}
              onClick={() => onToggle(date)}
              title={!inTerm ? 'Outside term dates' : undefined}
              className={cn(
                'rounded-md py-1.5 font-medium transition-colors',
                holiday
                  ? 'bg-[var(--color-secondary)] text-[var(--color-secondary-foreground)]'
                  : closed
                    ? 'cursor-not-allowed text-[var(--color-muted)]/40'
                    : inTerm
                      ? 'bg-[var(--color-primary)]/15 hover:bg-[var(--color-primary)]/30'
                      : 'text-[var(--color-muted)] hover:bg-[var(--color-primary)]/10',
              )}
            >
              {day}
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-xs text-[var(--color-muted)]">
        Click a day to mark or unmark it as a holiday. Tinted days fall inside a term; closed days are disabled.
      </p>
    </div>
  )
}
