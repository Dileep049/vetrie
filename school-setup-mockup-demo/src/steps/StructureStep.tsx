import { HEAD_TITLES, MOCK_STAFF, type HeadTitle } from '../mock/catalog'
import { Field, TextInput, TextSelect } from '../components/Field'
import {
  hasLowerSchool,
  hasUpperSchool,
  isValidCapacityCombo,
  sectionShortName,
  uid,
  useSetup,
  type CapacityMode,
  type Division,
} from '../state/SetupContext'

const HEAD_ROLES = new Set(['Principal', 'Deputy Principal', 'Vice Principal', 'Coordinator'])
const YEAR_COORDINATOR_ROLES = new Set(['Coordinator', 'Teacher', 'HOD'])

export function StructureStep() {
  const { state, setState } = useSetup()
  const showHead = hasLowerSchool(state)
  const showCoordinator = hasUpperSchool(state)

  const updateDivisions = (updater: (divs: Division[]) => Division[]) => {
    setState((prev) => ({ ...prev, divisions: updater(prev.divisions) }))
  }

  const patchDivision = (dIndex: number, fn: (d: Division) => Division) => {
    updateDivisions((divs) => divs.map((d, i) => (i === dIndex ? fn(d) : d)))
  }

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">
        Academic structure
      </p>
      <h2 className="font-display mt-2 text-4xl font-semibold tracking-tight">
        Year groups & sections
      </h2>
      <p className="mt-3 max-w-xl text-[var(--ink-soft)]">
        Year groups come from the divisions you included. Add sections, set capacity, and
        assign class teachers. Pre-Primary and Primary share one head. Middle and Senior
        share one coordinator.
      </p>

      {showHead || showCoordinator ? (
        <div className="mt-6 grid gap-4 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] backdrop-blur sm:grid-cols-2">
          {showHead ? (
            <>
              <Field label="Head title">
                <TextSelect
                  value={state.lowerHead.title}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      lowerHead: {
                        ...prev.lowerHead,
                        title: e.target.value as HeadTitle,
                      },
                    }))
                  }
                >
                  {HEAD_TITLES.map((title) => (
                    <option key={title} value={title}>
                      {title}
                    </option>
                  ))}
                </TextSelect>
              </Field>
              <Field label="Head for Pre-Primary and Primary">
                <TextSelect
                  value={state.lowerHead.staffId}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      lowerHead: { ...prev.lowerHead, staffId: e.target.value },
                    }))
                  }
                >
                  {MOCK_STAFF.filter((s) => HEAD_ROLES.has(s.role)).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {s.role}
                    </option>
                  ))}
                </TextSelect>
              </Field>
            </>
          ) : null}
          {showCoordinator ? (
            <Field label="Coordinator for Middle and Senior">
              <TextSelect
                value={state.upperCoordinatorId}
                onChange={(e) =>
                  setState((prev) => ({ ...prev, upperCoordinatorId: e.target.value }))
                }
              >
                {MOCK_STAFF.filter((s) => s.role === 'Coordinator').map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </TextSelect>
            </Field>
          ) : null}
        </div>
      ) : null}

      <div className="mt-6 space-y-5">
        {state.divisions.map((div, dIndex) => (
          <section
            key={div.id}
            className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] backdrop-blur"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-2xl font-semibold">{div.name}</h3>
              <div className="flex flex-wrap gap-1.5">
                {div.syllabuses.map((syl) => (
                  <span
                    key={syl}
                    className="rounded-full bg-[var(--teal-mist)] px-3 py-1 text-xs font-semibold text-[var(--teal-deep)]"
                  >
                    {syl}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-4">
              {div.grades.map((grade, gIndex) => (
                <div
                  key={grade.id}
                  className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-white/80 p-4"
                >
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <p className="text-sm font-medium text-[var(--ink-soft)]">Year group</p>
                      <p className="mt-2 font-display text-lg font-semibold">{grade.name}</p>
                    </div>
                    <Field label="Capacity mode">
                      <TextSelect
                        value={grade.capacityMode}
                        onChange={(e) =>
                          patchDivision(dIndex, (d) => ({
                            ...d,
                            grades: d.grades.map((g, gi) =>
                              gi === gIndex
                                ? {
                                    ...g,
                                    capacityMode: e.target.value as CapacityMode,
                                  }
                                : g,
                            ),
                          }))
                        }
                      >
                        <option value="fixed">Fixed</option>
                        <option value="dynamic">Dynamic</option>
                      </TextSelect>
                    </Field>
                    <Field label="Capacity">
                      <TextInput
                        type="number"
                        min={1}
                        value={grade.capacity}
                        onChange={(e) =>
                          patchDivision(dIndex, (d) => ({
                            ...d,
                            grades: d.grades.map((g, gi) =>
                              gi === gIndex
                                ? { ...g, capacity: Number(e.target.value) || 0 }
                                : g,
                            ),
                          }))
                        }
                      />
                    </Field>
                    <Field label="Year coordinator">
                      <TextSelect
                        value={grade.coordinatorId}
                        onChange={(e) =>
                          patchDivision(dIndex, (d) => ({
                            ...d,
                            grades: d.grades.map((g, gi) =>
                              gi === gIndex ? { ...g, coordinatorId: e.target.value } : g,
                            ),
                          }))
                        }
                      >
                        <option value="">Unassigned</option>
                        {MOCK_STAFF.filter((s) => YEAR_COORDINATOR_ROLES.has(s.role)).map(
                          (s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} · {s.role}
                            </option>
                          ),
                        )}
                      </TextSelect>
                    </Field>
                  </div>

                  <div className="mt-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-[var(--ink-soft)]">Sections</p>
                      <button
                        type="button"
                        onClick={() =>
                          patchDivision(dIndex, (d) => ({
                            ...d,
                            grades: d.grades.map((g, gi) =>
                              gi === gIndex
                                ? {
                                    ...g,
                                    sections: [
                                      ...g.sections,
                                      {
                                        id: uid('sec'),
                                        name: sectionShortName(g.name, g.sections.length),
                                        capacityMode: g.capacityMode,
                                        capacity: g.capacity,
                                        classTeacherIds: [],
                                      },
                                    ],
                                  }
                                : g,
                            ),
                          }))
                        }
                        className="text-sm font-medium text-[var(--teal)]"
                      >
                        + Section
                      </button>
                    </div>

                    {grade.sections.map((section, sIndex) => {
                      const invalid = !isValidCapacityCombo(
                        grade.capacityMode,
                        section.capacityMode,
                      )
                      return (
                        <div
                          key={section.id}
                          className={`grid gap-3 rounded-lg border p-3 sm:grid-cols-2 lg:grid-cols-4 ${
                            invalid
                              ? 'border-[var(--danger)] bg-red-50/70'
                              : 'border-[var(--line)] bg-[var(--paper)]/60'
                          }`}
                        >
                          <Field label="Section">
                            <TextInput
                              value={section.name}
                              onChange={(e) =>
                                patchDivision(dIndex, (d) => ({
                                  ...d,
                                  grades: d.grades.map((g, gi) =>
                                    gi === gIndex
                                      ? {
                                          ...g,
                                          sections: g.sections.map((s, si) =>
                                            si === sIndex ? { ...s, name: e.target.value } : s,
                                          ),
                                        }
                                      : g,
                                  ),
                                }))
                              }
                            />
                          </Field>
                          <Field label="Section capacity">
                            <TextSelect
                              value={section.capacityMode}
                              onChange={(e) =>
                                patchDivision(dIndex, (d) => ({
                                  ...d,
                                  grades: d.grades.map((g, gi) =>
                                    gi === gIndex
                                      ? {
                                          ...g,
                                          sections: g.sections.map((s, si) =>
                                            si === sIndex
                                              ? {
                                                  ...s,
                                                  capacityMode: e.target.value as CapacityMode,
                                                }
                                              : s,
                                          ),
                                        }
                                      : g,
                                  ),
                                }))
                              }
                            >
                              <option value="fixed">Fixed</option>
                              <option value="dynamic">Dynamic</option>
                            </TextSelect>
                          </Field>
                          <Field label="Seats">
                            <TextInput
                              type="number"
                              min={1}
                              value={section.capacity}
                              onChange={(e) =>
                                patchDivision(dIndex, (d) => ({
                                  ...d,
                                  grades: d.grades.map((g, gi) =>
                                    gi === gIndex
                                      ? {
                                          ...g,
                                          sections: g.sections.map((s, si) =>
                                            si === sIndex
                                              ? {
                                                  ...s,
                                                  capacity: Number(e.target.value) || 0,
                                                }
                                              : s,
                                          ),
                                        }
                                      : g,
                                  ),
                                }))
                              }
                            />
                          </Field>
                          <Field label="Class teacher">
                            <TextSelect
                              value={section.classTeacherIds[0] ?? ''}
                              onChange={(e) =>
                                patchDivision(dIndex, (d) => ({
                                  ...d,
                                  grades: d.grades.map((g, gi) =>
                                    gi === gIndex
                                      ? {
                                          ...g,
                                          sections: g.sections.map((s, si) =>
                                            si === sIndex
                                              ? {
                                                  ...s,
                                                  classTeacherIds: e.target.value
                                                    ? [e.target.value]
                                                    : [],
                                                }
                                              : s,
                                          ),
                                        }
                                      : g,
                                  ),
                                }))
                              }
                            >
                              <option value="">Unassigned</option>
                              {MOCK_STAFF.filter((s) => s.role === 'Teacher').map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))}
                            </TextSelect>
                          </Field>
                          <div className="sm:col-span-2 lg:col-span-4 flex items-center justify-between gap-3">
                            {invalid ? (
                              <p className="text-xs font-medium text-[var(--danger)]">
                                Invalid combo: Dynamic grade cannot use a Fixed section.
                              </p>
                            ) : (
                              <span />
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                patchDivision(dIndex, (d) => ({
                                  ...d,
                                  grades: d.grades.map((g, gi) =>
                                    gi === gIndex
                                      ? {
                                          ...g,
                                          sections: g.sections.filter((_, si) => si !== sIndex),
                                        }
                                      : g,
                                  ),
                                }))
                              }
                              className="text-xs font-medium text-[var(--danger)]"
                            >
                              Remove section
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
