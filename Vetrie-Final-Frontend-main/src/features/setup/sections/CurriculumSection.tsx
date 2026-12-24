import { useMemo, useState } from 'react'
import { ChevronDown, FileSpreadsheet, GripVertical, Plus, Trash2, UserPlus } from 'lucide-react'
import toast from 'react-hot-toast'
import { Button, PageLoader } from '@/components/ui'
import { cn } from '@/utils/cn'
import {
  useBellSchedules,
  useCatalogList,
  useCurrentYear,
  useDepartments,
  useDivisions,
  useGrades,
  useStaffOptions,
  useSubjects,
} from '../hooks/useSetupData'
import { ChipToggleGroup, Field, NativeSelect, Panel, PrerequisiteNotice, SectionErrorState, StaffSelect, StepIntro, TextInput } from '../components/fields'
import { CustomFieldsRenderer } from '../components/CustomFieldsRenderer'
import { BulkImportModal, type BulkColumnDef } from '../components/BulkImportModal'
import { QuickCreateStaffDialog } from '../components/QuickCreateStaffDialog'
import { useDraft, useSaveRunner, useSectionController } from '../components/sectionControllerHooks'
import { isTemp, syncCollection, tempId } from '../utils/setupUtils'
import type { Department, Division, PaperComponent, Subject, SubjectRequirementType } from '../types'

interface CurriculumEntry {
  key: string
  label: string
  lessonsPerWeek: number
  isGrouped: boolean
  subjectCount: number
}

const DEFAULT_OPTION_GROUPS = ['Second Language', 'Third Language', 'Electives']

function buildGradeCurriculumEntries(gradeId: string, subjects: Subject[]): CurriculumEntry[] {
  const linked = subjects.filter((s) => s.gradeIds.includes(gradeId))
  const entries: CurriculumEntry[] = []
  const optionalGroups = new Map<string, { groupName: string; subjects: Subject[]; lessons: number[] }>()

  for (const s of linked) {
    const lpw = s.gradeLessons?.[gradeId] ?? s.lessonsPerWeek ?? 0
    const groupName = (s.optionGroup ?? '').trim()
    if (s.requirementType === 'optional' && groupName) {
      const key = groupName.toLowerCase()
      const existing = optionalGroups.get(key) ?? { groupName, subjects: [], lessons: [] }
      existing.subjects.push(s)
      existing.lessons.push(lpw)
      optionalGroups.set(key, existing)
    } else {
      entries.push({
        key: s.id,
        label: s.requirementType === 'optional' ? `${s.name} (Optional)` : s.name,
        lessonsPerWeek: lpw,
        isGrouped: false,
        subjectCount: 1,
      })
    }
  }

  for (const [key, grp] of optionalGroups.entries()) {
    const bucketLessons = grp.lessons.length > 0 ? Math.max(...grp.lessons) : 0
    entries.push({
      key: `grp:${key}`,
      label: `${grp.groupName} [${grp.subjects.map((x) => x.name).join(', ')}]`,
      lessonsPerWeek: bucketLessons,
      isGrouped: true,
      subjectCount: grp.subjects.length,
    })
  }

  return entries
}

interface CurriculumDraft {
  departments: Department[]
  subjects: Subject[]
}

const SUBJECT_IMPORT_COLUMNS: BulkColumnDef[] = [
  { key: 'department', label: 'Department' },
  { key: 'name', label: 'Subject Name', required: true },
  { key: 'code', label: 'Unique Code', required: true },
  { key: 'linkedGrades', label: 'Linked Grades', required: true },
  { key: 'lessonsPerWeek', label: 'Lessons/Week', required: true },
  { key: 'paperComponents', label: 'Paper Components' },
]

const SUBJECT_SAMPLE_CSV = `Department,Subject Name,Unique Code,Linked Grades,Lessons/Week,Paper Components
English,Primary English,PYENG,Grade 1|Grade 2|Grade 3|Grade 4|Grade 5,6,
Mathematics,Middle Mathematics,MSMTH,Grade 6|Grade 7|Grade 8,6,
Sciences,Physics,SSPHY,Grade 9|Grade 10,5,Paper 2|Paper 4|Paper 6`

interface ImportedSubjectRow {
  departmentName: string
  name: string
  code: string
  gradeIds: string[]
  divisionId: string
  syllabus: string
  lessonsPerWeek: number
  papers: PaperComponent[]
}

