import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { AlertTriangle, RotateCcw, Save } from 'lucide-react'
import { Button, Card, CardContent, ConfirmDialog, PageLoader } from '@/components/ui'
import { cn } from '@/utils/cn'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { SectionHost } from '@/features/setup/components/SectionController'
import type { SectionController } from '@/features/setup/components/sectionControllerHooks'
import { StepConfigEditor } from '@/features/setup/components/StepConfigEditor'
import { completeSteps, stepConfigProblems } from '@/features/setup/utils/stepConfig'
import { useSetupMutations, useSetupState } from '@/features/setup/hooks/useSetupData'
import { scopeQuery, useSchoolScope } from '@/features/setup/hooks/useSchoolScope'
import { STEP_REGISTRY } from '@/features/setup/registry'
import { Panel, SectionErrorState, StepIntro } from '@/features/setup/components/fields'
import type { SetupStepConfig, SetupStepId } from '@/features/setup/types'

const SECTION_STEPS: SetupStepId[] = ['profile', 'year', 'structure', 'campus', 'curriculum', 'workload', 'timetable']
const STEPS_TAB = 'steps'
const SCHOOL_EDITOR_ROLES = new Set(['super_admin', 'admin', 'principal'])

function AcademicActionBar({
  dirty,
  saving,
  saveDisabled,
  discardDisabled,
  onDiscard,
  onSave,
}: {
  dirty: boolean
  saving: boolean
  saveDisabled?: boolean
  discardDisabled?: boolean
  onDiscard: () => void
  onSave: () => void
}) {
  return (
    <div
      role="region"
      aria-label="Form actions"
      className="sticky bottom-20 lg:bottom-4 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)]/95 px-4 py-3 shadow-[var(--shadow-lg)] backdrop-blur-md"
    >
      <div className="text-xs font-medium">
        {dirty ? (
          <span className="inline-flex items-center gap-1.5 text-[var(--color-warning)]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>Unsaved changes</span>
          </span>
        ) : (
          <span className="text-[var(--color-muted)]">All changes saved</span>
        )}
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={discardDisabled ?? (!dirty || saving)}
          onClick={onDiscard}
        >
          <RotateCcw className="h-4 w-4" /> Discard Changes
        </Button>
        <Button
          type="button"
          disabled={saveDisabled ?? (!dirty || saving)}
          isLoading={saving}
          onClick={onSave}
        >
          <Save className="h-4 w-4" /> Save Changes
        </Button>
      </div>
    </div>
  )
}

export default function AcademicSettingsPage() {
  const { section } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { scope, missingScope } = useSchoolScope()
  const query = scopeQuery(scope)
  const role = user?.role ?? ''
  const isHod = role === 'hod'
  const [hasUnsaved, setHasUnsaved] = useState(false)
  const [pendingTabSlug, setPendingTabSlug] = useState<string | null>(null)
  const discardActiveRef = useRef<(() => void) | null>(null)

  const tabs = [
    ...SECTION_STEPS.filter((id) => !isHod || id === 'workload').map((id) => ({
      slug: STEP_REGISTRY[id].settingsSlug!,
      label: STEP_REGISTRY[id].label,
      step: id as SetupStepId | null,
    })),
    ...(isHod ? [] : [{ slug: STEPS_TAB, label: 'Setup steps', step: null }]),
  ]

  const registerDiscard = useCallback((fn: () => void) => {
    discardActiveRef.current = fn
  }, [])

  useEffect(() => {
    if (!hasUnsaved) return
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsaved])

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

  const canEditActive = active.step
    ? SCHOOL_EDITOR_ROLES.has(role) || (active.step === 'workload' && isHod)
    : SCHOOL_EDITOR_ROLES.has(role)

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
            onClick={(e) => {
              if (t.slug !== active.slug && hasUnsaved) {
                e.preventDefault()
                setPendingTabSlug(t.slug)
              }
            }}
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

      {active.step ? (
        <SectionEditor
          key={`${scope?.schoolId ?? 'self'}-${active.step}`}
          step={active.step}
          canEdit={canEditActive}
          onDirtyChange={setHasUnsaved}
          registerDiscard={registerDiscard}
        />
      ) : (
        <StepOverridesEditor
          canEdit={canEditActive}
          onDirtyChange={setHasUnsaved}
          registerDiscard={registerDiscard}
        />
      )}

      <ConfirmDialog
        open={pendingTabSlug !== null}
        onOpenChange={(open) => {
          if (!open) setPendingTabSlug(null)
        }}
        title="Unsaved changes"
        description="You have unsaved changes on this tab. If you switch tabs now, your pending edits will be discarded."
        confirmLabel="Discard & Switch"
        cancelLabel="Stay Here"
        variant="destructive"
        onConfirm={() => {
          const target = pendingTabSlug
          discardActiveRef.current?.()
          setHasUnsaved(false)
          setPendingTabSlug(null)
          if (target) navigate(`/settings/academic/${target}${query}`)
        }}
      />
    </div>
  )
}

