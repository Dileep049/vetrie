import { useMemo, useState } from 'react'
import { CalendarDays, Clock, Columns3, Plus, Rows3, Trash2 } from 'lucide-react'
import { Button, PageLoader } from '@/components/ui'
import { cn } from '@/utils/cn'
import {
  useBellSchedules,
  useCurrentYear,
  useDepartments,
  useDivisions,
  useGrades,
  useRooms,
  useStaffOptions,
  useSubjects,
  useWorkload,
} from '../hooks/useSetupData'
import { Field, NativeSelect, Panel, PrerequisiteNotice, Stat, StepIntro, TextInput } from '../components/fields'
import { useDraft, useSaveRunner, useSectionController } from '../components/SectionController'
import { breakMinutes, isTemp, syncCollection, tempId, toMinutes, toTime, WEEKDAY_LABELS } from '../utils/setupUtils'
import type { BellSchedule, BreakSlot, DayTiming, TimetableDisplayPreferences } from '../types'

function defaultDayTimings(dayStart = '08:00', dayEnd = '15:30', weekends?: boolean[]): DayTiming[] {
  return Array.from({ length: 7 }, (_, i) => ({
    dayIndex: i,
    enabled: weekends ? !weekends[i] : i < 5,
    dayStart,
    dayEnd,
  }))
}

function defaultSchedule(academicYearId: string, divisionId = '', name = 'Default', weekends?: boolean[]): BellSchedule {
  const workingDays = weekends ? weekends.map((w) => !w) : [true, true, true, true, true, false, false]
  return {
    id: tempId('bell'),
    academicYearId,
    divisionId,
    name,
    dayStart: '08:00',
    dayEnd: '15:30',
    lessonsPerDay: 8,
    lessonMinutes: 40,
    breaks: [
      { id: tempId('brk'), label: 'Short Break', start: '10:00', end: '10:15' },
      { id: tempId('brk'), label: 'Lunch Break', start: '12:15', end: '13:00' },
    ],
    assemblySlot: 'School Assembly',
    assemblyMinutes: 20,
    workingDays,
    dayTimings: defaultDayTimings('08:00', '15:30', weekends),
    clockFormat: '12h',
    assemblyMode: 'school',
    assemblyDayIndex: 0,
    assemblyPeriod: 0,
    displayPreferences: {
      format: 'horizontal',
      mode: 'code',
      showSubject: true,
      showTeacher: true,
      showRoom: true,
      showClass: true,
      showResource: true,
    },
  }
}