export function CurriculumSection() {
  const departmentsQ = useDepartments()
  const subjectsQ = useSubjects()
  const { data: divisionsData = [] } = useDivisions()
  const { data: grades = [] } = useGrades()
  const { data: staff = [] } = useStaffOptions()
  const { data: schedules = [] } = useBellSchedules()
  const { year } = useCurrentYear()
  const departmentPresets = useCatalogList('departmentPresets')
  const templates = useCatalogList('subjectTemplates')
  const paperTemplates = useCatalogList('paperTemplates')
  const syllabusOptions = useCatalogList('syllabuses')

  const divisions = useMemo(() => [...divisionsData].sort((a, b) => a.order - b.order), [divisionsData])
  const [targetDivisions, setTargetDivisions] = useState<string[]>([])
  const [expanded, setExpanded] = useState<string | null>(null)
  const [customDeptName, setCustomDeptName] = useState('')
  const [dragSubId, setDragSubId] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [quickStaffTarget, setQuickStaffTarget] = useState<
    { type: 'hod'; deptId: string } | { type: 'lead'; subjectId: string } | null
  >(null)

  const source = useMemo<CurriculumDraft | undefined>(
    () =>
      departmentsQ.data && subjectsQ.data
        ? {
            departments: departmentsQ.data,
            subjects: [...subjectsQ.data].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
          }
        : undefined,
    [departmentsQ.data, subjectsQ.data],
  )
  const { draft, setDraft, dirty, reload, discard } = useDraft(source, 'curriculum')
  const run = useSaveRunner(reload)

  useSectionController(
    () =>
      run(async () => {
        if (!draft || !source) return
        const codeCount = new Map<string, number>()
        draft.subjects.forEach((s) => {
          const c = s.code.trim().toUpperCase()
          if (c) codeCount.set(c, (codeCount.get(c) ?? 0) + 1)
        })
        const dupCodes = [...codeCount.entries()].filter(([, n]) => n > 1).map(([c]) => c)
        if (dupCodes.length) {
          throw new Error(`Subject codes must be unique: ${dupCodes.join(', ')}`)
        }
        const deptIds = await syncCollection('departments', source.departments, draft.departments, (d) => ({
          id: d.id,
          name: d.name,
          hodId: d.hodId ?? '',
          active: d.active,
        }))
        const orderedSubjects = draft.subjects.map((s, idx) => ({ ...s, order: idx }))
        await syncCollection('subjects', source.subjects, orderedSubjects, (s) => ({
          id: s.id,
          templateId: s.templateId ?? '',
          code: s.code.trim().toUpperCase(),
          name: s.name.trim(),
          divisionId: s.divisionId,
          departmentId: deptIds.get(s.departmentId) ?? s.departmentId,
          syllabus: s.syllabus,
          requirementType: s.requirementType === 'optional' ? 'optional' : 'compulsory',
          optionGroup: s.requirementType === 'optional' ? (s.optionGroup ?? '').trim() : '',
          lessonsPerWeek: s.lessonsPerWeek,
          gradeLessons: s.gradeLessons ?? {},
          order: s.order ?? 0,
          leadId: s.leadId ?? '',
          gradeIds: s.gradeIds,
          papers: s.papers.map((p) => ({ ...p, id: isTemp(p.id) ? '' : p.id })),
          customFields: s.customFields ?? {},
        }))
      }, 'Curriculum saved'),
    dirty,
    draft,
    discard,
  )

  const capacity = useMemo(() => {
    const schedule = schedules.find((s) => !s.divisionId && s.academicYearId === year?.id) ?? schedules[0]
    const days = (year?.weekends ?? [false, false, false, false, false, true, true]).filter((w) => !w).length
    return schedule ? schedule.lessonsPerDay * days : 0
  }, [schedules, year])

  const draftSubjects = draft?.subjects

  const gradeCurriculum = useMemo(() => {
    const subjectsList = draftSubjects ?? []
    const map = new Map<string, { entries: CurriculumEntry[]; totalLessons: number; linkedCount: number }>()
    grades.forEach((g) => {
      const linkedCount = subjectsList.filter((s) => s.gradeIds.includes(g.id)).length
      const entries = buildGradeCurriculumEntries(g.id, subjectsList)
      const totalLessons = entries.reduce((sum, e) => sum + e.lessonsPerWeek, 0)
      map.set(g.id, { entries, totalLessons, linkedCount })
    })
    return map
  }, [grades, draftSubjects])

  const optionGroupSuggestions = useMemo(() => {
    const existing = (draftSubjects ?? [])
      .map((s) => (s.optionGroup ?? '').trim())
      .filter(Boolean)
    return [...new Set([...DEFAULT_OPTION_GROUPS, ...existing])]
  }, [draftSubjects])

  if (departmentsQ.isError || subjectsQ.isError) {
    return (
      <SectionErrorState
        title="Could not load curriculum"
        error={departmentsQ.error ?? subjectsQ.error}
        isRetrying={departmentsQ.isFetching || subjectsQ.isFetching}
        onRetry={() => {
          void departmentsQ.refetch()
          void subjectsQ.refetch()
        }}
      />
    )
  }

  if (!draft) return <PageLoader />

  const deptByName = new Map(draft.departments.map((d) => [d.name.toLowerCase(), d]))
  const codes = new Map<string, number>()
  draft.subjects.forEach((s) => codes.set(s.code.trim().toUpperCase(), (codes.get(s.code.trim().toUpperCase()) ?? 0) + 1))

  const patchSubject = (id: string, p: Partial<Subject>) =>
    setDraft((d) => ({ ...d, subjects: d.subjects.map((s) => (s.id === id ? { ...s, ...p } : s)) }))

  const toggleDepartment = (name: string) => {
    const existing = deptByName.get(name.toLowerCase())
    if (existing) {
      setDraft((d) => ({
        departments: d.departments.filter((x) => x.id !== existing.id),
        subjects: d.subjects.filter((s) => s.departmentId !== existing.id),
      }))
    } else {
      setDraft((d) => ({ ...d, departments: [...d.departments, { id: tempId('dept'), name, active: true }] }))
    }
  }

  const addCustomDept = () => {
    const name = customDeptName.trim()
    if (!name || deptByName.has(name.toLowerCase())) return
    setDraft((d) => ({ ...d, departments: [...d.departments, { id: tempId('dept'), name, active: true }] }))
    setCustomDeptName('')
  }

  const targets = targetDivisions.length ? divisions.filter((d) => targetDivisions.includes(d.id)) : divisions

  const subjectFor = (division: Division, base: { name: string; code: string; department: string; lessonsPerWeek: number; templateId?: string }): Subject => {
    const departmentId = base.department ? deptByName.get(base.department.toLowerCase())?.id ?? '' : ''
    const hod = staff.find((s) => s.department === base.department && /hod|head/i.test(s.designation))
    const divGrades = grades.filter((g) => g.divisionId === division.id).map((g) => g.id)
    const gradeLessons = Object.fromEntries(divGrades.map((gid) => [gid, base.lessonsPerWeek]))
    return {
      id: tempId('sub'),
      templateId: base.templateId,
      name: base.name,
      code: `${division.code}${base.code}`.toUpperCase(),
      divisionId: division.id,
      departmentId,
      syllabus: division.syllabuses[0] ?? '',
      requirementType: 'compulsory',
      optionGroup: '',
      lessonsPerWeek: base.lessonsPerWeek,
      gradeLessons,
      order: draft.subjects.length,
      leadId: hod?.id ?? '',
      gradeIds: divGrades,
      papers: [],
      customFields: {},
    }
  }

  const addFromTemplate = (templateId: string) => {
    const t = templates.find((x) => x.id === templateId)
    if (!t) return
    const meta = (t.meta ?? {}) as { department?: string; lessonsPerWeek?: number }
    const fresh = targets
      .filter((div) => !draft.subjects.some((s) => s.templateId === t.id && s.divisionId === div.id))
      .map((div) =>
        subjectFor(div, {
          name: t.label,
          code: t.code ?? t.label.slice(0, 3),
          department: meta.department ?? '',
          lessonsPerWeek: meta.lessonsPerWeek ?? 1,
          templateId: t.id,
        }),
      )
    if (meta.department && !deptByName.has(meta.department.toLowerCase())) {
      const dept: Department = { id: tempId('dept'), name: meta.department, active: true }
      fresh.forEach((s) => (s.departmentId = dept.id))
      setDraft((d) => ({ departments: [...d.departments, dept], subjects: [...d.subjects, ...fresh] }))
    } else {
      setDraft((d) => ({ ...d, subjects: [...d.subjects, ...fresh] }))
    }
  }

  const addCustom = () => {
    const fresh = targets.map((div) =>
      subjectFor(div, { name: 'New subject', code: `SUB${draft.subjects.length + 1}`, department: '', lessonsPerWeek: 4 }),
    )
    setDraft((d) => ({ ...d, subjects: [...d.subjects, ...fresh] }))
    if (fresh[0]) setExpanded(fresh[0].id)
  }

  const reorderSubject = (targetId: string) => {
    if (!dragSubId || dragSubId === targetId) return
    setDraft((d) => {
      const list = [...d.subjects]
      const fromIdx = list.findIndex((s) => s.id === dragSubId)
      const toIdx = list.findIndex((s) => s.id === targetId)
      if (fromIdx < 0 || toIdx < 0) return d
      const [moved] = list.splice(fromIdx, 1)
      list.splice(toIdx, 0, moved)
      return { ...d, subjects: list.map((s, idx) => ({ ...s, order: idx })) }
    })
    setDragSubId(null)
  }

  return (
    <div className="space-y-6">
      <StepIntro
        eyebrow="Step 5 · Curriculum Builder"
        title="Departments, subjects & curriculum"
        description="Support both Division → Department → Subject and Division → Subject hierarchies. Drag-and-drop to reorder subjects, assign unique codes and paper components per grade, and track total weekly lessons per grade."
      />

      {divisions.length === 0 ? (
        <PrerequisiteNotice
          title="No school divisions configured yet"
          description="Add divisions in Step 1 so subjects can be organized under divisions and departments."
          stepId="profile"
          actionLabel="Go to Step 1: Divisions"
        />
      ) : grades.length === 0 && (
        <PrerequisiteNotice
          title="No years/grades configured yet"
          description="Add years and sections in Step 3 so you can link subjects and weekly lessons to each grade."
          stepId="structure"
          actionLabel="Go to Step 3: Structure"
        />
      )}

      <Panel title="Departments & HODs" description="Toggle departments or add custom ones, then assign a Head of Department (HOD). Pre-Primary / Primary subjects can also sit directly under the Division with a Subject Lead.">
        <ChipToggleGroup
          options={[...new Set([...departmentPresets.map((p) => p.label), ...draft.departments.map((d) => d.name)])].map((n) => ({ value: n, label: n }))}
          selected={draft.departments.map((d) => d.name)}
          onChange={(next) => {
            const current = draft.departments.map((d) => d.name)
            const toggled = next.find((n) => !current.includes(n)) ?? current.find((n) => !next.includes(n))
            if (toggled) toggleDepartment(toggled)
          }}
        />
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Add custom department" className="w-60">
            <TextInput
              value={customDeptName}
              onChange={(e) => setCustomDeptName(e.target.value)}
              placeholder="e.g. Computer Science"
            />
          </Field>
          <Button size="sm" variant="outline" onClick={addCustomDept} disabled={!customDeptName.trim()}>
            <Plus className="mr-1 h-4 w-4" /> Add Department
          </Button>
        </div>

        {draft.departments.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {draft.departments.map((d) => (
              <div key={d.id} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{d.name} · HOD</span>
                  <button
                    type="button"
                    onClick={() => setQuickStaffTarget({ type: 'hod', deptId: d.id })}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-secondary)] hover:underline"
                  >
                    <UserPlus className="h-3 w-3" /> Add
                  </button>
                </div>
                <StaffSelect
                  staff={staff}
                  value={d.hodId}
                  onChange={(hodId) =>
                    setDraft((x) => ({
                      ...x,
                      departments: x.departments.map((y) => (y.id === d.id ? { ...y, hodId } : y)),
                    }))
                  }
                />
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel
        title="Add or import subjects"
        actions={
          <Button size="sm" variant="outline" onClick={() => setImportOpen(true)} disabled={!divisions.length}>
            <FileSpreadsheet className="mr-1.5 h-4 w-4" /> Import CSV / Excel
          </Button>
        }
      >
        <Field label="Target divisions" hint="Each division gets its own copy prefixed with the division code (e.g. PYENG, MSENG, SSENG).">
          <ChipToggleGroup
            options={divisions.map((d) => ({ value: d.id, label: d.name }))}
            selected={targetDivisions.length ? targetDivisions : divisions.map((d) => d.id)}
            onChange={setTargetDivisions}
            minOne
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <NativeSelect
            className="w-64"
            value=""
            placeholder="Add from template…"
            onChange={(e) => e.target.value && addFromTemplate(e.target.value)}
            options={templates
              .filter((t) => {
                const dep = String((t.meta as { department?: string } | undefined)?.department ?? '')
                return !dep || deptByName.has(dep.toLowerCase()) || departmentPresets.every((p) => p.label !== dep)
              })
              .map((t) => ({ value: t.id, label: `${t.label} (${t.code ?? ''})` }))}
          />
          <Button variant="outline" onClick={addCustom} disabled={!divisions.length}>
            <Plus className="h-4 w-4" /> Custom subject
          </Button>
        </div>
      </Panel>

      {divisions.map((division) => {
        const subjects = draft.subjects.filter((s) => s.divisionId === division.id)
        const divGrades = grades.filter((g) => g.divisionId === division.id).sort((a, b) => a.order - b.order)
        return (
          <Panel key={division.id} title={division.name} description={`${subjects.length} subject(s) · drag rows to reorder`}>
            {subjects.length === 0 && <p className="text-sm text-[var(--color-muted)]">No subjects yet.</p>}
            {subjects.map((s) => {
              const open = expanded === s.id
              const duplicate = (codes.get(s.code.trim().toUpperCase()) ?? 0) > 1
              const deptName = draft.departments.find((d) => d.id === s.departmentId)?.name
              return (
                <div
                  key={s.id}
                  draggable
                  onDragStart={() => setDragSubId(s.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => reorderSubject(s.id)}
                  className={cn(
                    'rounded-xl border transition-colors',
                    duplicate ? 'border-[var(--color-danger)]' : 'border-[var(--color-border)]',
                  )}
                >
                  <div className="flex items-center gap-2 px-3 py-2.5">
                    <span className="cursor-grab text-[var(--color-muted)]" title="Drag to reorder">
                      <GripVertical className="h-4 w-4" />
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpanded(open ? null : s.id)}
                      className="flex flex-1 items-center justify-between gap-3 text-left"
                    >
                      <span>
                        <span className="font-medium">{s.name}</span>{' '}
                        <span className={cn('text-xs', duplicate ? 'text-[var(--color-danger)]' : 'text-[var(--color-muted)]')}>
                          {s.code} · {s.lessonsPerWeek}/wk · {deptName ? `Dept: ${deptName}` : 'Direct under Division'}
                          {s.requirementType === 'optional' && ` · Optional${s.optionGroup?.trim() ? ` (${s.optionGroup.trim()})` : ''}`}
                          {s.papers.length > 0 && ` · ${s.papers.length} paper(s)`}
                        </span>
                      </span>
                      <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
                    </button>
                  </div>
                  {open && (
                    <div className="space-y-4 border-t border-[var(--color-border)] p-4">
                      <div className="grid gap-3 sm:grid-cols-3">
                        <Field label="Subject Name">
                          <TextInput value={s.name} onChange={(e) => patchSubject(s.id, { name: e.target.value })} />
                        </Field>
                        <Field label="Unique Code" hint={duplicate ? 'Code must be unique across school.' : undefined}>
                          <TextInput value={s.code} onChange={(e) => patchSubject(s.id, { code: e.target.value.toUpperCase() })} />
                        </Field>
                        <Field label="Default Lessons / Week">
                          <TextInput
                            type="number"
                            min={0}
                            value={s.lessonsPerWeek}
                            onChange={(e) => {
                              const nextVal = Number(e.target.value) || 0
                              patchSubject(s.id, { lessonsPerWeek: nextVal })
                            }}
                          />
                        </Field>
                        <Field label="Department" hint="Leave empty for Division → Subject hierarchy.">
                          <NativeSelect
                            value={s.departmentId}
                            placeholder="Directly under division"
                            onChange={(e) => patchSubject(s.id, { departmentId: e.target.value })}
                            options={draft.departments.map((d) => ({ value: d.id, label: d.name }))}
                          />
                        </Field>
                        <Field label="Syllabus">
                          <NativeSelect
                            value={s.syllabus}
                            onChange={(e) => patchSubject(s.id, { syllabus: e.target.value })}
                            options={(division.syllabuses.length ? division.syllabuses : syllabusOptions.map((o) => o.label)).map((o) => ({ value: o, label: o }))}
                          />
                        </Field>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium">Subject Lead</span>
                            <button
                              type="button"
                              onClick={() => setQuickStaffTarget({ type: 'lead', subjectId: s.id })}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-secondary)] hover:underline"
                            >
                              <UserPlus className="h-3 w-3" /> Add
                            </button>
                          </div>
                          <StaffSelect staff={staff} value={s.leadId} onChange={(leadId) => patchSubject(s.id, { leadId })} />
                        </div>
                        <Field label="Requirement">
                          <NativeSelect
                            value={s.requirementType === 'optional' ? 'optional' : 'compulsory'}
                            onChange={(e) => {
                              const nextType = e.target.value as SubjectRequirementType
                              patchSubject(s.id, {
                                requirementType: nextType,
                                optionGroup: nextType === 'optional' ? (s.optionGroup ?? '') : '',
                              })
                            }}
                            options={[
                              { value: 'compulsory', label: 'Compulsory' },
                              { value: 'optional', label: 'Optional' },
                            ]}
                          />
                        </Field>
                        {s.requirementType === 'optional' && (
                          <Field
                            label="Option Group"
                            hint="Optional subjects sharing a group count once per week in a grade."
                          >
                            <div className="space-y-1.5">
                              <TextInput
                                list="curriculum-option-groups"
                                value={s.optionGroup ?? ''}
                                placeholder="e.g. Second Language"
                                onChange={(e) => patchSubject(s.id, { optionGroup: e.target.value })}
                              />
                              <div className="flex flex-wrap gap-1">
                                {optionGroupSuggestions.map((preset) => {
                                  const active = (s.optionGroup ?? '').trim().toLowerCase() === preset.toLowerCase()
                                  return (
                                    <button
                                      key={preset}
                                      type="button"
                                      onClick={() => patchSubject(s.id, { optionGroup: preset })}
                                      className={cn(
                                        'rounded-md border px-2 py-0.5 text-[11px] transition-colors',
                                        active
                                          ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/15 font-medium text-[var(--color-foreground)]'
                                          : 'border-[var(--color-border)] text-[var(--color-muted)] hover:border-[var(--color-primary)]/50',
                                      )}
                                    >
                                      {preset}
                                    </button>
                                  )
                                })}
                              </div>
                            </div>
                          </Field>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Field label="Linked Years / Grades & Lessons per Week per Year">
                          <ChipToggleGroup
                            options={divGrades.map((g) => ({ value: g.id, label: g.name }))}
                            selected={s.gradeIds}
                            onChange={(gradeIds) => patchSubject(s.id, { gradeIds })}
                          />
                        </Field>
                        {s.gradeIds.length > 0 && (
                          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4 pt-1">
                            {divGrades
                              .filter((g) => s.gradeIds.includes(g.id))
                              .map((g) => {
                                const val = s.gradeLessons?.[g.id] ?? s.lessonsPerWeek
                                return (
                                  <div
                                    key={g.id}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)]/60 px-2.5 py-1.5"
                                  >
                                    <span className="text-xs font-medium">{g.name}</span>
                                    <input
                                      type="number"
                                      min={0}
                                      value={val}
                                      onChange={(e) =>
                                        patchSubject(s.id, {
                                          gradeLessons: { ...(s.gradeLessons ?? {}), [g.id]: Number(e.target.value) || 0 },
                                        })
                                      }
                                      className="h-7 w-16 rounded border border-[var(--color-input)] bg-[var(--color-card)] px-2 text-xs text-right tabular-nums"
                                      aria-label={`Lessons per week for ${g.name}`}
                                    />
                                  </div>
                                )
                              })}
                          </div>
                        )}
                      </div>

                      <div className="space-y-2 rounded-xl border border-dashed border-[var(--color-border)] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-medium">Subject Paper Components (e.g. IGCSE Paper 2, Paper 4, Paper 6)</p>
                          <div className="flex gap-2">
                            {paperTemplates.length > 0 && (
                              <NativeSelect
                                className="h-8 w-48 text-xs"
                                value=""
                                placeholder="Apply paper preset…"
                                onChange={(e) => {
                                  const t = paperTemplates.find((p) => p.id === e.target.value)
                                  const papers = ((t?.meta as { papers?: Array<{ code: string; name: string }> } | undefined)?.papers ?? []).map(
                                    (p): PaperComponent => ({ id: tempId('pap'), code: p.code, name: p.name, gradeIds: [...s.gradeIds] }),
                                  )
                                  if (papers.length) patchSubject(s.id, { papers })
                                }}
                                options={paperTemplates.map((p) => ({ value: p.id, label: p.label }))}
                              />
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                patchSubject(s.id, {
                                  papers: [...s.papers, { id: tempId('pap'), code: `Paper ${s.papers.length + 1}`, name: '', gradeIds: [...s.gradeIds] }],
                                })
                              }
                            >
                              <Plus className="h-4 w-4" /> Paper
                            </Button>
                          </div>
                        </div>
                        {s.papers.map((p) => (
                          <div key={p.id} className="space-y-2 rounded-lg border border-[var(--color-border)]/70 p-2.5">
                            <div className="grid gap-2 sm:grid-cols-[0.6fr_1.4fr_auto] sm:items-end">
                              <TextInput
                                value={p.code}
                                placeholder="Paper 2"
                                onChange={(e) =>
                                  patchSubject(s.id, {
                                    papers: s.papers.map((x) => (x.id === p.id ? { ...x, code: e.target.value } : x)),
                                  })
                                }
                              />
                              <TextInput
                                value={p.name}
                                placeholder="Paper description (e.g. Extended Theory)"
                                onChange={(e) =>
                                  patchSubject(s.id, {
                                    papers: s.papers.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)),
                                  })
                                }
                              />
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label="Remove paper"
                                onClick={() => patchSubject(s.id, { papers: s.papers.filter((x) => x.id !== p.id) })}
                              >
                                <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                              </Button>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] text-[var(--color-muted)]">Applies to grades:</span>
                              <ChipToggleGroup
                                options={divGrades
                                  .filter((g) => s.gradeIds.includes(g.id))
                                  .map((g) => ({ value: g.id, label: g.name }))}
                                selected={p.gradeIds}
                                onChange={(gradeIds) =>
                                  patchSubject(s.id, {
                                    papers: s.papers.map((x) => (x.id === p.id ? { ...x, gradeIds } : x)),
                                  })
                                }
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      <CustomFieldsRenderer entity="subject" values={s.customFields} onChange={(customFields) => patchSubject(s.id, { customFields })} />
                      <div className="flex justify-end">
                        <Button size="sm" variant="ghost" onClick={() => setDraft((d) => ({ ...d, subjects: d.subjects.filter((x) => x.id !== s.id) }))}>
                          <Trash2 className="h-4 w-4 text-[var(--color-danger)]" /> Remove subject
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </Panel>
        )
      })}

      <Panel
        title="Curriculum Map — Total Weekly Lessons per Grade"
        description={capacity ? `Timetable weekly capacity: ${capacity} lessons/week.` : 'Set the Bell Schedule in Step 7 to compare against weekly capacity.'}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[var(--color-muted)]">
                <th className="py-2 pr-4">Year / Grade</th>
                <th className="py-2 pr-4">Subjects</th>
                <th className="py-2">Total Weekly Lessons</th>
              </tr>
            </thead>
            <tbody>
              {grades.map((g) => {
                const summary = gradeCurriculum.get(g.id) ?? { entries: [], totalLessons: 0, linkedCount: 0 }
                const total = summary.totalLessons
                const tone = !capacity
                  ? ''
                  : total === capacity
                    ? 'text-[var(--color-success)]'
                    : total < capacity
                      ? 'text-[var(--color-warning)]'
                      : 'text-[var(--color-danger)]'
                return (
                  <tr key={g.id} className="border-t border-[var(--color-border)] align-top">
                    <td className="py-2.5 pr-4 font-medium">{g.name}</td>
                    <td className="py-2.5 pr-4">
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-[var(--color-muted)]">
                          {summary.entries.length} curriculum slot group(s)
                          {summary.linkedCount !== summary.entries.length && ` (${summary.linkedCount} linked subjects)`}
                        </p>
                        {summary.entries.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {summary.entries.map((entry) => (
                              <span
                                key={entry.key}
                                className={cn(
                                  'inline-flex items-center rounded-md border px-2 py-0.5 text-xs',
                                  entry.isGrouped
                                    ? 'border-[var(--color-primary)]/40 bg-[var(--color-primary)]/10 font-medium'
                                    : 'border-[var(--color-border)] bg-[var(--color-background)]/60',
                                )}
                              >
                                {entry.label} — {entry.lessonsPerWeek} lessons/week
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className={cn('py-2.5 font-semibold tabular-nums whitespace-nowrap', tone)}>
                      {total} lessons/week
                      {capacity ? ` / ${capacity}` : ''}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <datalist id="curriculum-option-groups">
          {optionGroupSuggestions.map((grp) => (
            <option key={grp} value={grp} />
          ))}
        </datalist>
      </Panel>

      <BulkImportModal<ImportedSubjectRow>
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Bulk Import Departments & Subjects"
        description="Upload CSV/Excel rows with Department, Subject Name, Unique Code, Linked Grades (pipe or semicolon separated), Lessons/Week, and optional Paper Components."
        templateFilename="curriculum-template.csv"
        sampleCsvContent={SUBJECT_SAMPLE_CSV}
        columns={SUBJECT_IMPORT_COLUMNS}
        validateRow={(raw) => {
          const errors: string[] = []
          const name = raw.name.trim()
          const code = raw.code.trim().toUpperCase()
          const lpw = Number(raw.lessonsPerWeek.trim())
          if (!name) errors.push('Subject Name is required')
          if (!code) errors.push('Unique Code is required')
          if (Number.isNaN(lpw) || lpw <= 0) errors.push('Lessons/Week must be > 0')

          const tokens = raw.linkedGrades
            .split(/[;|]/)
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean)
          const matchedGrades = grades.filter((g) => tokens.includes(g.name.toLowerCase()))
          if (!tokens.length || !matchedGrades.length) {
            errors.push(`No matching grades found for "${raw.linkedGrades}"`)
          }
          const divisionId = matchedGrades[0]?.divisionId ?? divisions[0]?.id ?? ''
          const div = divisions.find((d) => d.id === divisionId)
          const papers: PaperComponent[] = raw.paperComponents
            .split(/[;|]/)
            .map((p) => p.trim())
            .filter(Boolean)
            .map((p) => ({ id: tempId('pap'), code: p, name: p, gradeIds: matchedGrades.map((g) => g.id) }))

          return {
            errors,
            parsed:
              errors.length === 0
                ? {
                    departmentName: raw.department.trim(),
                    name,
                    code,
                    gradeIds: matchedGrades.map((g) => g.id),
                    divisionId,
                    syllabus: div?.syllabuses[0] ?? 'CBSE',
                    lessonsPerWeek: lpw,
                    papers,
                  }
                : undefined,
          }
        }}
        onImport={(rows) => {
          setDraft((prev) => {
            const nextDepts = [...prev.departments]
            const nextSubjects = [...prev.subjects]
            for (const r of rows) {
              let deptId = ''
              if (r.departmentName) {
                let dept = nextDepts.find((d) => d.name.toLowerCase() === r.departmentName.toLowerCase())
                if (!dept) {
                  dept = { id: tempId('dept'), name: r.departmentName, active: true }
                  nextDepts.push(dept)
                }
                deptId = dept.id
              }
              const gradeLessons = Object.fromEntries(r.gradeIds.map((gid) => [gid, r.lessonsPerWeek]))
              const existingIdx = nextSubjects.findIndex((s) => s.code.toUpperCase() === r.code)
              const subObj: Subject = {
                id: existingIdx >= 0 ? nextSubjects[existingIdx].id : tempId('sub'),
                name: r.name,
                code: r.code,
                divisionId: r.divisionId,
                departmentId: deptId,
                syllabus: r.syllabus,
                requirementType: 'compulsory',
                optionGroup: '',
                lessonsPerWeek: r.lessonsPerWeek,
                gradeLessons,
                order: existingIdx >= 0 ? nextSubjects[existingIdx].order : nextSubjects.length,
                gradeIds: r.gradeIds,
                papers: r.papers,
                customFields: {},
              }
              if (existingIdx >= 0) nextSubjects[existingIdx] = subObj
              else nextSubjects.push(subObj)
            }
            return { departments: nextDepts, subjects: nextSubjects }
          })
          toast.success(`Imported ${rows.length} subject(s)`)
        }}
      />

      <QuickCreateStaffDialog
        open={quickStaffTarget !== null}
        onOpenChange={(open) => !open && setQuickStaffTarget(null)}
        defaultDesignation={quickStaffTarget?.type === 'hod' ? 'Head of Department' : 'Subject Lead'}
        onCreated={(staffId) => {
          if (!quickStaffTarget) return
          if (quickStaffTarget.type === 'hod') {
            setDraft((x) => ({
              ...x,
              departments: x.departments.map((y) => (y.id === quickStaffTarget.deptId ? { ...y, hodId: staffId } : y)),
            }))
          } else {
            patchSubject(quickStaffTarget.subjectId, { leadId: staffId })
          }
        }}
      />
    </div>
  )
}
