import { useEffect, useMemo, useRef } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { AlertTriangle, CheckCircle2, Clock, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react'
import { Button, PageLoader } from '@/components/ui'
import { cn } from '@/utils/cn'
import { useAuth } from '@/features/auth/hooks/useAuth'
import {
  setupKeys,
  useDepartments,
  useDivisions,
  useGrades,
  useStaffDuties,
  useStaffOptions,
  useSubjects,
  useWorkload,
} from '../hooks/useSetupData'
import { setupService } from '../services/setupService'
import { Field, NativeSelect, Panel, PrerequisiteNotice, SectionErrorState, StaffSelect, Stat, StepIntro, TextInput } from '../components/fields'
import { useDraft, useSaveRunner, useSectionController } from '../components/sectionControllerHooks'
import { isTemp, staffName, syncCollection, tempId } from '../utils/setupUtils'
import type { Division, Grade, StaffDuty, Subject, WorkloadAllocation } from '../types'

interface EditableWorkloadRow {
  id: string
  subjectId: string
  teacherId: string
  hoursPerWeek: number
  allocations: WorkloadAllocation[]
  sectionCountOverrides: Record<string, number>
  lessonSplitPattern: string
}

interface WorkloadDraft {
  rows: EditableWorkloadRow[]
  duties: StaffDuty[]
}

interface WorkloadSlot {
  key: string
  sectionId: string
  label: string
  isGroup: boolean
  defaultLessons: number
}

const HOD_ROLES = new Set(['super_admin', 'admin', 'principal', 'hod'])
const PRINCIPAL_ROLES = new Set(['super_admin', 'admin', 'principal'])
const DUTY_TYPES = ['Assembly', 'Morning Registration', 'Lunch Duty', 'Exam Duty', 'Substitution/Cover']
const SPLIT_PATTERN_HINTS = ['SSSSS', 'DSSSS', 'DDSS', 'DdSS', 'DDD', 'SSS']

function isSeniorGradeForSubject(grade: Grade, division: Division | undefined, subject: Subject): boolean {
  if (division?.kind === 'senior' || /senior/i.test(division?.name ?? '')) return true
  if (/\b(9|10|11|12)\b|ibdp|igcse/i.test(grade.name)) return true
  if (/igcse|ibdp/i.test(subject.syllabus)) return true
  return false
}

function buildSlotsForGradeSubject(
  row: EditableWorkloadRow,
  subject: Subject,
  grade: Grade,
  division: Division | undefined,
): { slots: WorkloadSlot[]; isSenior: boolean; isSeniorOptional: boolean; lpw: number } {
  const isSenior = isSeniorGradeForSubject(grade, division, subject)
  const isSeniorOptional = isSenior && subject.requirementType === 'optional'
  const lpw = subject.gradeLessons?.[grade.id] ?? row.hoursPerWeek
  const overrideCount = row.sectionCountOverrides[grade.id]

  if (isSeniorOptional) {
    const count =
      overrideCount !== undefined
        ? Math.max(0, overrideCount)
        : Math.max(1, grade.sections.length)
    const slots: WorkloadSlot[] = Array.from({ length: count }, (_, idx) => {
      const label = `Class/Group ${idx + 1}`
      return {
        key: `grp:${grade.id}:${idx + 1}`,
        sectionId: `grp-${grade.id}-${idx + 1}`,
        label,
        isGroup: true,
        defaultLessons: lpw,
      }
    })
    return { slots, isSenior, isSeniorOptional, lpw }
  }

  if (overrideCount !== undefined && overrideCount !== grade.sections.length) {
    const count = Math.max(0, overrideCount)
    const slots: WorkloadSlot[] = Array.from({ length: count }, (_, idx) => {
      const sec = grade.sections[idx]
      const label = sec?.name ?? `${grade.name} ${String.fromCharCode(65 + idx)}`
      return {
        key: `sec:${grade.id}:${sec?.id ?? idx + 1}`,
        sectionId: sec?.id ?? `sec-${grade.id}-${idx + 1}`,
        label,
        isGroup: false,
        defaultLessons: lpw,
      }
    })
    return { slots, isSenior, isSeniorOptional, lpw }
  }

  const slots: WorkloadSlot[] = grade.sections.map((sec) => ({
    key: `sec:${grade.id}:${sec.id}`,
    sectionId: sec.id,
    label: sec.name,
    isGroup: false,
    defaultLessons: lpw,
  }))
  return { slots, isSenior, isSeniorOptional, lpw }
}

function matchAllocationToSlot(alloc: WorkloadAllocation, gradeId: string, slot: WorkloadSlot): boolean {
  if (alloc.gradeId !== gradeId) return false
  if (alloc.sectionId && alloc.sectionId === slot.sectionId) return true
  const target = slot.label.trim().toUpperCase()
  if (alloc.sectionName && alloc.sectionName.trim().toUpperCase() === target) return true
  if (alloc.groupLabel && alloc.groupLabel.trim().toUpperCase() === target) return true
  if (alloc.splitClasses && alloc.splitClasses.trim().toUpperCase() === target) return true
  return false
}

interface GradeWorkloadSummary {
  required: number
  assigned: number
  remaining: number
  groupedOptionNames: string[]
}

/**
 * Computes grade-level Required, Assigned, and Remaining lesson counts while counting
 * optional subjects sharing an Option Group (e.g. Second Language) once per grade bucket.
 */
function summarizeGradeWorkload(
  rows: EditableWorkloadRow[],
  grade: Grade,
  division: Division | undefined,
  subjectById: Map<string, Subject>,
): GradeWorkloadSummary {
  let required = 0
  let assigned = 0
  const optionalBuckets = new Map<
    string,
    { groupName: string; members: Array<{ required: number; assigned: number }> }
  >()

  for (const row of rows) {
    const sub = subjectById.get(row.subjectId)
    if (!sub) continue
    const { slots, lpw } = buildSlotsForGradeSubject(row, sub, grade, division)
    const subRequired = slots.length * lpw
    const subAssigned = row.allocations
      .filter((a) => a.gradeId === grade.id && Boolean(a.teacherId))
      .reduce((s, a) => s + (a.lessons || 0), 0)

    const groupName = (sub.optionGroup ?? '').trim()
    if (sub.requirementType === 'optional' && groupName) {
      const key = groupName.toLowerCase()
      const bucket = optionalBuckets.get(key) ?? { groupName, members: [] }
      bucket.members.push({ required: subRequired, assigned: subAssigned })
      optionalBuckets.set(key, bucket)
    } else {
      required += subRequired
      assigned += subAssigned
    }
  }

  const groupedOptionNames: string[] = []
  for (const bucket of optionalBuckets.values()) {
    groupedOptionNames.push(bucket.groupName)
    const groupRequired = Math.max(...bucket.members.map((m) => m.required), 0)
    const startedMembers = bucket.members.filter((m) => m.assigned > 0)
    const overflow = bucket.members.reduce((maxOver, m) => Math.max(maxOver, Math.max(0, m.assigned - groupRequired)), 0)
    const groupAssigned =
      startedMembers.length === 0
        ? 0
        : Math.min(...startedMembers.map((m) => Math.min(m.assigned, groupRequired))) + overflow

    required += groupRequired
    assigned += groupAssigned
  }

  return {
    required,
    assigned,
    remaining: required - assigned,
    groupedOptionNames,
  }
}

export function WorkloadSection() {
  const qc = useQueryClient()
  const { user } = useAuth()
  const workloadQ = useWorkload()
  const dutiesQ = useStaffDuties()
  const subjectsQ = useSubjects()
  const subjects = useMemo(() => subjectsQ.data ?? [], [subjectsQ.data])
  const { data: departments = [] } = useDepartments()
  const { data: divisions = [] } = useDivisions()
  const { data: grades = [] } = useGrades()
  const { data: staff = [] } = useStaffOptions()

  const source = useMemo<WorkloadDraft | undefined>(() => {
    if (!workloadQ.data || !dutiesQ.data) return undefined
    return {
      rows: workloadQ.data.map((r) => ({
        id: r.id,
        subjectId: r.subjectId,
        teacherId: r.teacherId,
        hoursPerWeek: r.hoursPerWeek,
        allocations: (r.allocations ?? []).filter((a) => Boolean(a.teacherId)),
        sectionCountOverrides: r.sectionCountOverrides ?? {},
        lessonSplitPattern: r.lessonSplitPattern ?? '',
      })),
      duties: dutiesQ.data,
    }
  }, [workloadQ.data, dutiesQ.data])

  const { draft, setDraft, dirty, reload, discard } = useDraft<WorkloadDraft>(source, 'workload')
  const savedById = useMemo(() => new Map((workloadQ.data ?? []).map((r) => [r.id, r])), [workloadQ.data])
  const run = useSaveRunner(reload)

  const sync = useMutation({
    mutationFn: setupService.syncWorkload,
    onSuccess: async (syncedRows) => {
      if (Array.isArray(syncedRows)) {
        qc.setQueryData(setupKeys.workload(), syncedRows)
      }
      await Promise.all([
        qc.invalidateQueries({ queryKey: setupKeys.all }),
        qc.refetchQueries({ queryKey: setupKeys.workload() }),
        qc.refetchQueries({ queryKey: setupKeys.resource('subjects') }),
        qc.refetchQueries({ queryKey: setupKeys.resource('grades') }),
      ])
      reload(true)
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const approve = useMutation({
    mutationFn: (v: { id: string; stage: 'hod' | 'principal'; approved: boolean }) =>
      setupService.approveWorkload(v.id, v.stage, v.approved),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: setupKeys.workload() })
      await qc.invalidateQueries({ queryKey: setupKeys.state() })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const lastSyncSigRef = useRef('')
  useEffect(() => {
    if (!workloadQ.data || subjectsQ.isLoading || subjectsQ.isError || sync.isPending) return
    const subIds = subjects.map((s) => s.id).sort()
    const wlSubIds = workloadQ.data.map((r) => r.subjectId).sort()
    const sig = `${subIds.join(',')}::${wlSubIds.join(',')}`
    if (sig === lastSyncSigRef.current) return
    const have = new Set(wlSubIds)
    const subSet = new Set(subIds)
    const needsSync = subjects.some((s) => !have.has(s.id)) || workloadQ.data.some((r) => !subSet.has(r.subjectId))
    if (needsSync) {
      lastSyncSigRef.current = sig
      sync.mutate()
    }
  }, [workloadQ.data, subjectsQ.isLoading, subjectsQ.isError, subjects, sync])

  // Ensure stale localStorage drafts never hide newly added/refreshed curriculum subjects
  useEffect(() => {
    if (!draft || !source) return
    const sourceById = new Map(source.rows.map((r) => [r.id, r]))
    const draftById = new Map(draft.rows.map((r) => [r.id, r]))
    const missingFromDraft = source.rows.filter((r) => !draftById.has(r.id))
    const removedFromServer = draft.rows.some((r) => !sourceById.has(r.id))
    if (missingFromDraft.length === 0 && !removedFromServer) return
    setDraft((prev) => {
      const kept = prev.rows.filter((r) => sourceById.has(r.id))
      const keptIds = new Set(kept.map((r) => r.id))
      const added = source.rows.filter((r) => !keptIds.has(r.id))
      return { ...prev, rows: [...kept, ...added] }
    })
  }, [draft, source, setDraft])

  useSectionController(
    () =>
      run(async () => {
        if (!draft || !source) return
        const before = new Map(source.rows.map((r) => [r.id, r]))
        for (const row of draft.rows) {
          const old = before.get(row.id)
          const changed = !old || JSON.stringify(old) !== JSON.stringify(row)
          if (changed) {
            const activeAllocs = row.allocations.filter((a) => Boolean(a.teacherId))
            await setupService.updateWorkload(row.id, {
              teacherId: activeAllocs[0]?.teacherId ?? '',
              hoursPerWeek: row.hoursPerWeek,
              allocations: activeAllocs.map((a) => ({ ...a, id: isTemp(a.id) ? '' : a.id })),
              sectionCountOverrides: row.sectionCountOverrides,
              lessonSplitPattern: row.lessonSplitPattern,
            })
          }
        }
        await syncCollection('staffDuties', source.duties, draft.duties, (d) => ({
          id: d.id,
          staffId: d.staffId,
          dutyType: d.dutyType,
          dayPattern: d.dayPattern ?? 'Weekly',
          slotsPerWeek: d.slotsPerWeek,
          minutesPerSlot: d.minutesPerSlot,
          divisionId: d.divisionId ?? '',
          notes: d.notes ?? '',
        }))
      }, 'Staff workload & duties saved'),
    dirty,
    draft,
    discard,
  )

  const gradeById = useMemo(() => new Map(grades.map((g) => [g.id, g])), [grades])
  const subjectById = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects])
  const divisionById = useMemo(() => new Map(divisions.map((d) => [d.id, d])), [divisions])
  const deptById = useMemo(() => new Map(departments.map((d) => [d.id, d])), [departments])

  const rowComputed = (row: EditableWorkloadRow) => {
    const subject = subjectById.get(row.subjectId)
    if (!subject) return { sections: 0, totalLessons: 0, assignedLessons: 0, unassigned: 0 }
    let sections = 0
    let totalLessons = 0
    for (const gid of subject.gradeIds) {
      const g = gradeById.get(gid)
      if (!g) continue
      const div = g.divisionId ? divisionById.get(g.divisionId) : divisionById.get(subject.divisionId)
      const { slots, lpw } = buildSlotsForGradeSubject(row, subject, g, div)
      sections += slots.length
      totalLessons += slots.length * lpw
    }
    const assignedLessons = row.allocations
      .filter((a) => Boolean(a.teacherId))
      .reduce((sum, a) => sum + (a.lessons || 0), 0)
    return {
      sections,
      totalLessons,
      assignedLessons,
      unassigned: totalLessons - assignedLessons,
    }
  }

  const divisionGradeTree = useMemo(() => {
    if (!draft) return { divisionPanels: [], unlinkedRows: [] as EditableWorkloadRow[] }
    const rowsByGrade = new Map<string, EditableWorkloadRow[]>()
    const unlinkedRows: EditableWorkloadRow[] = []

    for (const row of draft.rows) {
      const subject = subjectById.get(row.subjectId)
      if (!subject) continue
      const validGradeIds = subject.gradeIds.filter((gid) => gradeById.has(gid))
      if (validGradeIds.length === 0) {
        unlinkedRows.push(row)
        continue
      }
      for (const gid of validGradeIds) {
        const list = rowsByGrade.get(gid) ?? []
        if (!list.some((r) => r.id === row.id)) list.push(row)
        rowsByGrade.set(gid, list)
      }
    }

    const sortedDivisions = [...divisions].sort((a, b) => a.order - b.order)
    const sortedGrades = [...grades].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))

    const panels: Array<{
      id: string
      title: string
      division?: Division
      grades: Array<{ grade: Grade; rows: EditableWorkloadRow[] }>
    }> = sortedDivisions.map((div) => ({
      id: div.id,
      title: div.name,
      division: div,
      grades: sortedGrades
        .filter((g) => g.divisionId === div.id)
        .map((grade) => ({ grade, rows: rowsByGrade.get(grade.id) ?? [] }))
        .filter((item) => item.rows.length > 0 || item.grade.sections.length > 0),
    }))

    const orphanGrades = sortedGrades
      .filter((g) => !g.divisionId || !divisionById.has(g.divisionId))
      .map((grade) => ({ grade, rows: rowsByGrade.get(grade.id) ?? [] }))
      .filter((item) => item.rows.length > 0)

    if (orphanGrades.length > 0) {
      panels.push({
        id: '__other__',
        title: 'Additional Grades',
        division: undefined,
        grades: orphanGrades,
      })
    }

    return {
      divisionPanels: panels.filter((p) => p.grades.length > 0),
      unlinkedRows,
    }
  }, [draft, divisions, grades, subjectById, gradeById, divisionById])

  const teacherTotals = useMemo(() => {
    if (!draft) return []
    const map = new Map<string, { teacherId: string; teachingLessons: number; dutySlots: number; subjects: string[] }>()
    const ensure = (tid: string) => {
      if (!map.has(tid)) map.set(tid, { teacherId: tid, teachingLessons: 0, dutySlots: 0, subjects: [] })
      return map.get(tid)!
    }
    for (const row of draft.rows) {
      const sub = subjectById.get(row.subjectId)
      for (const a of row.allocations) {
        if (!a.teacherId) continue
        const rec = ensure(a.teacherId)
        rec.teachingLessons += a.lessons || 0
        if (sub && !rec.subjects.includes(sub.code)) rec.subjects.push(sub.code)
      }
    }
    for (const d of draft.duties) {
      if (!d.staffId) continue
      const rec = ensure(d.staffId)
      rec.dutySlots += d.slotsPerWeek || 0
    }
    return [...map.values()].sort((a, b) => b.teachingLessons - a.teachingLessons)
  }, [draft, subjectById])

  if (workloadQ.isError || dutiesQ.isError) {
    return (
      <SectionErrorState
        title="Could not load staff workload"
        error={workloadQ.error ?? dutiesQ.error}
        isRetrying={workloadQ.isFetching || dutiesQ.isFetching}
        onRetry={() => {
          void workloadQ.refetch()
          void dutiesQ.refetch()
        }}
      />
    )
  }

  if (!draft) return <PageLoader />

  const role = user?.role ?? ''
  const canEdit = HOD_ROLES.has(role)

  const patchRow = (id: string, updater: Partial<EditableWorkloadRow> | ((r: EditableWorkloadRow) => EditableWorkloadRow)) =>
    setDraft((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => {
        if (r.id !== id) return r
        return typeof updater === 'function' ? updater(r) : { ...r, ...updater }
      }),
    }))

  const setSlotTeacher = (row: EditableWorkloadRow, gradeId: string, slot: WorkloadSlot, allocId: string | null, teacherId: string) => {
    patchRow(row.id, (prev) => {
      // Remove legacy unsplit placeholders without gradeId/sectionId once user assigns at section level
      const base = prev.allocations.filter((a) => Boolean(a.gradeId))
      if (!teacherId) {
        if (allocId) {
          return { ...prev, allocations: base.filter((a) => a.id !== allocId) }
        }
        return { ...prev, allocations: base }
      }
      if (allocId && base.some((a) => a.id === allocId)) {
        return {
          ...prev,
          allocations: base.map((a) =>
            a.id === allocId
              ? {
                  ...a,
                  gradeId,
                  sectionId: slot.sectionId,
                  sectionName: slot.label,
                  groupLabel: slot.isGroup ? slot.label : undefined,
                  splitClasses: slot.label,
                  teacherId,
                }
              : a,
          ),
        }
      }
      return {
        ...prev,
        allocations: [
          ...base,
          {
            id: tempId('alloc'),
            gradeId,
            sectionId: slot.sectionId,
            sectionName: slot.label,
            groupLabel: slot.isGroup ? slot.label : undefined,
            splitClasses: slot.label,
            teacherId,
            lessons: slot.defaultLessons,
          },
        ],
      }
    })
  }

  const updateSlotLessons = (row: EditableWorkloadRow, allocId: string, lessons: number) => {
    patchRow(row.id, (prev) => ({
      ...prev,
      allocations: prev.allocations.map((a) => (a.id === allocId ? { ...a, lessons: Math.max(0, lessons) } : a)),
    }))
  }

  const addSlotSplitTeacher = (row: EditableWorkloadRow, gradeId: string, slot: WorkloadSlot) => {
    patchRow(row.id, (prev) => {
      const existingForSlot = prev.allocations.filter((a) => matchAllocationToSlot(a, gradeId, slot))
      const assignedForSlot = existingForSlot.reduce((s, a) => s + (a.lessons || 0), 0)
      const remaining = Math.max(0, slot.defaultLessons - assignedForSlot)
      return {
        ...prev,
        allocations: [
          ...prev.allocations.filter((a) => Boolean(a.gradeId)),
          {
            id: tempId('alloc'),
            gradeId,
            sectionId: slot.sectionId,
            sectionName: slot.label,
            groupLabel: slot.isGroup ? slot.label : undefined,
            splitClasses: slot.label,
            teacherId: '',
            lessons: remaining,
          },
        ],
      }
    })
  }

  const removeAllocation = (row: EditableWorkloadRow, allocId: string) => {
    patchRow(row.id, (prev) => ({
      ...prev,
      allocations: prev.allocations.filter((a) => a.id !== allocId),
    }))
  }

  const overallTotals = divisionGradeTree.divisionPanels.reduce(
    (acc, panel) => {
      for (const item of panel.grades) {
        const gs = summarizeGradeWorkload(item.rows, item.grade, panel.division, subjectById)
        acc.required += gs.required
        acc.assigned += gs.assigned
      }
      return acc
    },
    { required: 0, assigned: 0 },
  )
  for (const unlinkedRow of divisionGradeTree.unlinkedRows) {
    const c = rowComputed(unlinkedRow)
    overallTotals.required += c.totalLessons
    overallTotals.assigned += c.assignedLessons
  }
  const totalWeeklyLessons = overallTotals.required
  const totalAssignedLessons = overallTotals.assigned
  const totalRemainingLessons = Math.max(0, totalWeeklyLessons - totalAssignedLessons)
  const unassignedRowsCount = draft.rows.filter((r) => rowComputed(r).unassigned !== 0).length

  return (
    <div className="space-y-6">
      <StepIntro
        eyebrow="Step 6 · Staff Workload Matrix"
        title="Department workload, split teaching & duties"
        description="Assign teachers per Grade → Subject → Section (or per Class/Group for senior optional subjects). One teacher can handle multiple sections independently, and required vs assigned lessons update live."
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat label="Subjects" value={draft.rows.length} />
        <Stat label="Total Lessons Required" value={`${totalWeeklyLessons} / wk`} />
        <Stat label="Lessons Assigned" value={`${totalAssignedLessons} / ${totalWeeklyLessons}`} />
        <Stat label="Remaining Unassigned" value={`${totalRemainingLessons} / wk`} />
        <Stat label="Additional Duties" value={`${draft.duties.length} duty slot(s)`} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {unassignedRowsCount > 0 ? (
          <p className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/10 px-3 py-1.5 text-xs font-medium text-[var(--color-warning)]">
            <AlertTriangle className="h-4 w-4" />
            {unassignedRowsCount} subject(s) have unassigned or mismatched teacher lesson totals.
          </p>
        ) : (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-success)]">
            <CheckCircle2 className="h-4 w-4" /> All subject lessons are fully distributed across teachers.
          </p>
        )}
        <Button size="sm" variant="outline" onClick={() => sync.mutate()} isLoading={sync.isPending}>
          <RefreshCw className="mr-1.5 h-4 w-4" /> Refresh from Curriculum
        </Button>
      </div>

      {draft.rows.length === 0 && (
        <PrerequisiteNotice
          title="No subjects available for workload allocation yet"
          description="Create subjects and assign weekly lessons in Step 5 to automatically populate the Grade → Subject → Section workload matrix."
          stepId="curriculum"
          actionLabel="Go to Step 5: Curriculum"
        />
      )}

      {divisionGradeTree.divisionPanels.map((panel) => (
        <Panel
          key={panel.id}
          title={panel.title}
          description={`${panel.grades.length} grade(s) · assign teachers per section or senior class/group`}
        >
          <div className="space-y-4">
            {panel.grades.map(({ grade, rows }) => {
              const gradeSummary = summarizeGradeWorkload(rows, grade, panel.division, subjectById)
              const gradeRemaining = gradeSummary.remaining

              return (
                <div
                  key={grade.id}
                  className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)]/40 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-2.5">
                    <div>
                      <h3 className="text-base font-semibold">{grade.name}</h3>
                      <p className="text-xs text-[var(--color-muted)]">
                        {grade.sections.length} section(s): {grade.sections.map((s) => s.name).join(', ') || 'None'}
                        {gradeSummary.groupedOptionNames.length > 0 &&
                          ` · Option group(s) counted once: ${gradeSummary.groupedOptionNames.join(', ')}`}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1 font-medium tabular-nums">
                        Required: <strong>{gradeSummary.required}</strong> / wk
                      </span>
                      <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-card)] px-2.5 py-1 font-medium tabular-nums">
                        Assigned: <strong>{gradeSummary.assigned}</strong>
                      </span>
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-1 font-semibold tabular-nums',
                          gradeRemaining === 0
                            ? 'bg-[var(--color-success)]/15 text-[var(--color-success)]'
                            : 'bg-[var(--color-warning)]/15 text-[var(--color-warning)]',
                        )}
                      >
                        {gradeRemaining === 0
                          ? 'Balanced'
                          : gradeRemaining > 0
                            ? `${gradeRemaining} remaining`
                            : `${Math.abs(gradeRemaining)} over`}
                      </span>
                    </div>
                  </div>

                  {rows.length === 0 ? (
                    <p className="text-xs text-[var(--color-muted)]">
                      No subjects linked to {grade.name} yet. Link subjects in Curriculum to assign teachers.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {rows.map((row) => {
                        const subject = subjectById.get(row.subjectId)
                        if (!subject) return null
                        const dept = subject.departmentId ? deptById.get(subject.departmentId) : undefined
                        const saved = savedById.get(row.id)
                        const hodApproved = Boolean(saved?.hodApproval)
                        const principalApproved = Boolean(saved?.principalApproval)
                        const isDirtyRow =
                          saved &&
                          JSON.stringify({
                            teacherId: saved.teacherId,
                            hoursPerWeek: saved.hoursPerWeek,
                            allocations: (saved.allocations ?? []).filter((a) => Boolean(a.teacherId)),
                            sectionCountOverrides: saved.sectionCountOverrides ?? {},
                            lessonSplitPattern: saved.lessonSplitPattern ?? '',
                          }) !==
                            JSON.stringify({
                              teacherId: row.teacherId,
                              hoursPerWeek: row.hoursPerWeek,
                              allocations: row.allocations.filter((a) => Boolean(a.teacherId)),
                              sectionCountOverrides: row.sectionCountOverrides,
                              lessonSplitPattern: row.lessonSplitPattern,
                            })

                        const { slots, isSeniorOptional, lpw } = buildSlotsForGradeSubject(
                          row,
                          subject,
                          grade,
                          panel.division,
                        )
                        const subRequired = slots.length * lpw
                        const gradeAllocs = row.allocations.filter((a) => a.gradeId === grade.id)
                        const subAssigned = gradeAllocs
                          .filter((a) => Boolean(a.teacherId))
                          .reduce((s, a) => s + (a.lessons || 0), 0)
                        const subRemaining = subRequired - subAssigned
                        const slotTerm = isSeniorOptional ? 'Classes / Groups' : 'Sections'
                        const unitTerm = isSeniorOptional ? 'Class / Group' : 'Section'
                        const legacyUnscopedAllocs = row.allocations.filter((a) => !a.gradeId && Boolean(a.teacherId))

                        return (
                          <div
                            key={`${grade.id}-${row.id}`}
                            className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-3.5 space-y-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-sm">{subject.name}</span>
                                  <span className="rounded bg-[var(--color-background)] px-1.5 py-0.5 text-[11px] font-mono text-[var(--color-muted)]">
                                    {subject.code}
                                  </span>
                                  {subject.requirementType === 'optional' && (
                                    <span className="rounded-full bg-[var(--color-primary)]/15 px-2 py-0.5 text-[11px] font-medium text-[var(--color-secondary)]">
                                      Optional{subject.optionGroup?.trim() ? ` · ${subject.optionGroup.trim()}` : ''}
                                    </span>
                                  )}
                                  {dept && (
                                    <span className="text-xs text-[var(--color-muted)]">
                                      Dept: {dept.name} (HOD: {staffName(staff, dept.hodId)})
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 text-xs text-[var(--color-muted)] tabular-nums">
                                  {slots.length} {slotTerm.toLowerCase()} × {lpw} lessons/wk ={' '}
                                  <strong>{subRequired} required</strong> ·{' '}
                                  <span className={subRemaining === 0 ? 'text-[var(--color-success)] font-medium' : 'text-[var(--color-warning)] font-medium'}>
                                    {subAssigned} assigned
                                    {subRemaining > 0
                                      ? ` (${subRemaining} remaining)`
                                      : subRemaining < 0
                                        ? ` (${Math.abs(subRemaining)} over)`
                                        : ' (Balanced)'}
                                  </span>
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-3">
                                {isSeniorOptional && (
                                  <label className="flex items-center gap-1.5 text-xs">
                                    <span className="text-[var(--color-muted)]">Classes / Groups:</span>
                                    <input
                                      type="number"
                                      min={1}
                                      disabled={!canEdit}
                                      value={row.sectionCountOverrides[grade.id] ?? slots.length}
                                      onChange={(e) =>
                                        patchRow(row.id, {
                                          sectionCountOverrides: {
                                            ...row.sectionCountOverrides,
                                            [grade.id]: Math.max(1, Number(e.target.value) || 1),
                                          },
                                        })
                                      }
                                      className="h-7 w-14 rounded border border-[var(--color-input)] bg-[var(--color-card)] px-2 text-right tabular-nums"
                                    />
                                  </label>
                                )}
                                <label className="flex items-center gap-1.5 text-xs">
                                  <input
                                    type="checkbox"
                                    className="h-3.5 w-3.5 accent-[var(--color-primary)]"
                                    checked={hodApproved}
                                    disabled={!HOD_ROLES.has(role) || !!isDirtyRow || approve.isPending}
                                    onChange={(e) => approve.mutate({ id: row.id, stage: 'hod', approved: e.target.checked })}
                                  />
                                  <span className={hodApproved ? 'font-medium text-[var(--color-success)]' : 'text-[var(--color-muted)]'}>
                                    HOD {hodApproved ? 'Approved' : 'Pending'}
                                  </span>
                                </label>
                                <label className="flex items-center gap-1.5 text-xs">
                                  <input
                                    type="checkbox"
                                    className="h-3.5 w-3.5 accent-[var(--color-primary)]"
                                    checked={principalApproved}
                                    disabled={!PRINCIPAL_ROLES.has(role) || !hodApproved || !!isDirtyRow || approve.isPending}
                                    onChange={(e) => approve.mutate({ id: row.id, stage: 'principal', approved: e.target.checked })}
                                  />
                                  <span className={principalApproved ? 'font-medium text-[var(--color-success)]' : 'text-[var(--color-muted)]'}>
                                    Principal {principalApproved ? 'Approved' : 'Pending'}
                                  </span>
                                </label>
                              </div>
                            </div>

                            {legacyUnscopedAllocs.length > 0 && (
                              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/10 px-3 py-1.5 text-xs">
                                <span>
                                  Legacy unsplit assignment: {legacyUnscopedAllocs.map((a) => `${staffName(staff, a.teacherId)} (${a.lessons}/wk)`).join(', ')}
                                </span>
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      patchRow(row.id, (prev) => ({
                                        ...prev,
                                        allocations: prev.allocations.filter((a) => Boolean(a.gradeId)),
                                      }))
                                    }
                                    className="font-medium text-[var(--color-danger)] hover:underline"
                                  >
                                    Clear legacy split
                                  </button>
                                )}
                              </div>
                            )}

                            {/* Section / Class-Group Teacher Assignment Rows */}
                            <div className="overflow-x-auto rounded-lg border border-[var(--color-border)]/70">
                              <table className="w-full text-xs">
                                <thead>
                                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-background)]/60 text-left text-[var(--color-muted)]">
                                    <th className="px-3 py-1.5 w-36">{unitTerm}</th>
                                    <th className="px-3 py-1.5 min-w-[220px]">Assigned Teacher</th>
                                    <th className="px-3 py-1.5 w-28">Lessons / Wk</th>
                                    <th className="px-3 py-1.5 w-32 text-right">Actions</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {slots.map((slot) => {
                                    const slotAllocs = gradeAllocs.filter((a) => matchAllocationToSlot(a, grade.id, slot))
                                    const renderRows = slotAllocs.length > 0 ? slotAllocs : [null]
                                    return renderRows.map((alloc, allocIdx) => (
                                      <tr
                                        key={`${slot.key}-${alloc?.id ?? 'empty'}-${allocIdx}`}
                                        className="border-t border-[var(--color-border)]/60 first:border-t-0"
                                      >
                                        <td className="px-3 py-1.5 font-medium">
                                          {allocIdx === 0 ? (
                                            <span className="inline-flex items-center rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-0.5 font-semibold">
                                              {slot.label}
                                            </span>
                                          ) : (
                                            <span className="text-[11px] text-[var(--color-muted)] pl-2">↳ Split</span>
                                          )}
                                        </td>
                                        <td className="px-3 py-1.5">
                                          <StaffSelect
                                            className="h-8 text-xs"
                                            disabled={!canEdit}
                                            staff={staff}
                                            value={alloc?.teacherId ?? ''}
                                            placeholder={`Assign ${unitTerm.toLowerCase()} teacher…`}
                                            onChange={(teacherId) =>
                                              setSlotTeacher(row, grade.id, slot, alloc?.id ?? null, teacherId)
                                            }
                                          />
                                        </td>
                                        <td className="px-3 py-1.5">
                                          <TextInput
                                            type="number"
                                            min={0}
                                            disabled={!canEdit || !alloc?.teacherId}
                                            className="h-8 w-20 text-xs text-right tabular-nums"
                                            value={alloc ? alloc.lessons : slot.defaultLessons}
                                            onChange={(e) => {
                                              if (!alloc) return
                                              updateSlotLessons(row, alloc.id, Number(e.target.value) || 0)
                                            }}
                                          />
                                        </td>
                                        <td className="px-3 py-1.5 text-right whitespace-nowrap">
                                          {canEdit && allocIdx === 0 && (
                                            <button
                                              type="button"
                                              onClick={() => addSlotSplitTeacher(row, grade.id, slot)}
                                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-secondary)] hover:underline mr-2"
                                              title={`Split ${slot.label} lessons across multiple teachers`}
                                            >
                                              <Plus className="h-3 w-3" /> Split
                                            </button>
                                          )}
                                          {canEdit && alloc && (
                                            <button
                                              type="button"
                                              onClick={() => removeAllocation(row, alloc.id)}
                                              aria-label={`Clear ${slot.label} assignment`}
                                              className="inline-flex items-center text-[var(--color-muted)] hover:text-[var(--color-danger)]"
                                            >
                                              <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                          )}
                                        </td>
                                      </tr>
                                    ))
                                  })}
                                </tbody>
                              </table>
                            </div>

                            {/* Lesson Split Pattern Footer */}
                            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[var(--color-muted)]">Lesson Split (S/D/d):</span>
                                <TextInput
                                  disabled={!canEdit}
                                  className="h-7 w-24 text-xs font-mono"
                                  value={row.lessonSplitPattern}
                                  placeholder="DSSSS"
                                  onChange={(e) => patchRow(row.id, { lessonSplitPattern: e.target.value })}
                                />
                                {SPLIT_PATTERN_HINTS.slice(0, 3).map((pat) => (
                                  <button
                                    key={pat}
                                    type="button"
                                    disabled={!canEdit}
                                    onClick={() => patchRow(row.id, { lessonSplitPattern: pat })}
                                    className="rounded border border-[var(--color-border)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-muted)] hover:border-[var(--color-primary)]"
                                  >
                                    {pat}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </Panel>
      ))}

      {divisionGradeTree.unlinkedRows.length > 0 && (
        <Panel
          title="Subjects Not Linked to Grades Yet"
          description="Link these subjects to grades in Step 5 (Curriculum) to assign section teachers."
        >
          <div className="space-y-2 text-sm">
            {divisionGradeTree.unlinkedRows.map((row) => {
              const sub = subjectById.get(row.subjectId)
              if (!sub) return null
              return (
                <div key={row.id} className="flex items-center justify-between rounded-lg border border-[var(--color-border)] px-3 py-2">
                  <span>
                    <strong>{sub.name}</strong> ({sub.code}) · {row.hoursPerWeek} lessons/wk default
                  </span>
                  <span className="text-xs text-[var(--color-muted)]">No active grades linked</span>
                </div>
              )
            })}
          </div>
        </Panel>
      )}

      {/* Additional Staff Duties Configuration */}
      <Panel
        title="Additional Staff Duties"
        description="Configure Assembly, Morning Registration, Lunch Duty, Exam Duty, and Substitution/Cover so they appear alongside regular lessons in the Staff Login workload summary."
        actions={
          canEdit && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  duties: [
                    ...prev.duties,
                    {
                      id: tempId('duty'),
                      staffId: staff[0]?.id ?? '',
                      dutyType: 'Assembly',
                      dayPattern: 'Weekly',
                      slotsPerWeek: 1,
                      minutesPerSlot: 20,
                      divisionId: '',
                      notes: '',
                    },
                  ],
                }))
              }
            >
              <Plus className="mr-1 h-4 w-4" /> Add Duty
            </Button>
          )
        }
      >
        {draft.duties.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">No additional duties configured yet.</p>
        ) : (
          <div className="space-y-2">
            {draft.duties.map((duty) => (
              <div
                key={duty.id}
                className="grid gap-2 rounded-xl border border-[var(--color-border)] p-3 sm:grid-cols-[1.2fr_1fr_0.9fr_0.6fr_0.6fr_1fr_auto] sm:items-end"
              >
                <Field label="Staff Member">
                  <StaffSelect
                    staff={staff}
                    disabled={!canEdit}
                    value={duty.staffId}
                    onChange={(staffId) =>
                      setDraft((prev) => ({
                        ...prev,
                        duties: prev.duties.map((d) => (d.id === duty.id ? { ...d, staffId } : d)),
                      }))
                    }
                  />
                </Field>
                <Field label="Duty Type">
                  <NativeSelect
                    disabled={!canEdit}
                    value={duty.dutyType}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        duties: prev.duties.map((d) => (d.id === duty.id ? { ...d, dutyType: e.target.value } : d)),
                      }))
                    }
                    options={DUTY_TYPES.map((t) => ({ value: t, label: t }))}
                  />
                </Field>
                <Field label="Schedule / Days">
                  <TextInput
                    disabled={!canEdit}
                    value={duty.dayPattern ?? ''}
                    placeholder="Mon–Fri / Tue L4"
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        duties: prev.duties.map((d) => (d.id === duty.id ? { ...d, dayPattern: e.target.value } : d)),
                      }))
                    }
                  />
                </Field>
                <Field label="Slots/Wk">
                  <TextInput
                    type="number"
                    min={1}
                    disabled={!canEdit}
                    value={duty.slotsPerWeek}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        duties: prev.duties.map((d) =>
                          d.id === duty.id ? { ...d, slotsPerWeek: Number(e.target.value) || 1 } : d,
                        ),
                      }))
                    }
                  />
                </Field>
                <Field label="Mins">
                  <TextInput
                    type="number"
                    min={5}
                    disabled={!canEdit}
                    value={duty.minutesPerSlot}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        duties: prev.duties.map((d) =>
                          d.id === duty.id ? { ...d, minutesPerSlot: Number(e.target.value) || 15 } : d,
                        ),
                      }))
                    }
                  />
                </Field>
                <Field label="Notes">
                  <TextInput
                    disabled={!canEdit}
                    value={duty.notes ?? ''}
                    placeholder="Optional note"
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        duties: prev.duties.map((d) => (d.id === duty.id ? { ...d, notes: e.target.value } : d)),
                      }))
                    }
                  />
                </Field>
                {canEdit && (
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Remove duty"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        duties: prev.duties.filter((d) => d.id !== duty.id),
                      }))
                    }
                  >
                    <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* Running Totals per Teacher (Staff Login Summary Preview) */}
      {teacherTotals.length > 0 && (
        <Panel
          title="Teacher Running Totals & Staff Login Workload Summary"
          description="Live summary of weekly teaching lessons + additional staff duties per teacher."
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {teacherTotals.map((t) => (
              <div
                key={t.teacherId}
                className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)]/50 p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-sm truncate">{staffName(staff, t.teacherId)}</p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-primary)]/15 px-2 py-0.5 text-xs font-semibold text-[var(--color-secondary)]">
                    <Clock className="h-3 w-3" /> {t.teachingLessons + t.dutySlots} total
                  </span>
                </div>
                <p className="text-xs text-[var(--color-muted)]">
                  Teaching: <strong>{t.teachingLessons}</strong> lessons/wk · Duties: <strong>{t.dutySlots}</strong> slot(s)
                </p>
                {t.subjects.length > 0 && (
                  <p className="text-[11px] text-[var(--color-muted)] truncate">
                    Subjects: {t.subjects.join(', ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        </Panel>
      )}

      {!canEdit && (
        <p className="inline-flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
          <ShieldCheck className="h-4 w-4" /> Read-only view: HOD, Admin, or Principal permissions required to edit workload.
        </p>
      )}
    </div>
  )
}
