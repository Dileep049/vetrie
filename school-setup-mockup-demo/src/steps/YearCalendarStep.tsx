import type { ReactNode } from 'react'
import { ACADEMIC_YEARS, WEEKDAY_LABELS } from '../mock/catalog'
import { Field, TextInput, TextSelect } from '../components/Field'
import { HolidayCalendar } from '../components/HolidayCalendar'
import {
  breakMinutes,
  computedDayEnd,
  lessonsPerWeekCapacity,
  toMinutes,
  toTime,
  uid,
  useSetup,
  workingDays,
  type BreakSlot,
  type Term,
  type TimetableConfig,
} from '../state/SetupContext'

export function YearCalendarStep() {
  const { state, setState } = useSetup()
  const tt = state.timetable
  const days = workingDays(state)
  const weekly = lessonsPerWeekCapacity(state)
  const dayEnd = computedDayEnd(tt)
  const overrun = dayEnd > tt.dayEnd
  const sortedHolidays = [...state.holidays].sort((a, b) => a.date.localeCompare(b.date))

  const patchTimetable = (patch: Partial<TimetableConfig>) =>
    setState((prev) => ({ ...prev, timetable: { ...prev.timetable, ...patch } }))

  const patchBreak = (id: string, patch: Partial<BreakSlot>) =>
    setState((prev) => ({
      ...prev,
      timetable: {
        ...prev.timetable,
        breaks: prev.timetable.breaks.map((b) => (b.id === id ? { ...b, ...patch } : b)),
      },
    }))

  const patchTerm = (id: string, patch: Partial<Term>) =>
    setState((prev) => ({
      ...prev,
      terms: prev.terms.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }))

  const toggleHoliday = (date: string) =>
    setState((prev) =>
      prev.holidays.some((h) => h.date === date)
        ? { ...prev, holidays: prev.holidays.filter((h) => h.date !== date) }
        : {
            ...prev,
            holidays: [...prev.holidays, { id: uid('hol'), date, name: 'Holiday' }],
          },
    )

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">
        Academic year
      </p>
      <h2 className="font-display mt-2 text-4xl font-semibold tracking-tight">
        Year & calendar
      </h2>
      <p className="mt-3 max-w-xl text-[var(--ink-soft)]">
        Choose the academic year and school hours, set the lessons per day and breaks,
        then name the terms and pick holidays from the calendar.
      </p>

      <Card title="School day">
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Academic year" hint="Previous years cannot be selected.">
            <TextSelect
              value={state.yearLabel}
              onChange={(e) => setState((prev) => ({ ...prev, yearLabel: e.target.value }))}
            >
              {ACADEMIC_YEARS.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </TextSelect>
          </Field>
          <Field label="School start time">
            <TextInput
              type="time"
              value={tt.dayStart}
              onChange={(e) => patchTimetable({ dayStart: e.target.value })}
            />
          </Field>
          <Field label="School end time">
            <TextInput
              type="time"
              value={tt.dayEnd}
              onChange={(e) => patchTimetable({ dayEnd: e.target.value })}
            />
          </Field>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-[var(--ink-soft)]">
            Weekend / closed days
          </p>
          <div className="flex flex-wrap gap-2">
            {WEEKDAY_LABELS.map((day, index) => {
              const closed = state.weekends[index]
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() =>
                    setState((prev) => {
                      const weekends = [...prev.weekends]
                      weekends[index] = !weekends[index]
                      return { ...prev, weekends }
                    })
                  }
                  className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                    closed
                      ? 'bg-[var(--ink)] text-white'
                      : 'border border-[var(--line)] bg-white text-[var(--ink-soft)]'
                  }`}
                >
                  {day}
                </button>
              )
            })}
          </div>
          <p className="mt-2 text-xs text-[var(--ink-soft)]/70">
            Selected days are treated as non-working. Working days: {days} / 7
          </p>
        </div>
      </Card>

      <Card title="Lessons">
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Lessons per day">
            <TextInput
              type="number"
              min={1}
              max={16}
              value={tt.lessonsPerDay}
              onChange={(e) => patchTimetable({ lessonsPerDay: Number(e.target.value) || 0 })}
            />
          </Field>
          <Field label="Lesson duration (minutes)">
            <TextInput
              type="number"
              min={20}
              max={90}
              value={tt.lessonMinutes}
              onChange={(e) => patchTimetable({ lessonMinutes: Number(e.target.value) || 0 })}
            />
          </Field>
          <div className="flex flex-col justify-end rounded-[var(--radius-sm)] bg-[var(--teal-mist)]/50 px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--teal-deep)]">
              Lessons per week
            </p>
            <p className="font-display text-2xl font-semibold text-[var(--ink)]">
              {weekly}{' '}
              <span className="text-base font-medium text-[var(--ink-soft)]">
                [{tt.lessonsPerDay}X{days}]
              </span>
            </p>
          </div>
        </div>
        <p className={`text-sm ${overrun ? 'text-[var(--danger)]' : 'text-[var(--ink-soft)]'}`}>
          {tt.lessonsPerDay} lessons/day × {days} working days = {weekly} lessons/week. With
          assembly and breaks, the day runs {tt.dayStart}–{dayEnd}
          {overrun ? `, past the school end time of ${tt.dayEnd}.` : '.'}
        </p>
      </Card>

      <Card
        title="Breaks between lessons"
        action={
          <button
            type="button"
            onClick={() => {
              const last = [...tt.breaks].sort((a, b) => a.end.localeCompare(b.end)).pop()
              const start = last ? toMinutes(last.end) + 60 : toMinutes(tt.dayStart) + 120
              patchTimetable({
                breaks: [
                  ...tt.breaks,
                  { id: uid('brk'), label: 'Break', start: toTime(start), end: toTime(start + 10) },
                ],
              })
            }}
            className="text-sm font-medium text-[var(--teal)]"
          >
            + Break
          </button>
        }
      >
        {tt.breaks.length === 0 ? (
          <p className="text-sm text-[var(--ink-soft)]">No breaks defined.</p>
        ) : null}
        {tt.breaks.map((brk) => (
          <div key={brk.id} className="grid gap-3 sm:grid-cols-[1.4fr_1fr_1fr_auto_auto] sm:items-end">
            <Field label="Name">
              <TextInput
                value={brk.label}
                placeholder="e.g. Morning break"
                onChange={(e) => patchBreak(brk.id, { label: e.target.value })}
              />
            </Field>
            <Field label="Start time">
              <TextInput
                type="time"
                value={brk.start}
                onChange={(e) => patchBreak(brk.id, { start: e.target.value })}
              />
            </Field>
            <Field label="End time">
              <TextInput
                type="time"
                value={brk.end}
                onChange={(e) => patchBreak(brk.id, { end: e.target.value })}
              />
            </Field>
            <p className="pb-2.5 text-sm font-medium text-[var(--ink)]">
              {breakMinutes(brk)} min
            </p>
            <button
              type="button"
              onClick={() =>
                patchTimetable({ breaks: tt.breaks.filter((b) => b.id !== brk.id) })
              }
              className="pb-2.5 text-sm text-[var(--danger)]"
            >
              Remove
            </button>
          </div>
        ))}
      </Card>

      <Card
        title="Terms"
        action={
          <button
            type="button"
            onClick={() =>
              setState((prev) => {
                const lastEnd = [...prev.terms].map((t) => t.end).sort().pop() ?? ''
                return {
                  ...prev,
                  terms: [
                    ...prev.terms,
                    {
                      id: uid('trm'),
                      name: `Term ${prev.terms.length + 1}`,
                      start: lastEnd,
                      end: lastEnd,
                    },
                  ],
                }
              })
            }
            className="text-sm font-medium text-[var(--teal)]"
          >
            + Term
          </button>
        }
      >
        {state.terms.map((term) => (
          <div key={term.id} className="grid gap-3 sm:grid-cols-[1.2fr_1fr_1fr_auto] sm:items-end">
            <Field label="Term name">
              <TextInput
                value={term.name}
                onChange={(e) => patchTerm(term.id, { name: e.target.value })}
              />
            </Field>
            <Field label="Start">
              <TextInput
                type="date"
                value={term.start}
                onChange={(e) => patchTerm(term.id, { start: e.target.value })}
              />
            </Field>
            <Field label="End">
              <TextInput
                type="date"
                value={term.end}
                onChange={(e) => patchTerm(term.id, { end: e.target.value })}
              />
            </Field>
            <button
              type="button"
              onClick={() =>
                setState((prev) => ({
                  ...prev,
                  terms: prev.terms.filter((t) => t.id !== term.id),
                }))
              }
              className="pb-2.5 text-sm text-[var(--danger)]"
            >
              Remove
            </button>
          </div>
        ))}
      </Card>

      <Card title={`School holidays (${state.holidays.length})`}>
        <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
          <HolidayCalendar
            holidayDates={state.holidays.map((h) => h.date)}
            weekends={state.weekends}
            ranges={state.terms}
            onToggle={toggleHoliday}
          />
          <div className="space-y-2">
            {sortedHolidays.length === 0 ? (
              <p className="text-sm text-[var(--ink-soft)]">
                No holidays yet. Pick dates on the calendar.
              </p>
            ) : null}
            {sortedHolidays.map((h) => (
              <div key={h.id} className="flex items-center gap-2">
                <span className="w-24 shrink-0 text-sm font-medium text-[var(--ink)]">
                  {new Date(`${h.date}T00:00:00`).toLocaleDateString(undefined, {
                    day: 'numeric',
                    month: 'short',
                    year: '2-digit',
                  })}
                </span>
                <TextInput
                  value={h.name}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      holidays: prev.holidays.map((item) =>
                        item.id === h.id ? { ...item, name: e.target.value } : item,
                      ),
                    }))
                  }
                />
                <button
                  type="button"
                  onClick={() => toggleHoliday(h.date)}
                  className="shrink-0 text-sm text-[var(--danger)]"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      </Card>
    </div>
  )
}

function Card({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="mt-6 space-y-4 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-6 shadow-[var(--shadow)] backdrop-blur">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-[var(--ink)]">{title}</p>
        {action}
      </div>
      {children}
    </section>
  )
}
