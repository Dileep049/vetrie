import { useMemo, useState } from 'react'
import {
  DEPARTMENTS,
  IGCSE_SCIENCE_PAPERS,
  MOCK_STAFF,
  SUBJECT_TEMPLATES,
} from '../mock/catalog'
import { Field, TextInput, TextSelect } from '../components/Field'
import { SyllabusChips } from '../components/SyllabusChips'
import {
  defaultLeadFor,
  divisionCodePrefix,
  lessonsPerWeekCapacity,
  staffById,
  subjectFromTemplate,
  uid,
  useSetup,
  workingDays,
  type CurriculumSubject,
  type Division,
  type PaperComponent,
} from '../state/SetupContext'

const NO_DEPT = ''

function prefixedCode(division: Division, base: string) {
  const prefix = divisionCodePrefix(division.kind)
  const code = base.trim().toUpperCase()
  return code.startsWith(prefix) ? code : `${prefix}${code}`
}

export function CurriculumStep() {
  const { state, setState } = useSetup()
  const capacity = lessonsPerWeekCapacity(state)
  const days = workingDays(state)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [targetDivisionIds, setTargetDivisionIds] = useState<string[]>(() =>
    state.divisions.map((d) => d.id),
  )
  const [showCustom, setShowCustom] = useState(false)
  const [custom, setCustom] = useState({
    name: '',
    code: '',
    department: NO_DEPT,
    lessonsPerWeek: 3,
  })

  const selectedDeptNames = DEPARTMENTS.filter((d) =>
    state.selectedDepartmentIds.includes(d.id),
  ).map((d) => d.name)
  const targets = state.divisions.filter((d) => targetDivisionIds.includes(d.id))

  const availableTemplates = SUBJECT_TEMPLATES.filter(
    (t) => t.department === NO_DEPT || selectedDeptNames.includes(t.department),
  )

  const codeCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const s of state.subjects) {
      const key = s.code.trim().toUpperCase()
      if (key) map.set(key, (map.get(key) ?? 0) + 1)
    }
    return map
  }, [state.subjects])

  const paperCount = state.subjects.reduce((n, s) => n + s.papers.length, 0)

  const patchSubject = (id: string, patch: Partial<CurriculumSubject>) =>
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => {
        if (s.id !== id) return s
        const next = { ...s, ...patch }
        if (patch.gradeIds) {
          next.papers = next.papers.map((p) => ({
            ...p,
            gradeIds: p.gradeIds.filter((g) => next.gradeIds.includes(g)),
          }))
        }
        return next
      }),
    }))

  const addSubjects = (additions: CurriculumSubject[]) => {
    setState((prev) => {
      const existing = new Set(prev.subjects.map((s) => s.code.toUpperCase()))
      const fresh = additions.filter((s) => !existing.has(s.code.toUpperCase()))
      if (fresh.length === 0) return prev
      return { ...prev, subjects: [...prev.subjects, ...fresh] }
    })
    if (additions[0]) setExpandedId(additions[0].id)
  }

  const addFromTemplate = (templateId: string) =>
    addSubjects(
      targets
        .map((div) => subjectFromTemplate(templateId, div))
        .filter((s): s is CurriculumSubject => s !== null),
    )

  const addCustomSubject = () => {
    const name = custom.name.trim()
    if (!name || !custom.code.trim()) return
    addSubjects(
      targets.map((div) => ({
        id: uid('cs'),
        templateId: `custom-${uid('tpl')}`,
        name,
        code: prefixedCode(div, custom.code),
        department: custom.department,
        divisionId: div.id,
        syllabus: div.syllabuses[0] ?? '',
        lessonsPerWeek: Math.max(1, custom.lessonsPerWeek || 1),
        leadId: defaultLeadFor(custom.department),
        gradeIds: div.grades.map((g) => g.id),
        papers: [],
      })),
    )
    setCustom({ name: '', code: '', department: custom.department, lessonsPerWeek: 3 })
    setShowCustom(false)
  }

  const removeSubject = (subjectId: string) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s.id !== subjectId),
      workload: prev.workload.filter((w) => w.subjectId !== subjectId),
    }))
    if (expandedId === subjectId) setExpandedId(null)
  }

  const toggleDepartment = (id: string) => {
    setState((prev) => {
      const dept = DEPARTMENTS.find((d) => d.id === id)
      if (!dept) return prev
      if (prev.selectedDepartmentIds.includes(id)) {
        const subjects = prev.subjects.filter((s) => s.department !== dept.name)
        return {
          ...prev,
          selectedDepartmentIds: prev.selectedDepartmentIds.filter((d) => d !== id),
          subjects,
          workload: prev.workload.filter((w) => subjects.some((s) => s.id === w.subjectId)),
        }
      }
      return { ...prev, selectedDepartmentIds: [...prev.selectedDepartmentIds, id] }
    })
  }

  const setDivisionSyllabuses = (divisionId: string, syllabuses: string[]) =>
    setState((prev) => ({
      ...prev,
      divisions: prev.divisions.map((d) => (d.id === divisionId ? { ...d, syllabuses } : d)),
      subjects: prev.subjects.map((s) =>
        s.divisionId === divisionId && !syllabuses.includes(s.syllabus)
          ? { ...s, syllabus: syllabuses[0] ?? '' }
          : s,
      ),
    }))

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">
        Curriculum
      </p>
      <h2 className="font-display mt-2 text-4xl font-semibold tracking-tight">
        Curriculum structure
      </h2>
      <p className="mt-3 max-w-xl text-[var(--ink-soft)]">
        Link divisions to syllabuses, build subjects under departments or directly under a
        division, set weekly lessons, and add paper components. Weekly totals per grade
        are checked against the school week.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric label="Divisions" value={state.divisions.length} />
        <Metric label="Subjects" value={state.subjects.length} />
        <Metric label="Week capacity" value={capacity} hint={`${state.timetable.lessonsPerDay}X${days}`} />
        <Metric label="Paper components" value={paperCount} />
      </div>

      <Panel title="Syllabus & divisions" subtitle="Each division can follow one or more syllabuses.">
        <div className="space-y-3">
          {state.divisions.map((div) => (
            <div
              key={div.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--line)] bg-white/70 p-3"
            >
              <div>
                <p className="font-display text-lg font-semibold">{div.name}</p>
                <p className="text-xs text-[var(--ink-soft)]">
                  Code prefix {divisionCodePrefix(div.kind)} ·{' '}
                  {div.grades.map((g) => g.name).join(', ')}
                </p>
              </div>
              <SyllabusChips
                value={div.syllabuses}
                onChange={(next) => setDivisionSyllabuses(div.id, next)}
              />
            </div>
          ))}
        </div>
      </Panel>

      <Panel
        title="Departments"
        subtitle="Turning a department off removes its subjects. Primary subjects can also sit directly under a division."
      >
        <div className="flex flex-wrap gap-2">
          {DEPARTMENTS.map((dept) => {
            const on = state.selectedDepartmentIds.includes(dept.id)
            const hod = MOCK_STAFF.find((s) => s.role === 'HOD' && s.department === dept.name)
            return (
              <button
                key={dept.id}
                type="button"
                onClick={() => toggleDepartment(dept.id)}
                className={`rounded-[var(--radius-sm)] border px-3 py-2 text-left text-sm transition ${
                  on
                    ? 'border-[var(--teal)]/50 bg-[var(--teal-mist)]/50'
                    : 'border-[var(--line)] bg-white/70 text-[var(--ink-soft)]'
                }`}
              >
                <span className="font-semibold text-[var(--ink)]">{dept.name}</span>
                <span className="block text-xs text-[var(--ink-soft)]">
                  {on ? 'On' : 'Off'} · {hod ? `HOD ${hod.name}` : 'No HOD'}
                </span>
              </button>
            )
          })}
        </div>
      </Panel>

      <Panel
        title="Add subjects"
        subtitle="Pick target divisions, then add from the catalog. One subject is created per division with a level-prefixed code (e.g. PYENG, MSENG, SSENG)."
        action={
          <button
            type="button"
            onClick={() => setShowCustom((v) => !v)}
            className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium"
          >
            {showCustom ? 'Cancel custom' : 'Custom subject'}
          </button>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[var(--ink-soft)]">Add to:</span>
          {state.divisions.map((div) => {
            const on = targetDivisionIds.includes(div.id)
            return (
              <button
                key={div.id}
                type="button"
                onClick={() =>
                  setTargetDivisionIds((ids) =>
                    on ? ids.filter((id) => id !== div.id) : [...ids, div.id],
                  )
                }
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  on
                    ? 'bg-[var(--ink)] text-white'
                    : 'border border-[var(--line)] bg-white text-[var(--ink-soft)]'
                }`}
              >
                {div.name}
              </button>
            )
          })}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {availableTemplates.map((t) => {
            const allAdded =
              targets.length > 0 &&
              targets.every((div) =>
                state.subjects.some(
                  (s) => s.divisionId === div.id && s.templateId === t.id,
                ),
              )
            return (
              <button
                key={t.id}
                type="button"
                disabled={allAdded || targets.length === 0}
                onClick={() => addFromTemplate(t.id)}
                className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-white px-3 py-2 text-left text-sm transition hover:border-[var(--teal)] disabled:cursor-not-allowed disabled:bg-[var(--paper)] disabled:opacity-50"
              >
                <span className="font-semibold text-[var(--ink)]">{t.code}</span>
                <span className="mx-1.5 text-[var(--ink-soft)]">·</span>
                <span className="text-[var(--ink-soft)]">{t.name}</span>
                <span className="mt-0.5 block text-xs text-[var(--ink-soft)]/80">
                  {t.department || 'No department'} · {t.lessonsPerWeek}/wk
                </span>
              </button>
            )
          })}
        </div>

        {showCustom ? (
          <div className="mt-5 grid gap-3 rounded-[var(--radius-sm)] border border-dashed border-[var(--line)] bg-white/80 p-4 sm:grid-cols-2 lg:grid-cols-5">
            <Field label="Name">
              <TextInput
                value={custom.name}
                placeholder="e.g. Computer Science"
                onChange={(e) => setCustom((c) => ({ ...c, name: e.target.value }))}
              />
            </Field>
            <Field label="Base code" hint="Division prefix is added.">
              <TextInput
                value={custom.code}
                placeholder="e.g. CSC"
                onChange={(e) => setCustom((c) => ({ ...c, code: e.target.value.toUpperCase() }))}
              />
            </Field>
            <Field label="Department">
              <TextSelect
                value={custom.department}
                onChange={(e) => setCustom((c) => ({ ...c, department: e.target.value }))}
              >
                <option value={NO_DEPT}>None (under division)</option>
                {selectedDeptNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </TextSelect>
            </Field>
            <Field label="Lessons / week">
              <TextInput
                type="number"
                min={1}
                value={custom.lessonsPerWeek}
                onChange={(e) =>
                  setCustom((c) => ({ ...c, lessonsPerWeek: Number(e.target.value) || 1 }))
                }
              />
            </Field>
            <div className="flex items-end">
              <button
                type="button"
                onClick={addCustomSubject}
                disabled={!custom.name.trim() || !custom.code.trim() || targets.length === 0}
                className="w-full rounded-[var(--radius-sm)] bg-[var(--ink)] px-3 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                Create
              </button>
            </div>
          </div>
        ) : null}
      </Panel>

      <section className="mt-6 space-y-6">
        <p className="text-sm font-semibold text-[var(--ink)]">Configured subjects</p>
        {state.subjects.length === 0 ? (
          <div className="rounded-[var(--radius)] border border-dashed border-[var(--line)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--ink-soft)]">
            No subjects yet. Add from the catalog above.
          </div>
        ) : null}
        {state.divisions.map((div) => {
          const divSubjects = state.subjects.filter((s) => s.divisionId === div.id)
          if (divSubjects.length === 0) return null
          const groups = [
            ...selectedDeptNames,
            ...divSubjects
              .map((s) => s.department)
              .filter((d) => d !== NO_DEPT && !selectedDeptNames.includes(d)),
            NO_DEPT,
          ]
            .filter((d, i, all) => all.indexOf(d) === i)
            .map((dept) => ({ dept, subjects: divSubjects.filter((s) => s.department === dept) }))
            .filter((g) => g.subjects.length > 0)
          return (
            <div key={div.id}>
              <div className="mb-2 flex items-center gap-2">
                <h3 className="font-display text-2xl font-semibold">{div.name}</h3>
                <span className="rounded-full bg-[var(--teal-mist)] px-2.5 py-0.5 text-xs font-semibold text-[var(--teal-deep)]">
                  {divSubjects.length}
                </span>
              </div>
              <div className="space-y-4">
                {groups.map((group) => (
                  <div key={group.dept || 'none'}>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--ink-soft)]">
                      {group.dept || 'Directly under division'}
                    </p>
                    <div className="space-y-2">
                      {group.subjects.map((subject) => (
                        <SubjectCard
                          key={subject.id}
                          subject={subject}
                          division={div}
                          divisions={state.divisions}
                          departments={selectedDeptNames}
                          open={expandedId === subject.id}
                          dupCode={(codeCounts.get(subject.code.trim().toUpperCase()) ?? 0) > 1}
                          onToggle={() =>
                            setExpandedId(expandedId === subject.id ? null : subject.id)
                          }
                          onPatch={(patch) => patchSubject(subject.id, patch)}
                          onRemove={() => removeSubject(subject.id)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </section>

      <Panel
        title="Curriculum map"
        subtitle={`Weekly lessons per grade compared with the school week of ${capacity} lessons (${state.timetable.lessonsPerDay} × ${days}).`}
      >
        <div className="space-y-6">
          {state.divisions.map((div) => {
            const divSubjects = state.subjects.filter((s) => s.divisionId === div.id)
            return (
              <div key={div.id}>
                <p className="mb-2 font-display text-lg font-semibold">{div.name}</p>
                <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--line)] bg-white/90">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-[var(--ink)] text-white">
                      <tr>
                        <th className="px-3 py-2 font-medium">Grade</th>
                        {divSubjects.map((s) => (
                          <th key={s.id} className="px-3 py-2 text-center font-medium" title={s.name}>
                            {s.code}
                          </th>
                        ))}
                        <th className="px-3 py-2 text-center font-medium">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {div.grades.map((grade) => {
                        const total = divSubjects.reduce(
                          (sum, s) => sum + (s.gradeIds.includes(grade.id) ? s.lessonsPerWeek : 0),
                          0,
                        )
                        const tone =
                          total === capacity
                            ? 'bg-emerald-100 text-emerald-800'
                            : total > capacity
                              ? 'bg-red-100 text-[var(--danger)]'
                              : 'bg-amber-100 text-amber-800'
                        return (
                          <tr key={grade.id} className="border-t border-[var(--line)]">
                            <td className="px-3 py-2 font-medium">{grade.name}</td>
                            {divSubjects.map((s) => (
                              <td key={s.id} className="px-3 py-2 text-center text-[var(--ink-soft)]">
                                {s.gradeIds.includes(grade.id) ? s.lessonsPerWeek : '—'}
                              </td>
                            ))}
                            <td className="px-3 py-2 text-center">
                              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}>
                                {total}/{capacity}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })}
        </div>
        <p className="mt-3 text-xs text-[var(--ink-soft)]">
          Green matches the school week, amber is under, red is over. Totals feed staff
          workload calculations.
        </p>
      </Panel>
    </div>
  )
}

function SubjectCard({
  subject,
  division,
  divisions,
  departments,
  open,
  dupCode,
  onToggle,
  onPatch,
  onRemove,
}: {
  subject: CurriculumSubject
  division: Division
  divisions: Division[]
  departments: string[]
  open: boolean
  dupCode: boolean
  onToggle: () => void
  onPatch: (patch: Partial<CurriculumSubject>) => void
  onRemove: () => void
}) {
  const lead = staffById(subject.leadId)
  const noGrades = subject.gradeIds.length === 0
  const leadOptions = MOCK_STAFF.filter(
    (s) =>
      ['HOD', 'Teacher', 'Coordinator'].includes(s.role) &&
      (!subject.department || !s.department || s.department === subject.department),
  )
  const subjectGrades = division.grades.filter((g) => subject.gradeIds.includes(g.id))

  const patchPaper = (id: string, patch: Partial<PaperComponent>) =>
    onPatch({ papers: subject.papers.map((p) => (p.id === id ? { ...p, ...patch } : p)) })

  const addIgcsePapers = () => {
    const igcseGrades = subjectGrades.filter((g) => ['Grade 9', 'Grade 10'].includes(g.name))
    const gradeIds = (igcseGrades.length ? igcseGrades : subjectGrades).map((g) => g.id)
    const existing = new Set(subject.papers.map((p) => p.code))
    onPatch({
      papers: [
        ...subject.papers,
        ...IGCSE_SCIENCE_PAPERS.filter((p) => !existing.has(p.code)).map((p) => ({
          id: uid('ppr'),
          code: p.code,
          name: p.name,
          gradeIds,
        })),
      ],
    })
  }

  return (
    <article
      className={`rounded-[var(--radius)] border bg-[var(--surface)] shadow-[var(--shadow)] backdrop-blur ${
        noGrades || dupCode ? 'border-[var(--warn)]/50' : 'border-[var(--line)]'
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
      >
        <span className="flex h-9 min-w-[3.5rem] shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--ink)] px-2 text-xs font-bold text-white">
          {subject.code || '—'}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-[var(--ink)]">{subject.name}</span>
          <span className="mt-0.5 block text-xs text-[var(--ink-soft)]">
            {subject.lessonsPerWeek}/wk · {subject.syllabus || 'No syllabus'} · Lead{' '}
            {lead?.name ?? 'Unassigned'} · {subject.gradeIds.length} grades
            {subject.papers.length ? ` · ${subject.papers.length} papers` : ''}
          </span>
        </span>
        <span className="text-sm text-[var(--ink-soft)]">{open ? 'Hide' : 'Edit'}</span>
      </button>

      {open ? (
        <div className="space-y-4 border-t border-[var(--line)] px-4 py-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Subject">
              <TextInput value={subject.name} onChange={(e) => onPatch({ name: e.target.value })} />
            </Field>
            <Field
              label="Code"
              hint={
                dupCode
                  ? 'Code is used by another subject.'
                  : division.kind === 'senior'
                    ? 'Grades 9–12: match the board subject code.'
                    : undefined
              }
            >
              <TextInput
                value={subject.code}
                onChange={(e) => onPatch({ code: e.target.value.toUpperCase() })}
              />
            </Field>
            <Field label="Division">
              <TextSelect
                value={subject.divisionId}
                onChange={(e) => {
                  const next = divisions.find((d) => d.id === e.target.value)
                  if (!next) return
                  onPatch({
                    divisionId: next.id,
                    syllabus: next.syllabuses[0] ?? '',
                    gradeIds: next.grades.map((g) => g.id),
                    papers: [],
                  })
                }}
              >
                {divisions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </TextSelect>
            </Field>
            <Field label="Syllabus">
              <TextSelect
                value={subject.syllabus}
                onChange={(e) => onPatch({ syllabus: e.target.value })}
              >
                {division.syllabuses.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </TextSelect>
            </Field>
            <Field label="Department">
              <TextSelect
                value={subject.department}
                onChange={(e) => onPatch({ department: e.target.value })}
              >
                <option value={NO_DEPT}>None (under division)</option>
                {[...new Set([...departments, subject.department].filter(Boolean))].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </TextSelect>
            </Field>
            <Field label="Lessons / week">
              <TextInput
                type="number"
                min={1}
                value={subject.lessonsPerWeek}
                onChange={(e) => onPatch({ lessonsPerWeek: Number(e.target.value) || 1 })}
              />
            </Field>
            <Field label="Subject lead / HOD">
              <TextSelect value={subject.leadId} onChange={(e) => onPatch({ leadId: e.target.value })}>
                <option value="">Unassigned</option>
                {leadOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </option>
                ))}
              </TextSelect>
            </Field>
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-[var(--ink-soft)]">
                Years / grades
                {noGrades ? (
                  <span className="ml-2 text-[var(--warn)]">Map at least one grade</span>
                ) : null}
              </p>
              <div className="flex gap-3 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => onPatch({ gradeIds: division.grades.map((g) => g.id) })}
                  className="text-[var(--teal)]"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => onPatch({ gradeIds: [] })}
                  className="text-[var(--ink-soft)]"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {division.grades.map((g) => {
                const on = subject.gradeIds.includes(g.id)
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() =>
                      onPatch({
                        gradeIds: on
                          ? subject.gradeIds.filter((id) => id !== g.id)
                          : [...subject.gradeIds, g.id],
                      })
                    }
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      on
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border border-[var(--line)] bg-white text-[var(--ink-soft)]'
                    }`}
                  >
                    {g.name}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-white/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[var(--ink-soft)]">Paper components</p>
              <div className="flex gap-3 text-sm font-medium">
                {division.kind === 'senior' ? (
                  <button type="button" onClick={addIgcsePapers} className="text-[var(--teal)]">
                    + IGCSE Science (P2, P4, P6)
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() =>
                    onPatch({
                      papers: [
                        ...subject.papers,
                        {
                          id: uid('ppr'),
                          code: `P${subject.papers.length + 1}`,
                          name: '',
                          gradeIds: subject.gradeIds,
                        },
                      ],
                    })
                  }
                  className="text-[var(--teal)]"
                >
                  + Paper
                </button>
              </div>
            </div>
            {subject.papers.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--ink-soft)]">
                No paper components. Add them for board grades where the subject is examined
                in separate papers.
              </p>
            ) : null}
            <div className="mt-2 space-y-2">
              {subject.papers.map((paper) => (
                <div
                  key={paper.id}
                  className="grid gap-2 rounded-md border border-[var(--line)] bg-[var(--paper)]/60 p-2.5 sm:grid-cols-[0.6fr_1.4fr_auto] sm:items-end"
                >
                  <Field label="Code">
                    <TextInput
                      value={paper.code}
                      onChange={(e) => patchPaper(paper.id, { code: e.target.value.toUpperCase() })}
                    />
                  </Field>
                  <Field label="Name">
                    <TextInput
                      value={paper.name}
                      placeholder="e.g. Theory (Extended)"
                      onChange={(e) => patchPaper(paper.id, { name: e.target.value })}
                    />
                  </Field>
                  <button
                    type="button"
                    onClick={() =>
                      onPatch({ papers: subject.papers.filter((p) => p.id !== paper.id) })
                    }
                    className="pb-2.5 text-sm text-[var(--danger)]"
                  >
                    Remove
                  </button>
                  <div className="flex flex-wrap gap-1.5 sm:col-span-3">
                    {subjectGrades.map((g) => {
                      const on = paper.gradeIds.includes(g.id)
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() =>
                            patchPaper(paper.id, {
                              gradeIds: on
                                ? paper.gradeIds.filter((id) => id !== g.id)
                                : [...paper.gradeIds, g.id],
                            })
                          }
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            on
                              ? 'bg-[var(--teal)] text-white'
                              : 'border border-[var(--line)] bg-white text-[var(--ink-soft)]'
                          }`}
                        >
                          {g.name}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button type="button" onClick={onRemove} className="text-sm text-[var(--danger)]">
              Remove subject
            </button>
          </div>
        </div>
      ) : null}
    </article>
  )
}

function Panel({
  title,
  subtitle,
  action,
  children,
}: {
  title: string
  subtitle?: string
  action?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="mt-6 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow)] backdrop-blur">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[var(--ink)]">{title}</p>
          {subtitle ? <p className="mt-1 text-sm text-[var(--ink-soft)]">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

function Metric({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-white/80 px-3 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-[var(--ink-soft)]">{label}</p>
      <p className="font-display mt-1 text-2xl font-semibold text-[var(--ink)]">
        {value}
        {hint ? (
          <span className="ml-1.5 text-sm font-medium text-[var(--ink-soft)]">[{hint}]</span>
        ) : null}
      </p>
    </div>
  )
}