function formatClock(t: string, fmt: '12h' | '24h' = '24h'): string {
  if (!t || !t.includes(':')) return t
  if (fmt === '24h') return t
  const [hRaw, mRaw] = t.split(':').map(Number)
  const h = hRaw || 0
  const m = mRaw || 0
  const suffix = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`
}

function shortTeacherName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/)
  if (parts.length <= 1) return fullName || 'TBA'
  return `${parts[0]} ${parts[parts.length - 1][0]}.`
}

interface GeneratedSlot {
  code: string
  label: string
  start: string
  end: string
  kind: 'lesson' | 'break' | 'assembly'
  lessonNumber?: number
}

function generateDaySlots(schedule: BellSchedule, dayStartOverride?: string): GeneratedSlot[] {
  const slots: GeneratedSlot[] = []
  let cursor = toMinutes(dayStartOverride || schedule.dayStart)
  const assemblyMin = schedule.assemblyMinutes || 20
  const hasAssembly = Boolean(schedule.assemblySlot?.trim())
  const assemblyPeriod = schedule.assemblyPeriod ?? 0

  if (hasAssembly && assemblyPeriod === 0) {
    slots.push({
      code: 'ASM',
      label: schedule.assemblySlot || 'Assembly',
      start: toTime(cursor),
      end: toTime(cursor + assemblyMin),
      kind: 'assembly',
    })
    cursor += assemblyMin
  }

  const pendingBreaks = [...schedule.breaks]
    .filter((b) => toMinutes(b.end) > toMinutes(b.start))
    .sort((a, b) => toMinutes(a.start) - toMinutes(b.start))

  const lessons = Math.max(1, Math.min(schedule.lessonsPerDay || 8, 14))
  const lessonMinutes = Math.max(10, schedule.lessonMinutes || 40)

  for (let p = 1; p <= lessons; p += 1) {
    while (pendingBreaks.length > 0 && toMinutes(pendingBreaks[0].start) < cursor + lessonMinutes) {
      const brk = pendingBreaks.shift()!
      const start = Math.max(cursor, toMinutes(brk.start))
      const end = start + breakMinutes(brk)
      slots.push({
        code: brk.label.toLowerCase().includes('lunch') ? 'LUNCH' : 'BRK',
        label: brk.label,
        start: toTime(start),
        end: toTime(end),
        kind: 'break',
      })
      cursor = end
    }
    slots.push({
      code: `L${p}`,
      label: `L${p}`,
      start: toTime(cursor),
      end: toTime(cursor + lessonMinutes),
      kind: 'lesson',
      lessonNumber: p,
    })
    cursor += lessonMinutes
  }
  return slots
}

function breakProblems(s: BellSchedule): string[] {
  const out: string[] = []
  const start = toMinutes(s.dayStart)
  const end = toMinutes(s.dayEnd)
  if (end <= start) out.push('School end time must be after start time.')
  const sorted = [...s.breaks].sort((a, b) => toMinutes(a.start) - toMinutes(b.start))
  sorted.forEach((b, i) => {
    if (!b.label.trim()) out.push('Every break needs a name.')
    if (toMinutes(b.end) <= toMinutes(b.start)) out.push(`${b.label}: must end after it starts.`)
    if (toMinutes(b.start) < start || toMinutes(b.end) > end) out.push(`${b.label}: falls outside school hours.`)
    if (i > 0 && toMinutes(b.start) < toMinutes(sorted[i - 1].end)) out.push(`${b.label}: overlaps ${sorted[i - 1].label}.`)
  })
  const slots = generateDaySlots(s)
  const finish = slots.length ? slots[slots.length - 1].end : s.dayStart
  if (finish > s.dayEnd) out.push(`Generated schedule runs until ${finish}, past the ${s.dayEnd} end time.`)
  return out
}

export function BellScheduleSection() {
  const { year, isLoading: yearLoading } = useCurrentYear()
  const schedulesQ = useBellSchedules()
  const { data: divisions = [] } = useDivisions()
  const { data: grades = [] } = useGrades()
  const { data: subjects = [] } = useSubjects()
  const { data: departments = [] } = useDepartments()
  const { data: workload = [] } = useWorkload()
  const { data: rooms = [] } = useRooms()
  const { data: staff = [] } = useStaffOptions()

  const [activeId, setActiveId] = useState<string | null>(null)
  const [bulkStart, setBulkStart] = useState('08:00')
  const [bulkEnd, setBulkEnd] = useState('15:10')
  const [bulkSelectedDays, setBulkSelectedDays] = useState<boolean[]>([true, true, true, true, true, false, false])
  const [previewTab, setPreviewTab] = useState<'student' | 'staff' | 'department'>('student')

  const source = useMemo<BellSchedule[] | undefined>(() => {
    if (yearLoading || !schedulesQ.data) return undefined
    if (!year) return []
    const forYear = schedulesQ.data.filter((s) => s.academicYearId === year.id)
    const normalized = forYear.map((s) => ({
      ...s,
      workingDays: s.workingDays?.length === 7 ? s.workingDays : (year.weekends?.map((w) => !w) ?? [true, true, true, true, true, false, false]),
      dayTimings:
        s.dayTimings?.length === 7
          ? s.dayTimings
          : defaultDayTimings(s.dayStart, s.dayEnd, year.weekends),
      clockFormat: s.clockFormat ?? '12h',
      assemblyMode: s.assemblyMode ?? 'school',
      assemblyDayIndex: s.assemblyDayIndex ?? 0,
      assemblyPeriod: s.assemblyPeriod ?? 0,
      displayPreferences: {
        format: 'horizontal',
        mode: 'code',
        showSubject: true,
        showTeacher: true,
        showRoom: true,
        showClass: true,
        showResource: true,
        ...(s.displayPreferences ?? {}),
      } as TimetableDisplayPreferences,
    }))
    return normalized.some((s) => !s.divisionId)
      ? normalized
      : [defaultSchedule(year.id, '', 'School Default', year.weekends), ...normalized]
  }, [year, yearLoading, schedulesQ.data])

  const { draft, setDraft, dirty, reload } = useDraft(source, 'timetable')
  const run = useSaveRunner(reload)
  const hasUnsaved = !!draft?.some((s) => isTemp(s.id))

  useSectionController(
    () =>
      run(async () => {
        if (!draft || !year) return
        const saved = (schedulesQ.data ?? []).filter((s) => s.academicYearId === year.id)
        await syncCollection('bellSchedules', saved, draft, (s) => ({
          ...s,
          breaks: s.breaks.map((b) => ({ ...b, id: isTemp(b.id) ? '' : b.id })),
        }))
      }, 'Timetable manager settings saved'),
    dirty || hasUnsaved,
    draft,
  )

  const sampleEntries = useMemo(() => {
    const firstGrade = grades[0]
    const firstSection = firstGrade?.sections[0]
    const classSectionLabel = firstGrade && firstSection ? `${firstGrade.name} ${firstSection.name}` : '6A'
    const defaultClassroom =
      rooms.find((r) => r.sectionId === firstSection?.id)?.number ??
      rooms.find((r) => !r.isSpecial)?.number ??
      'R-101'

    const list = subjects.slice(0, 8).map((sub, idx) => {
      const wl = workload.find((w) => w.subjectId === sub.id)
      const tid = wl?.allocations?.[0]?.teacherId || wl?.teacherId || sub.leadId || staff[idx % Math.max(1, staff.length)]?.id || ''
      const teacherFull = staff.find((st) => st.id === tid)?.name ?? 'Faculty'
      const resCode = wl?.resourceRequirements?.[0]?.code ?? ''
      const dept = departments.find((d) => d.id === sub.departmentId)?.name ?? 'General'
      return {
        subjectCode: sub.code,
        subjectName: sub.name,
        teacherShort: shortTeacherName(teacherFull),
        teacherFull,
        room: defaultClassroom,
        classSection: classSectionLabel,
        resource: resCode,
        department: dept,
      }
    })

    if (!list.length) {
      return [
        { subjectCode: 'ENG', subjectName: 'English', teacherShort: 'Bharathi', teacherFull: 'Bharathi', room: 'A-101', classSection: '6A', resource: '', department: 'English' },
        { subjectCode: 'MTH', subjectName: 'Mathematics', teacherShort: 'Dileep K.', teacherFull: 'Dileep Kumar', room: 'A-102', classSection: '6A', resource: 'MATH-LAB', department: 'Mathematics' },
        { subjectCode: 'PHY', subjectName: 'Physics', teacherShort: 'Manoj K.', teacherFull: 'Manoj Kumar', room: 'B-201', classSection: '9A', resource: 'PHY-LAB', department: 'Sciences' },
      ]
    }
    return list
  }, [grades, rooms, subjects, workload, staff, departments])

  if (!draft) return <PageLoader />
  if (!year) {
    return (
      <div className="space-y-6">
        <StepIntro
          eyebrow="Step 7 · Timetable Manager Setup"
          title="Working days, division breaks, assembly & live timetable preview"
          description="Configure Mon–Sun working days, per-day timings with bulk update, 12h/24h clock toggle, division-wise breaks, school-wide or division-wise assembly slots, and live preview."
        />
        <PrerequisiteNotice
          title="No Academic Year saved yet"
          description="Set up and save an Academic Year in Step 2 first so bell schedules and working days can link to it."
          stepId="year"
          actionLabel="Go to Step 2: Academic Year"
        />
      </div>
    )
  }

  const current = draft.find((s) => s.id === activeId) ?? draft.find((s) => !s.divisionId) ?? draft[0]
  const patch = (p: Partial<BellSchedule>) =>
    setDraft((list) => list.map((s) => (s.id === current.id ? { ...s, ...p } : s)))
  const patchBreak = (id: string, p: Partial<BreakSlot>) =>
    patch({ breaks: current.breaks.map((b) => (b.id === id ? { ...b, ...p } : b)) })
  const patchDisplay = (p: Partial<TimetableDisplayPreferences>) =>
    patch({ displayPreferences: { ...(current.displayPreferences ?? {}), ...p } })

  const workingDays = current.workingDays ?? [true, true, true, true, true, false, false]
  const dayTimings = current.dayTimings ?? defaultDayTimings(current.dayStart, current.dayEnd, year.weekends)
  const clockFmt = current.clockFormat ?? '12h'
  const prefs = current.displayPreferences ?? {
    format: 'horizontal',
    mode: 'code',
    showSubject: true,
    showTeacher: true,
    showRoom: true,
    showClass: true,
    showResource: true,
  }

  const activeDayIndices = WEEKDAY_LABELS.map((_, i) => i).filter((i) => workingDays[i])
  const slots = generateDaySlots(current)
  const problems = breakProblems(current)
  const freeDivisions = divisions.filter((d) => !draft.some((s) => s.divisionId === d.id))

  const applyBulkTimings = () => {
    const nextTimings = dayTimings.map((dt, idx) =>
      bulkSelectedDays[idx] ? { ...dt, dayStart: bulkStart, dayEnd: bulkEnd } : dt,
    )
    patch({ dayStart: bulkStart, dayEnd: bulkEnd, dayTimings: nextTimings })
  }

  const renderCell = (dayIdx: number, slot: GeneratedSlot, slotIdx: number) => {
    const isAssemblyHere =
      Boolean(current.assemblySlot?.trim()) &&
      (slot.kind === 'assembly' ||
        (slot.kind === 'lesson' &&
          slot.lessonNumber === current.assemblyPeriod &&
          (current.assemblyDayIndex === -1 || current.assemblyDayIndex === dayIdx)))

    if (isAssemblyHere) {
      return (
        <div className="rounded-lg bg-[var(--color-primary)]/20 px-2 py-1.5 text-center text-xs font-semibold text-[var(--color-secondary)]">
          {current.assemblySlot || 'Assembly'}
        </div>
      )
    }

    if (slot.kind === 'break') {
      return (
        <div className="rounded-lg bg-[var(--color-background)] px-2 py-1.5 text-center text-[11px] font-medium italic text-[var(--color-muted)]">
          {slot.label}
        </div>
      )
    }

    const entry = sampleEntries[(dayIdx * 3 + slotIdx) % sampleEntries.length]
    const useCode = (prefs.mode ?? 'code') === 'code'
    const subjectText = useCode ? entry.subjectCode : entry.subjectName
    const teacherText = useCode ? entry.teacherShort : entry.teacherFull

    return (
      <div className="space-y-0.5 rounded-lg border border-[var(--color-border)]/70 bg-[var(--color-card)] px-2 py-1.5 text-[11px]">
        {previewTab === 'staff' && prefs.showClass !== false && (
          <p className="font-bold text-[var(--color-secondary)]">{entry.classSection}</p>
        )}
        {prefs.showSubject !== false && (
          <p className="font-semibold text-[var(--color-foreground)] truncate">{subjectText}</p>
        )}
        {previewTab !== 'staff' && prefs.showTeacher !== false && (
          <p className="text-[var(--color-muted)] truncate">{teacherText}</p>
        )}
        <div className="flex flex-wrap items-center gap-1 text-[10px] text-[var(--color-muted)]">
          {prefs.showRoom !== false && <span>Rm {entry.room}</span>}
          {prefs.showResource !== false && entry.resource && (
            <span className="rounded bg-[var(--color-primary)]/15 px-1 text-[var(--color-secondary)]">
              {entry.resource}
            </span>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <StepIntro
        eyebrow="Step 7 · Timetable Manager Setup"
        title="Working days, division breaks, assembly & live timetable preview"
        description="Configure Mon–Sun working days, per-day timings with bulk update, 12h/24h display, division-wise breaks, school-wide or division-wise assembly slots, and customize Student, Staff, and Department timetable views."
      />

      {/* Schedule Selector (School Default vs Division-Wise) */}
      <div className="flex flex-wrap items-center gap-2">
        {draft.map((s) => (
          <Button key={s.id} size="sm" variant={s.id === current.id ? 'default' : 'outline'} onClick={() => setActiveId(s.id)}>
            {s.divisionId ? divisions.find((d) => d.id === s.divisionId)?.name ?? s.name : 'School Default'}
          </Button>
        ))}
        {freeDivisions.length > 0 && (
          <NativeSelect
            className="h-8 w-56 text-xs"
            value=""
            placeholder="+ Add division-wise schedule…"
            onChange={(e) => {
              const d = divisions.find((x) => x.id === e.target.value)
              if (!d) return
              const base = draft.find((s) => !s.divisionId) ?? defaultSchedule(year.id, '', 'Default', year.weekends)
              const next: BellSchedule = {
                ...structuredClone(base),
                id: tempId('bell'),
                divisionId: d.id,
                name: d.name,
                assemblyMode: 'division',
              }
              next.breaks = next.breaks.map((b) => ({ ...b, id: tempId('brk') }))
              setDraft((list) => [...list, next])
              setActiveId(next.id)
            }}
            options={freeDivisions.map((d) => ({ value: d.id, label: d.name }))}
          />
        )}
        {current.divisionId && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setDraft((list) => list.filter((s) => s.id !== current.id))
              setActiveId(null)
            }}
          >
            <Trash2 className="h-4 w-4 text-[var(--color-danger)]" /> Remove Division Schedule
          </Button>
        )}
      </div>

      {/* Working Days + Lesson Duration + Clock Format */}
      <Panel
        title="Working days & lesson parameters"
        actions={
          <div className="inline-flex rounded-lg border border-[var(--color-border)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => patch({ clockFormat: '12h' })}
              className={cn(
                'rounded-md px-2.5 py-1 font-medium',
                clockFmt === '12h' ? 'bg-[var(--color-primary)] text-[var(--color-dark)]' : 'text-[var(--color-muted)]',
              )}
            >
              12-hour (AM/PM)
            </button>
            <button
              type="button"
              onClick={() => patch({ clockFormat: '24h' })}
              className={cn(
                'rounded-md px-2.5 py-1 font-medium',
                clockFmt === '24h' ? 'bg-[var(--color-primary)] text-[var(--color-dark)]' : 'text-[var(--color-muted)]',
              )}
            >
              24-hour (08:00)
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <Field label="Working Days (Mon–Sun)">
            <div className="flex flex-wrap gap-2 pt-1">
              {WEEKDAY_LABELS.map((day, idx) => {
                const checked = workingDays[idx]
                return (
                  <label
                    key={day}
                    className={cn(
                      'flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors',
                      checked
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/15'
                        : 'border-[var(--color-border)] text-[var(--color-muted)]',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[var(--color-primary)]"
                      checked={checked}
                      onChange={(e) => {
                        const nextDays = workingDays.map((v, j) => (j === idx ? e.target.checked : v))
                        const nextTimings = dayTimings.map((dt, j) => (j === idx ? { ...dt, enabled: e.target.checked } : dt))
                        patch({ workingDays: nextDays, dayTimings: nextTimings })
                      }}
                    />
                    {day}
                  </label>
                )
              })}
            </div>
          </Field>

          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Default Start Time">
              <TextInput type="time" value={current.dayStart} onChange={(e) => patch({ dayStart: e.target.value })} />
            </Field>
            <Field label="Default End Time">
              <TextInput type="time" value={current.dayEnd} onChange={(e) => patch({ dayEnd: e.target.value })} />
            </Field>
            <Field label="Lessons per Day">
              <TextInput
                type="number"
                min={1}
                max={14}
                value={current.lessonsPerDay}
                onChange={(e) => patch({ lessonsPerDay: Number(e.target.value) || 1 })}
              />
            </Field>
            <Field label="Lesson Duration (min)">
              <TextInput
                type="number"
                min={15}
                value={current.lessonMinutes}
                onChange={(e) => patch({ lessonMinutes: Number(e.target.value) || 40 })}
              />
            </Field>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Stat label="Active Working Days" value={activeDayIndices.length} />
            <Stat label="Daily Slots" value={`${current.lessonsPerDay} lessons`} />
            <Stat label="Weekly Capacity" value={`${current.lessonsPerDay * activeDayIndices.length} lessons`} />
          </div>
        </div>
      </Panel>

      {/* Per-Day Timings & Bulk Update */}
      <Panel title="School timings per day & bulk update" description="Customize start/end times per day or bulk-apply timings across selected days.">
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)]/60 p-3">
          <Field label="Bulk Start">
            <TextInput type="time" className="h-9" value={bulkStart} onChange={(e) => setBulkStart(e.target.value)} />
          </Field>
          <Field label="Bulk End">
            <TextInput type="time" className="h-9" value={bulkEnd} onChange={(e) => setBulkEnd(e.target.value)} />
          </Field>
          <div className="space-y-1">
            <span className="block text-xs font-medium text-[var(--color-muted)]">Apply to days</span>
            <div className="flex flex-wrap gap-1">
              {WEEKDAY_LABELS.map((day, idx) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setBulkSelectedDays((prev) => prev.map((v, j) => (j === idx ? !v : v)))}
                  className={cn(
                    'rounded-md border px-2 py-1 text-xs font-medium',
                    bulkSelectedDays[idx]
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/20'
                      : 'border-[var(--color-border)] text-[var(--color-muted)]',
                  )}
                >
                  {day}
                </button>
              ))}
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={applyBulkTimings}>
            <Clock className="mr-1.5 h-4 w-4" /> Bulk Update
          </Button>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {dayTimings.map((dt) => {
            if (!workingDays[dt.dayIndex]) return null
            return (
              <div key={dt.dayIndex} className="rounded-xl border border-[var(--color-border)] p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>{WEEKDAY_LABELS[dt.dayIndex]}</span>
                  <span className="text-[var(--color-muted)]">
                    {formatClock(dt.dayStart, clockFmt)} – {formatClock(dt.dayEnd, clockFmt)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <TextInput
                    type="time"
                    className="h-8 text-xs"
                    value={dt.dayStart}
                    onChange={(e) =>
                      patch({
                        dayTimings: dayTimings.map((x) =>
                          x.dayIndex === dt.dayIndex ? { ...x, dayStart: e.target.value } : x,
                        ),
                      })
                    }
                  />
                  <TextInput
                    type="time"
                    className="h-8 text-xs"
                    value={dt.dayEnd}
                    onChange={(e) =>
                      patch({
                        dayTimings: dayTimings.map((x) =>
                          x.dayIndex === dt.dayIndex ? { ...x, dayEnd: e.target.value } : x,
                        ),
                      })
                    }
                  />
                </div>
              </div>
            )
          })}
        </div>
      </Panel>

      {/* Breaks (Division-Wise) & School Assembly */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          title="Breaks (Division-Wise)"
          description="Short Break, Lunch Break, and any Custom Breaks for this schedule."
          actions={
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                patch({ breaks: [...current.breaks, { id: tempId('brk'), label: 'Custom Break', start: '14:00', end: '14:15' }] })
              }
            >
              <Plus className="h-4 w-4" /> Break
            </Button>
          }
        >
          {current.breaks.map((b) => (
            <div key={b.id} className="grid gap-2 sm:grid-cols-[1.3fr_1fr_1fr_auto] sm:items-end">
              <Field label="Break Name">
                <TextInput value={b.label} onChange={(e) => patchBreak(b.id, { label: e.target.value })} />
              </Field>
              <Field label="Start">
                <TextInput type="time" value={b.start} onChange={(e) => patchBreak(b.id, { start: e.target.value })} />
              </Field>
              <Field label="End">
                <TextInput type="time" value={b.end} onChange={(e) => patchBreak(b.id, { end: e.target.value })} />
              </Field>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Remove break"
                onClick={() => patch({ breaks: current.breaks.filter((x) => x.id !== b.id) })}
              >
                <Trash2 className="h-4 w-4 text-[var(--color-danger)]" />
              </Button>
            </div>
          ))}
          {problems.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-xs text-[var(--color-danger)]">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="School Assembly Slot" description="Choose a common school-wide slot or division-wise assembly slot (e.g. Primary Monday L3).">
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={(current.assemblyMode ?? 'school') === 'school' ? 'default' : 'outline'}
              onClick={() => patch({ assemblyMode: 'school' })}
            >
              Common School-Wide
            </Button>
            <Button
              size="sm"
              variant={current.assemblyMode === 'division' ? 'default' : 'outline'}
              onClick={() => patch({ assemblyMode: 'division' })}
            >
              Division-Wise Slot
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Assembly Label" hint="Leave empty for no assembly.">
              <TextInput value={current.assemblySlot} onChange={(e) => patch({ assemblySlot: e.target.value })} />
            </Field>
            <Field label="Duration (min)">
              <TextInput
                type="number"
                min={0}
                value={current.assemblyMinutes}
                disabled={!current.assemblySlot}
                onChange={(e) => patch({ assemblyMinutes: Number(e.target.value) || 0 })}
              />
            </Field>
            <Field label="Assembly Day">
              <NativeSelect
                value={String(current.assemblyDayIndex ?? 0)}
                onChange={(e) => patch({ assemblyDayIndex: Number(e.target.value) })}
                options={[
                  { value: '-1', label: 'Every Working Day' },
                  ...WEEKDAY_LABELS.map((d, i) => ({ value: String(i), label: d })),
                ]}
              />
            </Field>
            <Field label="Assembly Slot">
              <NativeSelect
                value={String(current.assemblyPeriod ?? 0)}
                onChange={(e) => patch({ assemblyPeriod: Number(e.target.value) })}
                options={[
                  { value: '0', label: 'Before Period 1 (Morning)' },
                  ...Array.from({ length: current.lessonsPerDay || 8 }, (_, i) => ({
                    value: String(i + 1),
                    label: `Lesson L${i + 1}`,
                  })),
                ]}
              />
            </Field>
          </div>
        </Panel>
      </div>

      {/* Auto-Generated Timetable Preview & Display Controls */}
      <Panel
        title="Auto-Generated Timetable Preview & Display Controls"
        description="Customize layout orientation, view perspective, visible cell fields, and Code vs Full Name formatting."
        actions={
          <div className="flex flex-wrap gap-2">
            <div className="inline-flex rounded-lg border border-[var(--color-border)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => patchDisplay({ format: 'horizontal' })}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium',
                  prefs.format !== 'vertical' ? 'bg-[var(--color-primary)] text-[var(--color-dark)]' : 'text-[var(--color-muted)]',
                )}
              >
                <Columns3 className="h-3.5 w-3.5" /> Horizontal
              </button>
              <button
                type="button"
                onClick={() => patchDisplay({ format: 'vertical' })}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium',
                  prefs.format === 'vertical' ? 'bg-[var(--color-primary)] text-[var(--color-dark)]' : 'text-[var(--color-muted)]',
                )}
              >
                <Rows3 className="h-3.5 w-3.5" /> Vertical
              </button>
            </div>
            <div className="inline-flex rounded-lg border border-[var(--color-border)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => patchDisplay({ mode: 'code' })}
                className={cn(
                  'rounded-md px-2.5 py-1 font-medium',
                  (prefs.mode ?? 'code') === 'code' ? 'bg-[var(--color-secondary)] text-white' : 'text-[var(--color-muted)]',
                )}
              >
                Code
              </button>
              <button
                type="button"
                onClick={() => patchDisplay({ mode: 'name' })}
                className={cn(
                  'rounded-md px-2.5 py-1 font-medium',
                  prefs.mode === 'name' ? 'bg-[var(--color-secondary)] text-white' : 'text-[var(--color-muted)]',
                )}
              >
                Full Name
              </button>
            </div>
          </div>
        }
      >
        {/* View Tabs + Field Tick-Marks */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-3">
          <div className="flex gap-1.5">
            {(
              [
                { id: 'student', label: 'Student View' },
                { id: 'staff', label: 'Staff View' },
                { id: 'department', label: 'Department View' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPreviewTab(tab.id)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                  previewTab === tab.id
                    ? 'bg-[var(--color-sidebar)] text-[var(--color-primary)]'
                    : 'border border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-foreground)]',
                )}
              >
                <CalendarDays className="mr-1.5 inline h-3.5 w-3.5" />
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-medium text-[var(--color-muted)]">Show fields:</span>
            {(
              [
                { key: 'showSubject', label: 'Subject' },
                { key: 'showTeacher', label: 'Teacher' },
                { key: 'showRoom', label: 'Classroom No.' },
                { key: 'showClass', label: 'Class & Section' },
                { key: 'showResource', label: 'Resource' },
              ] as const
            ).map((chk) => (
              <label key={chk.key} className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 accent-[var(--color-primary)]"
                  checked={prefs[chk.key] !== false}
                  onChange={(e) => patchDisplay({ [chk.key]: e.target.checked })}
                />
                <span>{chk.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Timetable Grid */}
        <div className="overflow-x-auto">
          {prefs.format !== 'vertical' ? (
            <table className="w-full min-w-[780px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-left text-[var(--color-muted)]">
                  <th className="py-2 pr-3 font-semibold">Day</th>
                  {slots.map((slot, i) => (
                    <th key={`${slot.code}-${i}`} className="px-1.5 py-2 text-center font-semibold">
                      <div>{slot.label}</div>
                      <div className="text-[10px] font-normal tabular-nums">
                        {formatClock(slot.start, clockFmt)}–{formatClock(slot.end, clockFmt)}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {activeDayIndices.map((dayIdx) => (
                  <tr key={dayIdx} className="border-t border-[var(--color-border)]">
                    <td className="py-2 pr-3 font-semibold">{WEEKDAY_LABELS[dayIdx]}</td>
                    {slots.map((slot, slotIdx) => (
                      <td key={`${dayIdx}-${slotIdx}`} className="p-1 align-top">
                        {renderCell(dayIdx, slot, slotIdx)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-[720px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-left text-[var(--color-muted)]">
                  <th className="py-2 pr-3 font-semibold">Slot / Time</th>
                  {activeDayIndices.map((dayIdx) => (
                    <th key={dayIdx} className="px-2 py-2 text-center font-semibold">
                      {WEEKDAY_LABELS[dayIdx]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {slots.map((slot, slotIdx) => (
                  <tr key={`${slot.code}-${slotIdx}`} className="border-t border-[var(--color-border)]">
                    <td className="py-2 pr-3 whitespace-nowrap">
                      <span className="font-semibold">{slot.label}</span>
                      <span className="block text-[10px] tabular-nums text-[var(--color-muted)]">
                        {formatClock(slot.start, clockFmt)} – {formatClock(slot.end, clockFmt)}
                      </span>
                    </td>
                    {activeDayIndices.map((dayIdx) => (
                      <td key={`${slotIdx}-${dayIdx}`} className="p-1 align-top">
                        {renderCell(dayIdx, slot, slotIdx)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Panel>
    </div>
  )
}