function SectionControllerObserver({
  controller,
  onDirtyChange,
  onRegisterDiscard,
}: {
  controller: SectionController | null
  onDirtyChange: (dirty: boolean) => void
  onRegisterDiscard: (fn: () => void) => void
}) {
  const discardRef = useRef<(() => void) | undefined>(undefined)
  discardRef.current = controller?.discard

  useEffect(() => {
    onDirtyChange(Boolean(controller?.dirty))
  }, [controller?.dirty, onDirtyChange])

  useEffect(() => {
    onRegisterDiscard(() => discardRef.current?.())
  }, [onRegisterDiscard])

  useEffect(() => () => onDirtyChange(false), [onDirtyChange])
  return null
}

function SectionEditor({
  step,
  canEdit,
  onDirtyChange,
  registerDiscard,
}: {
  step: SetupStepId
  canEdit: boolean
  onDirtyChange: (dirty: boolean) => void
  registerDiscard: (fn: () => void) => void
}) {
  const [version, setVersion] = useState(0)
  const Section = STEP_REGISTRY[step].Section

  const handleRegisterDiscard = useCallback(
    (fn: () => void) => {
      registerDiscard(() => {
        fn()
        setVersion((v) => v + 1)
      })
    },
    [registerDiscard],
  )

  return (
    <SectionHost>
      {(controller) => (
        <div className="space-y-6 pb-4">
          <SectionControllerObserver
            controller={controller}
            onDirtyChange={onDirtyChange}
            onRegisterDiscard={handleRegisterDiscard}
          />
          <Section key={version} />
          {canEdit && (
            <AcademicActionBar
              dirty={Boolean(controller?.dirty)}
              saving={Boolean(controller?.saving)}
              discardDisabled={!controller || !controller.dirty || controller.saving}
              saveDisabled={!controller || !controller.dirty || controller.saving}
              onDiscard={() => {
                controller?.discard?.()
                setVersion((v) => v + 1)
              }}
              onSave={() => {
                void controller?.save().catch(() => undefined)
              }}
            />
          )}
        </div>
      )}
    </SectionHost>
  )
}

/** Per-school changes on top of the setup template: enable/disable, lock/unlock, mark optional, or reorder steps. */
function StepOverridesEditor({
  canEdit,
  onDirtyChange,
  registerDiscard,
}: {
  canEdit: boolean
  onDirtyChange: (dirty: boolean) => void
  registerDiscard: (fn: () => void) => void
}) {
  const { data: state, isLoading, isError, error, refetch, isFetching } = useSetupState()
  const { setOverrides } = useSetupMutations()
  const [draft, setDraft] = useState<SetupStepConfig[] | null>(null)

  const current = state
    ? completeSteps(
        state.steps.map(({ id, enabled, required, locked, order }) => ({
          id,
          enabled,
          required,
          locked: Boolean(locked),
          order,
        })),
      )
    : null
  const steps = draft ?? current ?? []
  const problems = steps.length ? stepConfigProblems(completeSteps(steps)) : []
  const dirty = Boolean(current && draft !== null && JSON.stringify(completeSteps(draft)) !== JSON.stringify(current))

  useEffect(() => {
    onDirtyChange(dirty)
  }, [dirty, onDirtyChange])

  useEffect(() => {
    registerDiscard(() => setDraft(null))
  }, [registerDiscard])

  useEffect(() => () => onDirtyChange(false), [onDirtyChange])

  if (isError) {
    return (
      <SectionErrorState
        title="Could not load setup steps"
        error={error}
        isRetrying={isFetching}
        onRetry={() => void refetch()}
      />
    )
  }
  if (isLoading || !state || !current) return <PageLoader />

  return (
    <div className="space-y-6 pb-4">
      <StepIntro
        title="Setup steps"
        description={`Based on the "${state.templateName}" template. Enable/disable, mark required/optional, lock/unlock, or reorder steps for this school.`}
      />
      <Panel
        actions={
          canEdit ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={state.stepOverrides.length === 0 || setOverrides.isPending}
              onClick={() => setOverrides.mutate([], { onSuccess: () => setDraft(null) })}
            >
              Reset to template defaults
            </Button>
          ) : undefined
        }
      >
        <StepConfigEditor steps={steps} onChange={setDraft} disabled={!canEdit || setOverrides.isPending} />
        {problems.length > 0 && (
          <p className="text-xs font-medium text-[var(--color-danger)]">{problems[0]}</p>
        )}
      </Panel>
      {canEdit && (
        <AcademicActionBar
          dirty={dirty}
          saving={setOverrides.isPending}
          discardDisabled={!dirty || setOverrides.isPending}
          saveDisabled={!dirty || problems.length > 0 || setOverrides.isPending}
          onDiscard={() => setDraft(null)}
          onSave={() => setOverrides.mutate(completeSteps(steps), { onSuccess: () => setDraft(null) })}
        />
      )}
    </div>
  )
}
