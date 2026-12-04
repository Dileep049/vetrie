import {
  DESIGNATIONS,
  DIVISION_KINDS,
  gradesForDivision,
  MOCK_STAFF,
  type DivisionKind,
  type SeniorSpan,
} from '../mock/catalog'
import { Field, TextInput, TextSelect } from '../components/Field'
import { SyllabusChips } from '../components/SyllabusChips'
import {
  applySeniorSpan,
  buildPrimaryBlock,
  createDivision,
  pruneBlocks,
  sortDivisions,
  STEPS,
  uid,
  useSetup,
  type Division,
  type LeadershipMember,
} from '../state/SetupContext'

const PRINCIPAL_ROLES = new Set(['Principal', 'Deputy Principal', 'Vice Principal'])

export function WelcomeStep() {
  const { state, setState } = useSetup()

  const toggleDivision = (kind: DivisionKind) => {
    setState((prev) => {
      const existing = prev.divisions.find((d) => d.kind === kind)
      if (existing) {
        const subjects = prev.subjects.filter((s) => s.divisionId !== existing.id)
        return {
          ...prev,
          divisions: prev.divisions.filter((d) => d.id !== existing.id),
          blocks: prev.blocks.filter((b) => b.divisionId !== existing.id),
          subjects,
          workload: prev.workload.filter((w) => subjects.some((s) => s.id === w.subjectId)),
        }
      }
      const division = createDivision(
        kind,
        'CBSE',
        'to-12',
        kind === 'primary' ? { primaryDemo: true } : undefined,
      )
      const divisions = sortDivisions([...prev.divisions, division])
      const blocks =
        kind === 'primary' ? [...prev.blocks, buildPrimaryBlock(division)] : prev.blocks
      return { ...prev, divisions, blocks }
    })
  }

  const patchDivision = (kind: DivisionKind, fn: (d: Division) => Division) => {
    setState((prev) => ({
      ...prev,
      divisions: prev.divisions.map((d) => (d.kind === kind ? fn(d) : d)),
    }))
  }

  const setSyllabuses = (kind: DivisionKind, syllabuses: string[]) => {
    setState((prev) => {
      const division = prev.divisions.find((d) => d.kind === kind)
      return {
        ...prev,
        divisions: prev.divisions.map((d) => (d.kind === kind ? { ...d, syllabuses } : d)),
        subjects: prev.subjects.map((s) =>
          s.divisionId === division?.id && !syllabuses.includes(s.syllabus)
            ? { ...s, syllabus: syllabuses[0] ?? '' }
            : s,
        ),
      }
    })
  }

  const patchMember = (kind: DivisionKind, id: string, patch: Partial<LeadershipMember>) =>
    patchDivision(kind, (d) => ({
      ...d,
      leadership: d.leadership.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }))

  const setSeniorSpan = (span: SeniorSpan) => {
    setState((prev) => {
      const division = prev.divisions.find((d) => d.kind === 'senior')
      if (!division) return prev
      const next = applySeniorSpan(division, span)
      const gradeIds = new Set(next.grades.map((g) => g.id))
      return {
        ...prev,
        divisions: prev.divisions.map((d) => (d.id === division.id ? next : d)),
        blocks: pruneBlocks(prev.blocks, next),
        subjects: prev.subjects.map((s) =>
          s.divisionId === division.id
            ? {
                ...s,
                gradeIds: s.gradeIds.filter((id) => gradeIds.has(id)),
                papers: s.papers.map((p) => ({
                  ...p,
                  gradeIds: p.gradeIds.filter((id) => gradeIds.has(id)),
                })),
              }
            : s,
        ),
      }
    })
  }

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">
        Step 1 of {STEPS.length}
      </p>
      <h2 className="font-display mt-2 text-4xl font-semibold tracking-tight text-[var(--ink)]">
        Welcome to school setup
      </h2>
      <p className="mt-3 max-w-xl text-lg text-[var(--ink-soft)]">
        Name the school and its leadership, then choose the divisions it runs. Each
        division links to one or more syllabuses and has its own leadership team.
      </p>

      <div className="mt-8 space-y-5 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-6 shadow-[var(--shadow)] backdrop-blur">
        <Field label="School name" hint="Shown on the finish screen and review summary.">
          <TextInput
            value={state.schoolName}
            onChange={(e) =>
              setState((prev) => ({ ...prev, schoolName: e.target.value }))
            }
            placeholder="e.g. Greenfield Academy"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Principal">
            <TextSelect
              value={state.principalId}
              onChange={(e) =>
                setState((prev) => ({ ...prev, principalId: e.target.value }))
              }
            >
              <option value="">Select principal</option>
              {MOCK_STAFF.filter((s) => PRINCIPAL_ROLES.has(s.role)).map((s) => (
                <option key={s.id} value={s.id} disabled={s.id === state.vicePrincipalId}>
                  {s.name} · {s.role}
                </option>
              ))}
            </TextSelect>
          </Field>
          <Field label="Vice Principal">
            <TextSelect
              value={state.vicePrincipalId}
              onChange={(e) =>
                setState((prev) => ({ ...prev, vicePrincipalId: e.target.value }))
              }
            >
              <option value="">None</option>
              {MOCK_STAFF.filter((s) => PRINCIPAL_ROLES.has(s.role)).map((s) => (
                <option key={s.id} value={s.id} disabled={s.id === state.principalId}>
                  {s.name} · {s.role}
                </option>
              ))}
            </TextSelect>
          </Field>
        </div>
      </div>

      <div className="mt-6 space-y-3">
        <p className="text-sm font-medium text-[var(--ink-soft)]">School divisions</p>
        {DIVISION_KINDS.map((entry) => {
          const selected = state.divisions.find((d) => d.kind === entry.kind)
          const span = selected?.seniorSpan ?? 'to-12'
          const yearGroups = gradesForDivision(entry.kind, span)
          return (
            <section
              key={entry.kind}
              className={`rounded-[var(--radius)] border p-4 shadow-[var(--shadow)] backdrop-blur ${
                selected
                  ? 'border-[var(--teal)] bg-[var(--surface)]'
                  : 'border-[var(--line)] bg-white/60'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-semibold">{entry.name}</h3>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">
                    {yearGroups.join(', ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleDivision(entry.kind)}
                  className={`rounded-[var(--radius-sm)] px-3 py-2 text-sm font-medium ${
                    selected
                      ? 'bg-[var(--teal)] text-white'
                      : 'border border-[var(--line)] bg-white text-[var(--ink)]'
                  }`}
                >
                  {selected ? 'Included' : 'Include'}
                </button>
              </div>

              {selected ? (
                <div className="mt-4 space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-sm font-medium text-[var(--ink-soft)]">
                        Syllabuses
                      </span>
                      <SyllabusChips
                        value={selected.syllabuses}
                        onChange={(next) => setSyllabuses(entry.kind, next)}
                      />
                    </div>
                    {entry.kind === 'senior' ? (
                      <Field label="Senior year groups">
                        <TextSelect
                          value={span}
                          onChange={(e) => setSeniorSpan(e.target.value as SeniorSpan)}
                        >
                          <option value="to-10">Grades 9–10</option>
                          <option value="to-12">Grades 9–12</option>
                        </TextSelect>
                      </Field>
                    ) : null}
                  </div>

                  <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-white/70 p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-[var(--ink-soft)]">
                        Leadership team
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          patchDivision(entry.kind, (d) => ({
                            ...d,
                            leadership: [
                              ...d.leadership,
                              { id: uid('ldr'), staffId: '', designation: DESIGNATIONS[0] },
                            ],
                          }))
                        }
                        className="text-sm font-medium text-[var(--teal)]"
                      >
                        + Member
                      </button>
                    </div>
                    {selected.leadership.length === 0 ? (
                      <p className="mt-2 text-xs text-[var(--ink-soft)]">
                        No members yet. Add a head of section, coordinator, or supervisor.
                      </p>
                    ) : null}
                    <div className="mt-2 space-y-2">
                      {selected.leadership.map((member) => (
                        <div
                          key={member.id}
                          className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
                        >
                          <Field label="Member">
                            <TextSelect
                              value={member.staffId}
                              onChange={(e) =>
                                patchMember(entry.kind, member.id, { staffId: e.target.value })
                              }
                            >
                              <option value="">Select staff</option>
                              {MOCK_STAFF.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name} · {s.role}
                                </option>
                              ))}
                            </TextSelect>
                          </Field>
                          <Field label="Designation">
                            <TextSelect
                              value={member.designation}
                              onChange={(e) =>
                                patchMember(entry.kind, member.id, {
                                  designation: e.target.value,
                                })
                              }
                            >
                              {DESIGNATIONS.map((d) => (
                                <option key={d} value={d}>
                                  {d}
                                </option>
                              ))}
                            </TextSelect>
                          </Field>
                          <button
                            type="button"
                            onClick={() =>
                              patchDivision(entry.kind, (d) => ({
                                ...d,
                                leadership: d.leadership.filter((m) => m.id !== member.id),
                              }))
                            }
                            className="pb-2.5 text-sm text-[var(--danger)]"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}
            </section>
          )
        })}
      </div>
    </div>
  )
}
