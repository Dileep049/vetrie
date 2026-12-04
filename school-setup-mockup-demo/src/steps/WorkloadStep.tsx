import { DEPARTMENTS, MOCK_STAFF } from '../mock/catalog'
import { Field, TextInput, TextSelect } from '../components/Field'
import {
  calcTotalLessons,
  countSections,
  staffById,
  useSetup,
} from '../state/SetupContext'

export function WorkloadStep() {
  const { state, setState, syncWorkload } = useSetup()
  const sections = countSections(state)

  const groupOf = (subject: (typeof state.subjects)[number]) =>
    subject.department ||
    `${state.divisions.find((d) => d.id === subject.divisionId)?.name ?? 'Division'} (no department)`

  const departmentNames = [
    ...DEPARTMENTS.map((dept) => dept.name).filter((name) =>
      state.subjects.some((subject) => subject.department === name),
    ),
    ...state.subjects
      .map(groupOf)
      .filter((name) => !DEPARTMENTS.some((dept) => dept.name === name))
      .filter((name, index, all) => all.indexOf(name) === index),
  ]

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">
        Staff workload
      </p>
      <h2 className="font-display mt-2 text-4xl font-semibold tracking-tight">
        Hours & teachers by HOD
      </h2>
      <p className="mt-3 max-w-xl text-[var(--ink-soft)]">
        Each head of department sets weekly subject hours and assigns the teacher. Total
        lessons = sections × hours. HOD approval still comes before principal sign-off.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-white/80 px-4 py-2 text-sm">
          Sections in structure:{' '}
          <strong className="text-[var(--teal-deep)]">{sections}</strong>
        </div>
        <button
          type="button"
          onClick={syncWorkload}
          className="rounded-[var(--radius-sm)] bg-[var(--ink)] px-4 py-2 text-sm font-medium text-white"
        >
          Refresh assignments
        </button>
      </div>

      <div className="mt-6 space-y-6">
        {state.workload.length === 0 ? (
          <div className="rounded-[var(--radius)] border border-dashed border-[var(--line)] bg-[var(--surface)] p-6 text-sm text-[var(--ink-soft)]">
            No workload rows yet. Click Refresh assignments or go Next from Curriculum.
          </div>
        ) : null}

        {departmentNames.map((department) => {
          const hod = MOCK_STAFF.find(
            (member) => member.role === 'HOD' && member.department === department,
          )
          const rows = state.workload.filter((row) => {
            const subject = state.subjects.find((item) => item.id === row.subjectId)
            return subject ? groupOf(subject) === department : false
          })
          if (rows.length === 0) return null
          return (
            <section key={department} className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-2xl font-semibold">{department}</h3>
                <p className="text-sm text-[var(--ink-soft)]">
                  HOD: {hod?.name ?? 'No HOD on file'}
                </p>
              </div>
              {rows.map((row) => {
                const subject = state.subjects.find((item) => item.id === row.subjectId)
                if (!subject) return null
                const total = calcTotalLessons(sections, subject.lessonsPerWeek)
                const teacher = staffById(row.teacherId)
                return (
                  <article
                    key={row.subjectId}
                    className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] backdrop-blur"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h4 className="font-display text-xl font-semibold">
                          {subject.code} · {subject.name}
                        </h4>
                        <p className="mt-1 text-sm text-[var(--ink-soft)]">
                          {subject.lessonsPerWeek} hours/week × {sections} sections ={' '}
                          <strong>{total}</strong> total lessons
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <Field label="Subject hours / week">
                        <TextInput
                          type="number"
                          min={1}
                          value={subject.lessonsPerWeek}
                          onChange={(e) => {
                            const lessonsPerWeek = Number(e.target.value)
                            setState((prev) => ({
                              ...prev,
                              subjects: prev.subjects.map((item) =>
                                item.id === subject.id
                                  ? {
                                      ...item,
                                      lessonsPerWeek: Number.isFinite(lessonsPerWeek)
                                        ? lessonsPerWeek
                                        : 0,
                                    }
                                  : item,
                              ),
                            }))
                          }}
                        />
                      </Field>
                      <Field label="Assigned teacher">
                        <TextSelect
                          value={row.teacherId}
                          onChange={(e) =>
                            setState((prev) => ({
                              ...prev,
                              workload: prev.workload.map((item) =>
                                item.subjectId === row.subjectId
                                  ? { ...item, teacherId: e.target.value }
                                  : item,
                              ),
                            }))
                          }
                        >
                          {MOCK_STAFF.filter(
                            (member) =>
                              member.role === 'Teacher' ||
                              member.role === 'HOD' ||
                              member.role === 'Coordinator',
                          ).map((member) => (
                            <option key={member.id} value={member.id}>
                              {member.name}
                              {member.role === 'HOD' ? ' · HOD' : ''}
                            </option>
                          ))}
                        </TextSelect>
                      </Field>
                      <div className="flex flex-col justify-end gap-2 sm:col-span-2">
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={row.hodApproved}
                            onChange={(e) =>
                              setState((prev) => ({
                                ...prev,
                                workload: prev.workload.map((item) =>
                                  item.subjectId === row.subjectId
                                    ? { ...item, hodApproved: e.target.checked }
                                    : item,
                                ),
                              }))
                            }
                          />
                          HOD approved
                        </label>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={row.principalApproved}
                            disabled={!row.hodApproved}
                            onChange={(e) =>
                              setState((prev) => ({
                                ...prev,
                                workload: prev.workload.map((item) =>
                                  item.subjectId === row.subjectId
                                    ? { ...item, principalApproved: e.target.checked }
                                    : item,
                                ),
                              }))
                            }
                          />
                          Principal / deputy signed off
                        </label>
                      </div>
                    </div>
                    <p className="mt-3 text-xs text-[var(--ink-soft)]/80">
                      Teacher: {teacher?.name ?? '—'} · Assigned by {hod?.name ?? 'the HOD'}.
                    </p>
                  </article>
                )
              })}
            </section>
          )
        })}
      </div>
    </div>
  )
}
