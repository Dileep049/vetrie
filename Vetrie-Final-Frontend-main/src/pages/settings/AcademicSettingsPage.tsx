import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { RotateCcw, Save } from 'lucide-react'
import { Button, Card, CardContent, PageLoader } from '@/components/ui'
import { cn } from '@/utils/cn'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { SectionHost } from '@/features/setup/components/SectionController'
import { StepConfigEditor, completeSteps, stepConfigProblems } from '@/features/setup/components/StepConfigEditor'
import { useSetupMutations, useSetupState } from '@/features/setup/hooks/useSetupData'
import { scopeQuery, useSchoolScope } from '@/features/setup/hooks/useSchoolScope'
import { STEP_REGISTRY } from '@/features/setup/registry'
import { Panel, StepIntro } from '@/features/setup/components/fields'
import type { SetupStepConfig, SetupStepId } from '@/features/setup/types'

const SECTION_STEPS: SetupStepId[] = ['profile', 'year', 'structure', 'campus', 'curriculum', 'workload', 'timetable']
const STEPS_TAB = 'steps'

export default function AcademicSettingsPage() {
  const { section } = useParams()
  const { user } = useAuth()
  const { scope, missingScope } = useSchoolScope()
  const query = scopeQuery(scope)
  const isHod = user?.role === 'hod'

  const tabs = [
    ...SECTION_STEPS.filter((id) => !isHod || id === 'workload').map((id) => ({
      slug: STEP_REGISTRY[id].settingsSlug!,
      label: STEP_REGISTRY[id].label,
      step: id as SetupStepId | null,
    })),
    ...(isHod ? [] : [{ slug: STEPS_TAB, label: 'Setup steps', step: null }]),
  ]

  if (missingScope) {
    return (
      <Card>
        <CardContent className="space-y-3 p-8 text-center">
          <p className="font-semibold">Choose a school</p>
          <p className="text-sm text-[var(--color-muted)]">Open academic settings from a school's actions on the Schools page.</p>
          <Button asChild>
            <Link to="/super-admin/schools">Go to Schools</Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  const active = tabs.find((t) => t.slug === section)
  if (!active) return <Navigate to={`/settings/academic/${tabs[0].slug}${query}`} replace />

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] px-5 py-4 shadow-[var(--shadow-sm)]">
        <div className="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-[image:var(--color-brand-gradient)]" />
        <div className="pl-1">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-foreground)]">Academic setup</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">Everything configured during school setup, editable at any time.</p>
        </div>
      </div>

      <nav className="flex gap-1.5 overflow-x-auto rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-1.5">
        {tabs.map((t) => (
          <Link
            key={t.slug}
            to={`/settings/academic/${t.slug}${query}`}
            className={cn(
              'whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-semibold transition-all',
              t.slug === active.slug
                ? 'bg-[image:var(--color-brand-gradient-r)] text-white shadow-sm'
                : 'text-[var(--color-muted)] hover:bg-[var(--color-card)] hover:text-[var(--color-foreground)]',
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {active.step ? <SectionEditor key={`${scope?.schoolId ?? 'self'}-${active.step}`} step={active.step} /> : <StepOverridesEditor />}
    </div>
  )
}

function SectionEditor({ step }: { step: SetupStepId }) {
  const [version, setVersion] = useState(0)
  const Section = STEP_REGISTRY[step].Section

  return (
    <SectionHost>
      {(controller) => (
        <div className="space-y-6 pb-24">
          <Section key={version} />
          {controller && (
            <div className="sticky bottom-4 z-10 flex items-center justify-end gap-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)]/95 p-3 shadow-lg backdrop-blur">
              {controller.dirty && <span className="mr-auto text-xs text-[var(--color-warning)]">Unsaved changes</span>}
              <Button variant="ghost" disabled={!controller.dirty || controller.saving} onClick={() => setVersion((v) => v + 1)}>
                <RotateCcw className="mr-2 h-4 w-4" /> Discard
              </Button>
              <Button
                disabled={!controller.dirty}
                isLoading={controller.saving}
                onClick={() => controller.save().catch(() => undefined)}
              >
                <Save className="mr-2 h-4 w-4" /> Save changes
              </Button>
            </div>
          )}
        </div>
      )}
    </SectionHost>
  )
}

/** Per-school changes on top of the setup template: enable/disable, lock/unlock, mark optional, or reorder steps. */
function StepOverridesEditor() {
  const { data: state, isLoading } = useSetupState()
  const { setOverrides } = useSetupMutations()
  const [draft, setDraft] = useState<SetupStepConfig[] | null>(null)

  if (isLoading || !state) return <PageLoader />

  const current = completeSteps(
    state.steps.map(({ id, enabled, required, locked, order }) => ({
      id,
      enabled,
      required,
      locked: Boolean(locked),
      order,
    })),
  )
  const steps = draft ?? current
  const problems = stepConfigProblems(completeSteps(steps))
  const dirty = draft !== null && JSON.stringify(completeSteps(draft)) !== JSON.stringify(current)

  return (
    <div className="space-y-6">
      <StepIntro
        title="Setup steps"
        description={`Based on the "${state.templateName}" template. Enable/disable, mark required/optional, lock/unlock, or reorder steps for this school.`}
      />
      <Panel>
        <StepConfigEditor steps={steps} onChange={setDraft} disabled={setOverrides.isPending} />
        <div className="flex justify-end gap-2">
          <Button
            variant="ghost"
            disabled={state.stepOverrides.length === 0 || setOverrides.isPending}
            onClick={() => setOverrides.mutate([], { onSuccess: () => setDraft(null) })}
          >
            Reset to template defaults
          </Button>
          <Button
            disabled={!dirty || problems.length > 0}
            isLoading={setOverrides.isPending}
            onClick={() => setOverrides.mutate(completeSteps(steps), { onSuccess: () => setDraft(null) })}
          >
            <Save className="mr-2 h-4 w-4" /> Save
          </Button>
        </div>
      </Panel>
    </div>
  )
}
