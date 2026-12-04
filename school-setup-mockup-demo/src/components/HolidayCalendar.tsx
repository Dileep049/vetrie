import { useState } from 'react'
import { WEEKDAY_LABELS } from '../mock/catalog'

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
  /** Mon-first closed-day flags. */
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

  const minYm = minDate ? parseYm(minDate) : null
  const maxYm = maxDate ? parseYm(maxDate) : null
  const ymValue = (y: number, m: number) => y * 12 + m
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
  const monthLabel = new Date(year, month, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  })

  return (
    <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-white/80 p-3">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          disabled={!canPrev}
          onClick={() => shift(-1)}
          className="rounded px-2 py-1 text-sm text-[var(--ink-soft)] disabled:opacity-30"
        >
          ‹ Prev
        </button>
        <p className="font-display text-base font-semibold">{monthLabel}</p>
        <button
          type="button"
          disabled={!canNext}
          onClick={() => shift(1)}
          className="rounded px-2 py-1 text-sm text-[var(--ink-soft)] disabled:opacity-30"
        >
          Next ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {WEEKDAY_LABELS.map((d) => (
          <span key={d} className="py-1 font-semibold text-[var(--ink-soft)]">
            {d}
          </span>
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
              className={`rounded-md py-1.5 font-medium transition ${
                holiday
                  ? 'bg-[var(--accent)] text-white'
                  : closed
                    ? 'cursor-not-allowed text-[var(--ink-soft)]/35'
                    : inTerm
                      ? 'bg-[var(--teal-mist)]/50 text-[var(--ink)] hover:bg-[var(--teal-mist)]'
                      : 'bg-[var(--paper)] text-[var(--ink-soft)]/70 hover:bg-[var(--teal-mist)]/40'
              }`}
            >
              {day}
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-xs text-[var(--ink-soft)]/80">
        Click a day to mark or unmark it as a holiday. Tinted days fall inside a term;
        weekends are disabled.
      </p>
    </div>
  )
}
