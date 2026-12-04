import { MOCK_ROOMS } from '../mock/catalog'
import { Field, TextInput } from '../components/Field'
import {
  blockRooms,
  breakMinutes,
  computedDayEnd,
  generatePeriods,
  lessonsPerWeekCapacity,
  useSetup,
  workingDays,
  type TimetableConfig,
} from '../state/SetupContext'

export function TimetableStep() {
  const { state, setState, goTo } = useSetup()
  const tt = state.timetable
  const periods = generatePeriods(tt)
  const campusRooms = state.blocks
    .flatMap((b) => [...blockRooms(b), ...b.specialRooms])
    .map((r) => r.number)
    .filter(Boolean)
  const rooms = campusRooms.length ? campusRooms : MOCK_ROOMS
  const conflictRoom = rooms[2 % rooms.length]

  const patch = (p: Partial<TimetableConfig>) =>
    setState((prev) => ({ ...prev, timetable: { ...prev.timetable, ...p } }))

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">
        Timetable configuration
      </p>
      <h2 className="font-display mt-2 text-4xl font-semibold tracking-tight">
        Hours, breaks & slots
      </h2>
      <p className="mt-3 max-w-xl text-[var(--ink-soft)]">
        Define available periods independently from lesson allocation. The grid below is
        a generated preview — not a full scheduler.
      </p>

      <div className="mt-6 rounded-[var(--radius-sm)] border border-[var(--warn)]/40 bg-[var(--accent-soft)]/70 px-4 py-3 text-sm text-[var(--warn)]">
        <strong>Sample conflict (demo):</strong> Room {conflictRoom} appears double-booked in
        Period 3 — shown for design review only. No conflict engine is running.
      </div>

      <div className="mt-6 grid gap-5 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] backdrop-blur sm:grid-cols-3">
        <Field label="Lessons per day">
          <TextInput
            type="number"
            min={1}
            max={16}
            value={tt.lessonsPerDay}
            onChange={(e) => patch({ lessonsPerDay: Number(e.target.value) || 0 })}
          />
        </Field>
        <Field label="Lesson length (minutes)">
          <TextInput
            type="number"
            min={20}
            max={90}
            value={tt.lessonMinutes}
            onChange={(e) => patch({ lessonMinutes: Number(e.target.value) || 40 })}
          />
        </Field>
        <Field label="Assembly slot label" hint="Leave empty for no daily assembly.">
          <TextInput
            value={tt.assemblySlot}
            onChange={(e) => patch({ assemblySlot: e.target.value })}
          />
        </Field>
        <p className="text-sm text-[var(--ink-soft)] sm:col-span-3">
          School hours {tt.dayStart}–{tt.dayEnd} · day runs until {computedDayEnd(tt)} ·{' '}
          {lessonsPerWeekCapacity(state)} lessons/week [{tt.lessonsPerDay}X{workingDays(state)}]
        </p>
      </div>

      <div className="mt-6 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-[var(--ink-soft)]">Breaks</p>
          <button
            type="button"
            onClick={() => goTo(1)}
            className="text-sm font-medium text-[var(--teal)]"
          >
            Edit in Academic year
          </button>
        </div>
        <ul className="mt-2 space-y-1 text-sm text-[var(--ink-soft)]">
          {tt.breaks.map((brk) => (
            <li key={brk.id}>
              <strong className="text-[var(--ink)]">{brk.label}</strong> · {brk.start}–{brk.end}{' '}
              · {breakMinutes(brk)} min
            </li>
          ))}
          {tt.breaks.length === 0 ? <li>No breaks defined.</li> : null}
        </ul>
      </div>

      <div className="mt-6">
        <div className="mb-3">
          <p className="text-sm font-semibold text-[var(--ink-soft)]">Generated period grid</p>
          <p className="text-xs text-[var(--ink-soft)]/70">
            Horizontal day view · rooms from {campusRooms.length ? 'campus setup' : 'mock catalog'}
          </p>
        </div>
        <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--line)] bg-white/90">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-[var(--ink)] text-white">
              <tr>
                <th className="px-4 py-3 font-medium">Slot</th>
                <th className="px-4 py-3 font-medium">Time</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Sample room</th>
              </tr>
            </thead>
            <tbody>
              {periods.map((slot, index) => {
                const conflict = slot.kind === 'lesson' && slot.label === 'Period 3'
                return (
                  <tr
                    key={`${slot.label}-${slot.start}`}
                    className={`border-t border-[var(--line)] ${
                      conflict ? 'bg-red-50/80' : index % 2 ? 'bg-[var(--paper)]/50' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5 font-medium">
                      {slot.label}
                      {conflict ? (
                        <span className="ml-2 rounded-full bg-[var(--danger)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                          Conflict
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 text-[var(--ink-soft)]">
                      {slot.start} – {slot.end}
                    </td>
                    <td className="px-4 py-2.5 capitalize text-[var(--ink-soft)]">{slot.kind}</td>
                    <td className="px-4 py-2.5 text-[var(--ink-soft)]">
                      {slot.kind === 'lesson'
                        ? conflict
                          ? conflictRoom
                          : rooms[index % rooms.length]
                        : '—'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
