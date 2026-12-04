import type { ReactNode } from 'react'
import {
  calcTotalLessons,
  campusStats,
  countSections,
  gradeWeeklyTotals,
  hasLowerSchool,
  hasUpperSchool,
  lessonsPerWeekCapacity,
  staffById,
  useSetup,
  workingDays,
} from '../state/SetupContext'

export function ReviewStep() {
  const { state, resetSetup } = useSetup()
  const sections = countSections(state)
  const grades = state.divisions.reduce((n, d) => n + d.grades.length, 0)
  const approved = state.workload.filter(
    (w) => w.hodApproved && w.principalApproved,
  ).length
  const totalLessons = state.subjects.reduce(
    (sum, s) => sum + calcTotalLessons(sections, s.lessonsPerWeek),
    0,
  )
  const campus = campusStats(state.blocks)
  const capacity = lessonsPerWeekCapacity(state)
  const totals = gradeWeeklyTotals(state)
  const paperCount = state.subjects.reduce((n, s) => n + s.papers.length, 0)
  const showHead = hasLowerSchool(state)
  const showCoordinator = hasUpperSchool(state)

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">
        Review
      </p>
      <h2 className="font-display mt-2 text-4xl font-semibold tracking-tight">
        Confirm configuration
      </h2>
      <p className="mt-3 max-w-xl text-[var(--ink-soft)]">
        Glance over the setup, then complete. Use Back to edit any earlier step — or
        reset to start fresh.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <SummaryCard title="School">
          <p className="font-display text-2xl font-semibold">{state.schoolName}</p>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            Academic year {state.yearLabel}
          </p>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">
            Principal: {staffById(state.principalId)?.name ?? '—'} · Vice Principal:{' '}
            {staffById(state.vicePrincipalId)?.name ?? '—'}
          </p>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            School hours {state.timetable.dayStart}–{state.timetable.dayEnd} ·{' '}
            {state.timetable.lessonsPerDay}X{workingDays(state)} = {capacity} lessons/week
          </p>
          <ul className="mt-1 space-y-0.5 text-sm text-[var(--ink-soft)]">
            {state.terms.map((t) => (
              <li key={t.id}>
                {t.name}: {t.start} → {t.end}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            Holidays: {state.holidays.length} days
          </p>
        </SummaryCard>

        <SummaryCard title="Structure">
          <Stat label="Divisions" value={state.divisions.length} />
          <Stat label="Grades" value={grades} />
          <Stat label="Sections" value={sections} />
          <ul className="mt-3 space-y-1 text-sm text-[var(--ink-soft)]">
            {state.divisions.map((d) => (
              <li key={d.id}>
                <strong className="text-[var(--ink)]">{d.name}</strong> ·{' '}
                {d.syllabuses.join(', ')} —{' '}
                {d.grades.map((g) => g.name).join(', ') || 'No grades'}
                {d.leadership.length ? (
                  <span className="block text-xs">
                    {d.leadership
                      .map((m) => `${m.designation}: ${staffById(m.staffId)?.name ?? '—'}`)
                      .join(' · ')}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
          {showHead ? (
            <p className="mt-3 text-sm text-[var(--ink-soft)]">
              {state.lowerHead.title}: {staffById(state.lowerHead.staffId)?.name ?? '—'}
            </p>
          ) : null}
          {showCoordinator ? (
            <p className="mt-1 text-sm text-[var(--ink-soft)]">
              Coordinator: {staffById(state.upperCoordinatorId)?.name ?? '—'}
            </p>
          ) : null}
        </SummaryCard>

        <SummaryCard title="Campus">
          <Stat label="Blocks" value={state.blocks.length} />
          <Stat label="Buildings / floors" value={`${campus.buildings} / ${campus.floors}`} />
          <Stat label="Classrooms" value={campus.classrooms} />
          <Stat label="Special rooms" value={campus.special + campus.otherRooms} />
          <ul className="mt-3 space-y-1 text-sm text-[var(--ink-soft)]">
            {state.blocks.map((block) => (
              <li key={block.id}>
                <strong className="text-[var(--ink)]">{block.name || 'Untitled block'}</strong> —{' '}
                {block.buildings.length} buildings, {block.specialRooms.length} special rooms
              </li>
            ))}
            {state.blocks.length === 0 ? <li>No blocks yet</li> : null}
          </ul>
        </SummaryCard>

        <SummaryCard title="Curriculum">
          <Stat label="Departments" value={state.selectedDepartmentIds.length} />
          <Stat label="Subjects" value={state.subjects.length} />
          <Stat label="Paper components" value={paperCount} />
          <ul className="mt-3 space-y-1 text-sm text-[var(--ink-soft)]">
            {state.subjects.map((s) => (
              <li key={s.id}>
                {s.code} · {s.name} ({s.lessonsPerWeek}/wk) — lead{' '}
                {staffById(s.leadId)?.name ?? '—'}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {state.divisions.flatMap((d) =>
              d.grades.map((g) => {
                const total = totals.get(g.id) ?? 0
                return (
                  <span
                    key={g.id}
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      total === capacity
                        ? 'bg-emerald-100 text-emerald-800'
                        : total > capacity
                          ? 'bg-red-100 text-[var(--danger)]'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {g.name}: {total}/{capacity}
                  </span>
                )
              }),
            )}
          </div>
        </SummaryCard>

        <SummaryCard title="Workload & timetable">
          <Stat label="Total lessons (calc)" value={totalLessons} />
          <Stat label="Fully approved" value={`${approved}/${state.workload.length}`} />
          <p className="mt-3 text-sm text-[var(--ink-soft)]">
            School day {state.timetable.dayStart}–{state.timetable.dayEnd} ·{' '}
            {state.timetable.lessonsPerDay} × {state.timetable.lessonMinutes} min lessons ·{' '}
            {state.timetable.breaks.length} breaks
          </p>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            Assembly: {state.timetable.assemblySlot || '—'}
          </p>
        </SummaryCard>
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={resetSetup}
          className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-white px-4 py-2.5 text-sm font-medium"
        >
          Reset entire setup
        </button>
        <p className="self-center text-xs text-[var(--ink-soft)]/70">
          Mockup only — Complete setup does not call any backend.
        </p>
      </div>
    </div>
  )
}

function SummaryCard({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] backdrop-blur">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--teal)]">
        {title}
      </p>
      <div className="mt-3">{children}</div>
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[var(--line)] py-1.5 text-sm last:border-0">
      <span className="text-[var(--ink-soft)]">{label}</span>
      <strong>{value}</strong>
    </div>
  )
}
