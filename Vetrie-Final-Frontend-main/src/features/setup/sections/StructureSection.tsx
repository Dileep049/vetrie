import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { FileSpreadsheet, GripVertical, Plus, Trash2, UserPlus, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { Button, PageLoader } from '@/components/ui'
import { cn } from '@/utils/cn'
import {
  setupKeys,
  useCatalog,
  useCatalogList,
  useCurrentYear,
  useDivisions,
  useGrades,
  useProfile,
  useStaffOptions,
} from '../hooks/useSetupData'
import { resourceService, setupService } from '../services/setupService'
import { Field, NativeSelect, Panel, PrerequisiteNotice, SectionErrorState, StaffSelect, StepIntro, TextInput } from '../components/fields'
import { CustomFieldsRenderer } from '../components/CustomFieldsRenderer'
import { BulkImportModal, type BulkColumnDef } from '../components/BulkImportModal'
import { QuickCreateStaffDialog } from '../components/QuickCreateStaffDialog'
import { useDraft, useSaveRunner, useSectionController } from '../components/sectionControllerHooks'
import { isTemp, sectionShortName, staffName, syncCollection, tempId } from '../utils/setupUtils'
import { gradesForKind } from '../utils/divisionUtils'
import type { CapacityMode, CatalogItem, Division, Grade, Section } from '../types'

interface StructureDraft {
  lowerHead: { staffId?: string; title?: string }
  upperCoordinatorId: string
  grades: Grade[]
}

const LOWER_KINDS = new Set(['pre-primary', 'primary'])
const UPPER_KINDS = new Set(['middle', 'senior'])

function makeSection(gradeName: string, index: number, mode: CapacityMode = 'fixed'): Section {
  return {
    id: tempId('sec'),
    name: sectionShortName(gradeName, index),
    capacityMode: mode,
    capacity: mode === 'fixed' ? 30 : undefined,
    classTeacherIds: [],
    customFields: {},
  }
}

function hasUnlimitedSection(sections: Section[]): boolean {
  return sections.some((s) => s.capacityMode !== 'fixed')
}

function calculateSectionSeatSum(sections: Section[]): number {
  return sections.reduce((sum, s) => sum + (Number(s.capacity) || 0), 0)
}

function syncGradeCapacityFromSections(grade: Grade): Grade {
  if (grade.sections.length === 0) {
    return grade.capacityMode === 'dynamic' ? { ...grade, capacity: undefined } : grade
  }
  if (grade.capacityMode === 'dynamic' || hasUnlimitedSection(grade.sections)) {
    return { ...grade, capacity: undefined }
  }
  return { ...grade, capacity: calculateSectionSeatSum(grade.sections) }
}

function makeGrade(name: string, divisionId: string, order: number): Grade {
  return syncGradeCapacityFromSections({
    id: tempId('grd'),
    name,
    gradeLabel: name,
    academicYear: '',
    divisionId,
    capacityMode: 'fixed',
    capacity: 30,
    coordinatorId: '',
    order,
    sections: [makeSection(name, 0)],
    status: 'active',
    customFields: {},
  })
}

const STRUCTURE_IMPORT_COLUMNS: BulkColumnDef[] = [
  { key: 'division', label: 'Division', required: true },
  { key: 'grade', label: 'Year/Grade', required: true },
  { key: 'section', label: 'Section', required: true },
  { key: 'seatType', label: 'Seat Type' },
  { key: 'seatCount', label: 'Seat Count' },
  { key: 'classTeachers', label: 'Class Teachers' },
]

const STRUCTURE_SAMPLE_CSV = `Division,Year/Grade,Section,Seat Type,Seat Count,Class Teachers
Primary,Grade 1,1A,Fixed,30,
Primary,Grade 1,1B,Fixed,30,
Middle School,Grade 6,6A,Fixed,35,
Senior School,Grade 11,11A,Dynamic,,`

interface ImportedStructureRow {
  divisionId: string
  divisionName: string
  gradeName: string
  sectionName: string
  seatType: CapacityMode
  seatCount?: number
  teacherIds: string[]
}

export function StructureSection() {
  const profileQ = useProfile()
  const divisionsQ = useDivisions()
  const gradesQ = useGrades()
  const catalogQ = useCatalog()
  const qc = useQueryClient()
  const { year } = useCurrentYear()
  const { data: staff = [] } = useStaffOptions()
  const headTitles = useCatalogList('headTitles')
  const divisionKinds = useCatalogList('divisionKinds')

  const divisions = useMemo(() => [...(divisionsQ.data ?? [])].sort((a, b) => a.order - b.order), [divisionsQ.data])

  const source = useMemo<StructureDraft | undefined>(() => {
    if (!profileQ.data || !divisionsQ.data || !gradesQ.data || !catalogQ.data) return undefined
    const grades = [...gradesQ.data]
    for (const d of divisions) {
      if (grades.some((g) => g.divisionId === d.id)) continue
      const kind = catalogQ.data.divisionKinds.find((k) => k.id === d.kindId)
      gradesForKind(kind, d.seniorSpan).forEach((name, i) => grades.push(makeGrade(name, d.id, d.order * 100 + i)))
    }
    return {
      lowerHead: profileQ.data.lowerHead ?? {},
      upperCoordinatorId: profileQ.data.upperCoordinatorId ?? '',
      grades: grades.map((g) =>
        syncGradeCapacityFromSections({
          ...g,
          sections: g.sections.map((s) => ({ ...s, classTeacherIds: s.classTeacherIds ?? [] })),
        }),
      ),
    }
  }, [profileQ.data, divisionsQ.data, gradesQ.data, catalogQ.data, divisions])

  const { draft, setDraft, dirty, reload, discard } = useDraft(source, 'structure')
  const run = useSaveRunner(reload)
  const hasUnsaved = !!draft?.grades.some((g) => isTemp(g.id))

  const [dragGradeId, setDragGradeId] = useState<string | null>(null)
  const [dragSection, setDragSection] = useState<{ gradeId: string; sectionId: string } | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [enablingKindId, setEnablingKindId] = useState<string | null>(null)
  const seededDivsRef = useRef<Set<string>>(new Set())
  const [quickStaffTarget, setQuickStaffTarget] = useState<
    | { type: 'coordinator'; gradeId: string }
    | { type: 'teacher'; gradeId: string; sectionId: string }
    | null
  >(null)

  useEffect(() => {
    if (!draft || !catalogQ.data || divisions.length === 0) return
    const missingGrades: Grade[] = []
    for (const d of divisions) {
      if (draft.grades.some((g) => g.divisionId === d.id)) {
        seededDivsRef.current.add(d.id)
        continue
      }
      if (seededDivsRef.current.has(d.id)) continue
      seededDivsRef.current.add(d.id)
      const kind = catalogQ.data.divisionKinds.find((k) => k.id === d.kindId)
      const suggested = gradesForKind(kind, d.seniorSpan)
      suggested.forEach((name, i) => {
        missingGrades.push(makeGrade(name, d.id, d.order * 100 + i))
      })
    }
    if (missingGrades.length > 0) {
      setDraft((prev) => ({ ...prev, grades: [...prev.grades, ...missingGrades] }))
    }
  }, [draft, catalogQ.data, divisions, setDraft])

  const validationErrors = useMemo(() => {
    if (!draft) return []
    const errs: string[] = []
    const seenGrades = new Set<string>()
    for (const g of draft.grades) {
      const gKey = `${g.divisionId || 'none'}::${g.name.trim().toLowerCase()}`
      if (!g.name.trim()) errs.push('Every year/grade needs a name.')
      else if (seenGrades.has(gKey)) errs.push(`Duplicate grade "${g.name}" in division.`)
      seenGrades.add(gKey)

      const seenSecs = new Set<string>()
      for (const s of g.sections) {
        const sKey = s.name.trim().toUpperCase()
        if (!sKey) errs.push(`${g.name}: every section needs a name.`)
        else if (seenSecs.has(sKey)) errs.push(`${g.name}: duplicate section "${s.name}".`)
        seenSecs.add(sKey)

        if (g.capacityMode === 'dynamic' && s.capacityMode === 'fixed') {
          errs.push(`${g.name} (${s.name}): Dynamic year/grade cannot have Fixed-seat sections.`)
        }
      }
    }
    return errs
  }, [draft])

  useSectionController(
    () =>
      run(async () => {
        if (!draft || !source) return
        if (validationErrors.length > 0) {
          throw new Error(validationErrors[0])
        }
        await setupService.updateProfile({ lowerHead: draft.lowerHead, upperCoordinatorId: draft.upperCoordinatorId })
        const saved = (gradesQ.data ?? []) as Grade[]
        await syncCollection('grades', saved, draft.grades, (g) => {
          const synced = syncGradeCapacityFromSections(g)
          return {
            id: synced.id,
            name: synced.name.trim(),
            gradeLabel: synced.name.trim(),
            divisionId: synced.divisionId,
            ...(year && !isTemp(year.id) ? { academicYearId: year.id } : {}),
            capacityMode: synced.capacityMode,
            capacity: synced.capacityMode === 'dynamic' ? undefined : synced.capacity,
            coordinatorId: synced.coordinatorId ?? '',
            order: synced.order,
            status: 'active',
            customFields: synced.customFields ?? {},
            sections: synced.sections.map((s) => ({
              id: isTemp(s.id) ? '' : s.id,
              name: s.name.trim().toUpperCase(),
              capacityMode: s.capacityMode,
              capacity: s.capacityMode === 'dynamic' ? undefined : s.capacity,
              classTeacherIds: s.classTeacherIds,
              customFields: s.customFields ?? {},
            })),
          }
        })
      }, 'Structure saved & HR Teaching Staff synced'),
    dirty || hasUnsaved,
    draft,
    discard,
  )

  if (profileQ.isError || divisionsQ.isError || gradesQ.isError || catalogQ.isError) {
    return (
      <SectionErrorState
        title="Could not load school structure"
        error={profileQ.error ?? divisionsQ.error ?? gradesQ.error ?? catalogQ.error}
        isRetrying={profileQ.isFetching || divisionsQ.isFetching || gradesQ.isFetching || catalogQ.isFetching}
        onRetry={() => {
          void profileQ.refetch()
          void divisionsQ.refetch()
          void gradesQ.refetch()
          void catalogQ.refetch()
        }}
      />
    )
  }

  if (!draft) return <PageLoader />

  const patchGrade = (id: string, p: Partial<Grade>) =>
    setDraft((d) => ({
      ...d,
      grades: d.grades.map((g) => (g.id === id ? syncGradeCapacityFromSections({ ...g, ...p }) : g)),
    }))
  const patchSection = (grade: Grade, sectionId: string, p: Partial<Section>) =>
    patchGrade(grade.id, { sections: grade.sections.map((s) => (s.id === sectionId ? { ...s, ...p } : s)) })

  const hasLower = divisions.some((d) => LOWER_KINDS.has(d.kind))
  const hasUpper = divisions.some((d) => UPPER_KINDS.has(d.kind))
  const totalSections = draft.grades.reduce((n, g) => n + g.sections.length, 0)

  const addGrade = (division: Division, name: string) => {
    const own = draft.grades.filter((g) => g.divisionId === division.id)
    if (own.some((g) => g.name.trim().toLowerCase() === name.trim().toLowerCase())) {
      toast.error(`Grade "${name}" already exists in ${division.name}`)
      return
    }
    setDraft((d) => ({ ...d, grades: [...d.grades, makeGrade(name, division.id, division.order * 100 + own.length)] }))
  }

  const reorderGrade = (divisionId: string, targetGradeId: string) => {
    if (!dragGradeId || dragGradeId === targetGradeId) return
    setDraft((d) => {
      const divGrades = d.grades.filter((g) => g.divisionId === divisionId).sort((a, b) => a.order - b.order)
      const others = d.grades.filter((g) => g.divisionId !== divisionId)
      const fromIdx = divGrades.findIndex((g) => g.id === dragGradeId)
      const toIdx = divGrades.findIndex((g) => g.id === targetGradeId)
      if (fromIdx < 0 || toIdx < 0) return d
      const [moved] = divGrades.splice(fromIdx, 1)
      divGrades.splice(toIdx, 0, moved)
      const divOrder = divisions.find((x) => x.id === divisionId)?.order ?? 0
      const reordered = divGrades.map((g, idx) => ({ ...g, order: divOrder * 100 + idx }))
      return { ...d, grades: [...others, ...reordered] }
    })
    setDragGradeId(null)
  }

  const reorderSection = (gradeId: string, targetSectionId: string) => {
    if (!dragSection || dragSection.gradeId !== gradeId || dragSection.sectionId === targetSectionId) return
    const grade = draft.grades.find((g) => g.id === gradeId)
    if (!grade) return
    const list = [...grade.sections]
    const fromIdx = list.findIndex((s) => s.id === dragSection.sectionId)
    const toIdx = list.findIndex((s) => s.id === targetSectionId)
    if (fromIdx < 0 || toIdx < 0) return
    const [moved] = list.splice(fromIdx, 1)
    list.splice(toIdx, 0, moved)
    patchGrade(gradeId, { sections: list })
    setDragSection(null)
  }

  const enableDivision = async (kind: CatalogItem) => {
    if (divisions.some((d) => d.kindId === kind.id || d.name.trim().toLowerCase() === kind.label.trim().toLowerCase())) {
      return
    }
    setEnablingKindId(kind.id)
    try {
      const meta = (kind.meta ?? {}) as { kind?: string; gradesTo12?: string[] }
      const created = await resourceService.create<Division>('divisions', {
        kindId: kind.id,
        kind: meta.kind ?? kind.label.toLowerCase(),
        name: kind.label,
        code: kind.code ?? kind.label.slice(0, 2).toUpperCase(),
        syllabuses: ['CBSE'],
        ...(meta.gradesTo12?.length ? { seniorSpan: 'to-12' as const } : {}),
        leadership: [],
        order: divisions.length,
        customFields: {},
      })
      await qc.invalidateQueries({ queryKey: setupKeys.all })
      const suggested = gradesForKind(kind, created.seniorSpan)
      if (suggested.length > 0) {
        seededDivsRef.current.add(created.id)
        setDraft((prev) => ({
          ...prev,
          grades: [
            ...prev.grades,
            ...suggested.map((name, i) => makeGrade(name, created.id, created.order * 100 + i)),
          ],
        }))
      }
      toast.success(`Added ${kind.label} division`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Could not add ${kind.label}`)
    } finally {
      setEnablingKindId(null)
    }
  }

  return (
    <div className="space-y-6">
      <StepIntro
        eyebrow="Step 3 · School Structure"
        title="Years/Grades, Sections & Staff Auto-Sync"
        description="Drag-and-drop to reorder years or sections, assign Grade Coordinators (can oversee multiple years) and multiple Class Teachers per section. Coordinators and Class Teachers automatically sync to HR Manager as Teaching Staff."
      />

      {(hasLower || hasUpper) && (
        <Panel title="Shared wing leadership">
          <div className="grid gap-4 sm:grid-cols-2">
            {hasLower && (
              <>
                <Field label="Head of Pre-Primary & Primary">
                  <StaffSelect
                    staff={staff}
                    value={draft.lowerHead.staffId}
                    onChange={(staffId) => setDraft((d) => ({ ...d, lowerHead: { ...d.lowerHead, staffId } }))}
                  />
                </Field>
                <Field label="Title">
                  <NativeSelect
                    value={draft.lowerHead.title ?? ''}
                    placeholder="Select title"
                    onChange={(e) => setDraft((d) => ({ ...d, lowerHead: { ...d.lowerHead, title: e.target.value } }))}
                    options={headTitles.map((t) => ({ value: t.label, label: t.label }))}
                  />
                </Field>
              </>
            )}
            {hasUpper && (
              <Field label="Coordinator for Middle & Senior">
                <StaffSelect
                  staff={staff}
                  value={draft.upperCoordinatorId}
                  onChange={(upperCoordinatorId) => setDraft((d) => ({ ...d, upperCoordinatorId }))}
                />
              </Field>
            )}
          </div>
        </Panel>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[var(--color-muted)]">
          {draft.grades.length} year/grade(s) · {totalSections} section(s)
          {hasUnsaved && ' · suggested grades will be saved on continue'}
        </p>
        <Button size="sm" variant="outline" onClick={() => setImportOpen(true)} disabled={!divisions.length}>
          <FileSpreadsheet className="mr-1.5 h-4 w-4" /> Import CSV / Excel
        </Button>
      </div>

      {divisionKinds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2.5">
          <span className="text-xs font-medium text-[var(--color-muted)] mr-1">Divisions:</span>
          {divisionKinds.map((kind) => {
            const active = divisions.some(
              (d) => d.kindId === kind.id || d.name.trim().toLowerCase() === kind.label.trim().toLowerCase(),
            )
            return (
              <Button
                key={kind.id}
                size="sm"
                variant={active ? 'default' : 'outline'}
                disabled={active || enablingKindId === kind.id}
                onClick={() => enableDivision(kind)}
                className="h-7 text-xs"
              >
                {active ? '✓ ' : '+ '}
                {kind.label}
              </Button>
            )
          })}
        </div>
      )}

      {validationErrors.length > 0 && (
        <div className="rounded-xl border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 p-3 text-xs text-[var(--color-danger)] space-y-1">
          {validationErrors.slice(0, 5).map((e) => (
            <p key={e}>• {e}</p>
          ))}
        </div>
      )}

      {divisions.length === 0 && (
        <PrerequisiteNotice
          title="No school divisions configured yet"
          description="Add at least one division (e.g. Pre-Primary, Primary, Middle, Senior) in Step 1 before organizing grades and sections."
          stepId="profile"
          actionLabel="Go to Step 1: Divisions"
        />
      )}

      {divisions.map((division) => {
        const grades = draft.grades.filter((g) => g.divisionId === division.id).sort((a, b) => a.order - b.order)
        const kind = catalogQ.data?.divisionKinds.find((k) => k.id === division.kindId)
        const suggestions = gradesForKind(kind, division.seniorSpan).filter((n) => !grades.some((g) => g.name === n))
        return (
          <Panel
            key={division.id}
            title={division.name}
            description={`${grades.length} year/grade(s) · drag rows to reorder`}
            actions={
              <div className="flex gap-2">
                {suggestions.length > 0 && (
                  <NativeSelect
                    className="h-8 w-40 text-xs"
                    value=""
                    placeholder="Add grade…"
                    onChange={(e) => e.target.value && addGrade(division, e.target.value)}
                    options={suggestions.map((s) => ({ value: s, label: s }))}
                  />
                )}
                <Button size="sm" variant="outline" onClick={() => addGrade(division, `Grade ${grades.length + 1}`)}>
                  <Plus className="h-4 w-4" /> Custom grade
                </Button>
              </div>
            }
          >
            {grades.map((grade) => {
              const invalid = grade.capacityMode === 'dynamic' && grade.sections.some((s) => s.capacityMode === 'fixed')
              const dupGrade =
                grades.filter((g) => g.name.trim().toLowerCase() === grade.name.trim().toLowerCase()).length > 1
              return (
                <div
                  key={grade.id}
                  draggable
                  onDragStart={() => setDragGradeId(grade.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => reorderGrade(division.id, grade.id)}
                  className={cn(
                    'rounded-xl border p-4 space-y-3 transition-colors',
                    invalid || dupGrade ? 'border-[var(--color-danger)]' : 'border-[var(--color-border)]',
                  )}
                >
                  <div className="grid gap-3 sm:grid-cols-[auto_1.2fr_0.9fr_0.7fr_1.4fr_auto] sm:items-end">
                    <span className="mb-2.5 cursor-grab text-[var(--color-muted)] hover:text-[var(--color-foreground)]" title="Drag grade to reorder">
                      <GripVertical className="h-4 w-4" />
                    </span>
                    <Field label="Year / Grade" hint={dupGrade ? 'Duplicate grade name' : undefined}>
                      <TextInput
                        value={grade.name}
                        onChange={(e) => patchGrade(grade.id, { name: e.target.value, gradeLabel: e.target.value })}
                      />
                    </Field>
                    <Field label="Seat Type">
                      <NativeSelect
                        value={grade.capacityMode}
                        onChange={(e) => {
                          const nextMode = e.target.value as CapacityMode
                          patchGrade(grade.id, {
                            capacityMode: nextMode,
                            capacity: nextMode === 'dynamic' ? undefined : (grade.capacity ?? 30),
                            sections:
                              nextMode === 'dynamic'
                                ? grade.sections.map((s) => ({ ...s, capacityMode: 'dynamic', capacity: undefined }))
                                : grade.sections,
                          })
                        }}
                        options={[
                          { value: 'fixed', label: 'Fixed' },
                          { value: 'dynamic', label: 'Dynamic' },
                        ]}
                      />
                    </Field>
                    <Field
                      label="Seat Count"
                      hint={grade.sections.length > 0 ? 'Auto-total from sections' : undefined}
                    >
                      {grade.sections.length > 0 || grade.capacityMode === 'dynamic' ? (
                        <TextInput
                          type={
                            grade.capacityMode === 'dynamic' || hasUnlimitedSection(grade.sections)
                              ? 'text'
                              : 'number'
                          }
                          readOnly
                          title={
                            grade.sections.length > 0
                              ? 'Auto-total from sections'
                              : 'Unlimited seat capacity'
                          }
                          className="cursor-not-allowed bg-[var(--color-muted)]/10 text-[var(--color-muted)]"
                          value={
                            grade.capacityMode === 'dynamic' || hasUnlimitedSection(grade.sections)
                              ? 'Unlimited'
                              : (grade.capacity ?? calculateSectionSeatSum(grade.sections))
                          }
                        />
                      ) : (
                        <TextInput
                          type="number"
                          min={0}
                          value={grade.capacity ?? ''}
                          placeholder="30"
                          onChange={(e) =>
                            patchGrade(grade.id, {
                              capacity: e.target.value === '' ? undefined : Number(e.target.value),
                            })
                          }
                        />
                      )}
                    </Field>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">Grade Coordinator</span>
                        <button
                          type="button"
                          onClick={() => setQuickStaffTarget({ type: 'coordinator', gradeId: grade.id })}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-secondary)] hover:underline"
                        >
                          <UserPlus className="h-3 w-3" /> Add
                        </button>
                      </div>
                      <StaffSelect
                        staff={staff}
                        value={grade.coordinatorId}
                        onChange={(coordinatorId) => patchGrade(grade.id, { coordinatorId })}
                      />
                    </div>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Remove grade"
                      onClick={() => setDraft((d) => ({ ...d, grades: d.grades.filter((g) => g.id !== grade.id) }))}
                    >
                      <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                    </Button>
                  </div>

                  <div className="space-y-2 border-l-2 border-[var(--color-primary)]/40 pl-3">
                    {grade.sections.map((section) => {
                      const dupSection =
                        grade.sections.filter((s) => s.name.trim().toUpperCase() === section.name.trim().toUpperCase()).length > 1
                      const availableTeachers = staff.filter((st) => !section.classTeacherIds.includes(st.id))
                      return (
                        <div
                          key={section.id}
                          draggable
                          onDragStart={(e) => {
                            e.stopPropagation()
                            setDragSection({ gradeId: grade.id, sectionId: section.id })
                          }}
                          onDragOver={(e) => {
                            e.preventDefault()
                            e.stopPropagation()
                          }}
                          onDrop={(e) => {
                            e.stopPropagation()
                            reorderSection(grade.id, section.id)
                          }}
                          className="rounded-lg border border-[var(--color-border)]/70 bg-[var(--color-background)]/50 p-2.5 space-y-2"
                        >
                          <div className="grid gap-2 sm:grid-cols-[auto_0.8fr_0.9fr_0.7fr_1.6fr_auto] sm:items-end">
                            <span className="mb-2.5 cursor-grab text-[var(--color-muted)]" title="Drag section to reorder">
                              <GripVertical className="h-3.5 w-3.5" />
                            </span>
                            <Field label="Section" hint={dupSection ? 'Duplicate section' : undefined}>
                              <TextInput
                                value={section.name}
                                onChange={(e) => patchSection(grade, section.id, { name: e.target.value.toUpperCase() })}
                              />
                            </Field>
                            <Field label="Seat Type">
                              <select
                                value={section.capacityMode}
                                onChange={(e) => {
                                  const nextMode = e.target.value as CapacityMode
                                  if (grade.capacityMode === 'dynamic' && nextMode === 'fixed') return
                                  patchSection(grade, section.id, {
                                    capacityMode: nextMode,
                                    capacity: nextMode === 'dynamic' ? undefined : (section.capacity ?? 30),
                                  })
                                }}
                                className="flex h-10 w-full rounded-lg border border-[var(--color-input)] bg-[var(--color-card)] px-3 py-2 text-sm text-[var(--color-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)]"
                              >
                                <option value="fixed" disabled={grade.capacityMode === 'dynamic'}>
                                  Fixed {grade.capacityMode === 'dynamic' ? '(Unavailable for Dynamic Grade)' : ''}
                                </option>
                                <option value="dynamic">Dynamic / Unlimited</option>
                              </select>
                            </Field>
                            <Field label="Seats">
                              <TextInput
                                type="number"
                                min={0}
                                value={section.capacityMode === 'dynamic' ? '' : (section.capacity ?? '')}
                                placeholder={section.capacityMode === 'dynamic' ? 'Unfixed' : '30'}
                                disabled={section.capacityMode === 'dynamic'}
                                onChange={(e) =>
                                  patchSection(grade, section.id, {
                                    capacity: e.target.value === '' ? undefined : Number(e.target.value),
                                  })
                                }
                              />
                            </Field>
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">Class Teacher(s)</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setQuickStaffTarget({ type: 'teacher', gradeId: grade.id, sectionId: section.id })
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-secondary)] hover:underline"
                                >
                                  <UserPlus className="h-3 w-3" /> Add
                                </button>
                              </div>
                              <StaffSelect
                                staff={availableTeachers}
                                value=""
                                placeholder={
                                  section.classTeacherIds.length
                                    ? `Add co-teacher (${section.classTeacherIds.length} selected)…`
                                    : 'Assign class teacher…'
                                }
                                onChange={(id) => {
                                  if (!id || section.classTeacherIds.includes(id)) return
                                  patchSection(grade, section.id, {
                                    classTeacherIds: [...section.classTeacherIds, id],
                                  })
                                }}
                              />
                            </div>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label="Remove section"
                              onClick={() =>
                                patchGrade(grade.id, { sections: grade.sections.filter((s) => s.id !== section.id) })
                              }
                            >
                              <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                            </Button>
                          </div>

                          {section.classTeacherIds.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pl-6">
                              {section.classTeacherIds.map((tid) => (
                                <span
                                  key={tid}
                                  className="inline-flex items-center gap-1 rounded-full border border-[var(--color-primary)]/40 bg-[var(--color-primary)]/10 px-2.5 py-0.5 text-xs font-medium"
                                >
                                  {staffName(staff, tid)}
                                  <button
                                    type="button"
                                    aria-label="Remove class teacher"
                                    onClick={() =>
                                      patchSection(grade, section.id, {
                                        classTeacherIds: section.classTeacherIds.filter((x) => x !== tid),
                                      })
                                    }
                                    className="text-[var(--color-muted)] hover:text-[var(--color-danger)]"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}

                          <CustomFieldsRenderer
                            entity="section"
                            values={section.customFields}
                            onChange={(customFields) => patchSection(grade, section.id, { customFields })}
                          />
                        </div>
                      )
                    })}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        patchGrade(grade.id, {
                          sections: [
                            ...grade.sections,
                            makeSection(grade.name, grade.sections.length, grade.capacityMode),
                          ],
                        })
                      }
                    >
                      <Plus className="h-4 w-4" /> Section
                    </Button>
                  </div>

                  <CustomFieldsRenderer
                    entity="grade"
                    values={grade.customFields}
                    onChange={(customFields) => patchGrade(grade.id, { customFields })}
                  />
                  {invalid && (
                    <p className="text-xs font-medium text-[var(--color-danger)]">
                      Strict Seat Rule: A Dynamic Year/Grade cannot have Fixed-seat sections.
                    </p>
                  )}
                </div>
              )
            })}
          </Panel>
        )
      })}

      <BulkImportModal<ImportedStructureRow>
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Bulk Import Years/Grades & Sections"
        description="Upload CSV/Excel rows with Division, Year/Grade, Section, Seat Type (Fixed/Dynamic), Seat Count, and Class Teachers (semicolon or pipe separated names)."
        templateFilename="structure-template.csv"
        sampleCsvContent={STRUCTURE_SAMPLE_CSV}
        columns={STRUCTURE_IMPORT_COLUMNS}
        validateRow={(raw) => {
          const errors: string[] = []
          const divMatch = divisions.find(
            (d) => d.name.trim().toLowerCase() === raw.division.trim().toLowerCase(),
          )
          if (!raw.division.trim()) errors.push('Division is required')
          else if (!divMatch) errors.push(`Unknown division "${raw.division}"`)

          const gradeName = raw.grade.trim()
          const sectionName = raw.section.trim().toUpperCase()
          if (!gradeName) errors.push('Year/Grade is required')
          if (!sectionName) errors.push('Section is required')

          const rawType = raw.seatType.trim().toLowerCase()
          const seatType: CapacityMode = rawType === 'dynamic' ? 'dynamic' : 'fixed'
          if (rawType && rawType !== 'fixed' && rawType !== 'dynamic') {
            errors.push('Seat Type must be Fixed or Dynamic')
          }

          const seatCount = raw.seatCount.trim() ? Number(raw.seatCount.trim()) : undefined
          if (seatType === 'fixed' && raw.seatCount.trim() && (Number.isNaN(seatCount) || (seatCount ?? 0) < 0)) {
            errors.push('Seat Count must be a valid positive number')
          }

          const teacherTokens = raw.classTeachers
            .split(/[;|]/)
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean)
          const teacherIds: string[] = []
          teacherTokens.forEach((tok) => {
            const found = staff.find((st) => st.name.toLowerCase() === tok)
            if (found) teacherIds.push(found.id)
          })

          return {
            errors,
            parsed:
              errors.length === 0 && divMatch
                ? {
                    divisionId: divMatch.id,
                    divisionName: divMatch.name,
                    gradeName,
                    sectionName,
                    seatType,
                    seatCount,
                    teacherIds,
                  }
                : undefined,
          }
        }}
        onImport={(rows) => {
          setDraft((prev) => {
            const nextGrades = [...prev.grades]
            for (const r of rows) {
              let grade = nextGrades.find(
                (g) => g.divisionId === r.divisionId && g.name.trim().toLowerCase() === r.gradeName.toLowerCase(),
              )
              if (!grade) {
                grade = {
                  ...makeGrade(r.gradeName, r.divisionId, nextGrades.length),
                  capacityMode: r.seatType,
                  capacity: r.seatType === 'fixed' ? (r.seatCount ?? 30) : undefined,
                  sections: [],
                }
                nextGrades.push(grade)
              }
              const effectiveSecMode: CapacityMode = grade.capacityMode === 'dynamic' ? 'dynamic' : r.seatType
              const existingSec = grade.sections.find((s) => s.name.toUpperCase() === r.sectionName)
              if (existingSec) {
                existingSec.capacityMode = effectiveSecMode
                existingSec.capacity = effectiveSecMode === 'fixed' ? (r.seatCount ?? existingSec.capacity ?? 30) : undefined
                if (r.teacherIds.length) existingSec.classTeacherIds = r.teacherIds
              } else {
                grade.sections.push({
                  id: tempId('sec'),
                  name: r.sectionName,
                  capacityMode: effectiveSecMode,
                  capacity: effectiveSecMode === 'fixed' ? (r.seatCount ?? 30) : undefined,
                  classTeacherIds: r.teacherIds,
                  customFields: {},
                })
              }
            }
            return { ...prev, grades: nextGrades.map(syncGradeCapacityFromSections) }
          })
          toast.success(`Imported ${rows.length} section row(s)`)
        }}
      />

      <QuickCreateStaffDialog
        open={quickStaffTarget !== null}
        onOpenChange={(open) => !open && setQuickStaffTarget(null)}
        defaultDesignation={quickStaffTarget?.type === 'coordinator' ? 'Grade Coordinator' : 'Class Teacher'}
        onCreated={(staffId) => {
          if (!quickStaffTarget) return
          if (quickStaffTarget.type === 'coordinator') {
            patchGrade(quickStaffTarget.gradeId, { coordinatorId: staffId })
          } else {
            const grade = draft.grades.find((g) => g.id === quickStaffTarget.gradeId)
            const sec = grade?.sections.find((s) => s.id === quickStaffTarget.sectionId)
            if (grade && sec && !sec.classTeacherIds.includes(staffId)) {
              patchSection(grade, sec.id, { classTeacherIds: [...sec.classTeacherIds, staffId] })
            }
          }
        }}
      />
    </div>
  )
}
