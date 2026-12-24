import { useState } from 'react'
import { CheckCircle2, ChevronDown, CircleAlert, CircleDashed, Pencil, SkipForward } from 'lucide-react'
import { Button, PageLoader } from '@/components/ui'
import { APP_NAME } from '@/constants/app'
import { cn } from '@/utils/cn'
import {
  useBellSchedules,
  useBlocks,
  useCurrentYear,
  useDepartments,
  useDivisions,
  useGrades,
  useProfile,
  useRooms,
  useSetupState,
  useStaffDuties,
  useStaffOptions,
  useSubjects,
  useWorkload,
} from '../hooks/useSetupData'
import { Panel, SectionErrorState, Stat, StepIntro } from '../components/fields'
import { useWizardNavigation } from '../components/sectionControllerHooks'
import { STEP_REGISTRY } from '../registry'
import { staffName } from '../utils/setupUtils'
import type { SetupStepId } from '../types'

interface SummarySectionDef {
  stepId: SetupStepId
  title: string
  badge: string
  rows: Array<{ label: string; value: string | number }>
}

export function ReviewSection() {
  const stateQ = useSetupState()
  const profileQ = useProfile()
  const state = stateQ.data
  const profile = profileQ.data
  const { year } = useCurrentYear()
  const { data: divisions = [] } = useDivisions()
  const { data: grades = [] } = useGrades()
  const { data: blocks = [] } = useBlocks()
  const { data: rooms = [] } = useRooms()
  const { data: departments = [] } = useDepartments()
  const { data: subjects = [] } = useSubjects()
  const { data: workload = [] } = useWorkload()
  const { data: duties = [] } = useStaffDuties()
  const { data: schedules = [] } = useBellSchedules()
  const { data: staff = [] } = useStaffOptions()
  const goToStep = useWizardNavigation()

  const [openCards, setOpenCards] = useState<Record<string, boolean>>({
    profile: true,
    year: true,
    structure: true,
    campus: false,
    curriculum: true,
    workload: false,
    timetable: false,
  })

  if (stateQ.isError || profileQ.isError) {
    return (
      <SectionErrorState
        title="Could not load setup summary"
        error={stateQ.error ?? profileQ.error}
        isRetrying={stateQ.isFetching || profileQ.isFetching}
        onRetry={() => {
          void stateQ.refetch()
          void profileQ.refetch()
        }}
      />
    )
  }

  if (!state || !profile) return <PageLoader />

  const sectionsCount = grades.reduce((n, g) => n + g.sections.length, 0)
  const schedule = schedules.find((s) => s.academicYearId === year?.id && !s.divisionId) ?? schedules[0]
  const workingDaysPerWeek = (schedule?.workingDays ?? year?.weekends.map((w) => !w) ?? []).filter(Boolean).length
  const totalWorkloadLessons = workload.reduce((sum, w) => sum + (w.totalLessons || 0), 0)
  const steps = state.steps.filter((s) => s.enabled && s.id !== 'review')

  const cards: SummarySectionDef[] = [
    {
      stepId: 'profile',
      title: 'Step 1 · School Profile & Divisions',
      badge: `${divisions.length} division(s)`,
      rows: [
        { label: 'School Name', value: profile.name || '—' },
        { label: 'Principal', value: staffName(staff, profile.principalId) },
        { label: 'Vice / Deputy Principal Academic', value: staffName(staff, profile.vicePrincipalId) },
        { label: 'Divisions & Syllabuses', value: divisions.map((d) => `${d.name} (${d.syllabuses.join('/')})`).join(', ') || '—' },
      ],
    },
    {
      stepId: 'year',
      title: 'Step 2 · Academic Year, Terms & Holidays',
      badge: year?.label || 'Not set',
      rows: [
        { label: 'Academic Year', value: year?.label ?? '—' },
        { label: 'Terms', value: year?.terms.map((t) => `${t.name} (${t.start} → ${t.end})`).join(' · ') || '—' },
        { label: 'Working Days / Week', value: year ? year.weekends.filter((w) => !w).length : 0 },
        { label: 'Holidays Marked', value: year?.holidays.length ?? 0 },
      ],
    },
    {
      stepId: 'structure',
      title: 'Step 3 · School Structure (Grades & Sections)',
      badge: `${grades.length} grade(s) · ${sectionsCount} section(s)`,
      rows: [
        { label: 'Total Years / Grades', value: grades.length },
        { label: 'Total Sections / Classes', value: sectionsCount },
        { label: 'Fixed Capacity Grades', value: grades.filter((g) => g.capacityMode === 'fixed').length },
        { label: 'Dynamic Capacity Grades', value: grades.filter((g) => g.capacityMode === 'dynamic').length },
      ],
    },
    {
      stepId: 'campus',
      title: 'Step 4 · Campus, Classrooms & Additional Resources',
      badge: `${rooms.length} room(s) / resource(s)`,
      rows: [
        { label: 'Blocks', value: blocks.length },
        { label: 'Classrooms', value: rooms.filter((r) => !r.isSpecial).length },
        { label: 'Additional Resources', value: rooms.filter((r) => r.isSpecial).map((r) => r.code || r.number).join(', ') || '0' },
      ],
    },
    {
      stepId: 'curriculum',
      title: 'Step 5 · Departments, Subjects & Curriculum',
      badge: `${subjects.length} subject(s)`,
      rows: [
        { label: 'Departments', value: departments.map((d) => d.name).join(', ') || 'Direct under divisions' },
        { label: 'Total Subjects', value: subjects.length },
        { label: 'Subjects with Paper Components', value: subjects.filter((s) => s.papers.length > 0).length },
      ],
    },
    {
      stepId: 'workload',
      title: 'Step 6 · Staff Workload & Duties',
      badge: `${totalWorkloadLessons} weekly lessons`,
      rows: [
        { label: 'Workload Entries', value: workload.length },
        { label: 'Total Lessons / Week', value: totalWorkloadLessons },
        { label: 'HOD Approved', value: `${workload.filter((w) => w.hodApproval).length} / ${workload.length}` },
        { label: 'Principal Approved', value: `${workload.filter((w) => w.principalApproval).length} / ${workload.length}` },
        { label: 'Additional Staff Duties', value: duties.length },
      ],
    },
    {
      stepId: 'timetable',
      title: 'Step 7 · Timetable Manager Setup',
      badge: schedule ? `${schedule.lessonsPerDay} slots/day` : 'Not configured',
      rows: [
        { label: 'Schedules Configured', value: schedules.filter((s) => s.academicYearId === year?.id).length },
        { label: 'Working Days / Week', value: workingDaysPerWeek },
        { label: 'Daily Lesson Slots', value: schedule?.lessonsPerDay ?? '—' },
        { label: 'Lesson Duration', value: schedule ? `${schedule.lessonMinutes} min` : '—' },
        { label: 'School Hours', value: schedule ? `${schedule.dayStart} – ${schedule.dayEnd}` : '—' },
      ],
    },
  ]

  return (
    <div className="space-y-6">
      <StepIntro
        eyebrow="Step 8 · Review & Finish"
        title="Review configuration & complete setup"
        description={`Inspect every configured step below, jump back to edit any section, and click Complete Setup to activate the academic year, sync HR Teaching Staff roles, and open the ${APP_NAME} Dashboard.`}
      />

      {/* High-level KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        <Stat label="Divisions" value={divisions.length} />
        <Stat label="Grades" value={grades.length} />
        <Stat label="Sections" value={sectionsCount} />
        <Stat label="Working Days" value={workingDaysPerWeek} />
        <Stat label="Subjects" value={subjects.length} />
        <Stat label="Workload Lessons" value={totalWorkloadLessons} />
        <Stat label="Daily Slots" value={schedule?.lessonsPerDay ?? '—'} />
      </div>

      {/* Step Readiness Checklist */}
      <Panel title="Validation & Step Readiness">
        <ul className="space-y-2">
          {steps.map((step) => {
            const check = state.checks[step.id]
            const Icon =
              step.state === 'done' ? CheckCircle2 : step.state === 'skipped' ? SkipForward : check && !check.ok ? CircleAlert : CircleDashed
            const tone =
              step.state === 'done'
                ? 'text-[var(--color-success)]'
                : check && !check.ok
                  ? 'text-[var(--color-danger)]'
                  : 'text-[var(--color-muted)]'
            return (
              <li key={step.id} className="flex items-start justify-between gap-3 rounded-lg border border-[var(--color-border)]/70 px-3 py-2">
                <div className="flex gap-2.5">
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone}`} />
                  <div>
                    <p className="text-sm font-medium">
                      {STEP_REGISTRY[step.id].label}
                      {!step.required && <span className="ml-2 text-xs text-[var(--color-muted)]">optional</span>}
                      {step.state === 'skipped' && <span className="ml-2 text-xs text-[var(--color-muted)]">skipped</span>}
                    </p>
                    {check && !check.ok && step.state !== 'skipped' && (
                      <ul className="text-xs text-[var(--color-danger)]">
                        {check.messages.map((m) => (
                          <li key={m}>{m}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
                {goToStep && (
                  <Button size="sm" variant="ghost" onClick={() => goToStep(step.id)}>
                    <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      </Panel>

      {/* Collapsible Summary Cards for Steps 1-7 */}
      <div className="space-y-3">
        {cards.map((card) => {
          const isOpen = openCards[card.stepId] ?? true
          return (
            <div key={card.stepId} className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] shadow-sm">
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <button
                  type="button"
                  onClick={() => setOpenCards((prev) => ({ ...prev, [card.stepId]: !isOpen }))}
                  className="flex flex-1 items-center gap-2 text-left"
                >
                  <ChevronDown className={cn('h-4 w-4 text-[var(--color-muted)] transition-transform', isOpen && 'rotate-180')} />
                  <span className="font-semibold text-sm">{card.title}</span>
                  <span className="rounded-full bg-[var(--color-primary)]/15 px-2.5 py-0.5 text-xs font-medium text-[var(--color-secondary)]">
                    {card.badge}
                  </span>
                </button>
                {goToStep && (
                  <Button size="sm" variant="outline" onClick={() => goToStep(card.stepId)}>
                    <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
                  </Button>
                )}
              </div>
              {isOpen && (
                <div className="grid gap-3 border-t border-[var(--color-border)] px-4 py-3 sm:grid-cols-2">
                  {card.rows.map((r) => (
                    <div key={r.label}>
                      <p className="text-xs text-[var(--color-muted)]">{r.label}</p>
                      <p className="text-sm font-medium">{r.value}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
