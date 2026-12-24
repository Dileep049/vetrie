import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  DatabaseZap,
  Lock,
  RotateCcw,
  Save,
  Send,
  SkipForward,
  Sparkles,
} from 'lucide-react'
import { Button, Card, CardContent, ConfirmDialog, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, PageLoader } from '@/components/ui'
import { cn } from '@/utils/cn'
import { APP_NAME } from '@/constants/app'
import { useAppDispatch } from '@/hooks/useAppStore'
import { updateUser } from '@/features/auth/store/authSlice'
import { SectionHost, WizardNavigationProvider } from '@/features/setup/components/SectionController'
import type { SectionController } from '@/features/setup/components/sectionControllerHooks'
import { useSetupMutations, useSetupState, useSetupTemplates } from '@/features/setup/hooks/useSetupData'
import { scopeQuery, useSchoolScope } from '@/features/setup/hooks/useSchoolScope'
import { STEP_REGISTRY } from '@/features/setup/registry'
import { clearLocalSetupDrafts, loadLocalWizardCursor, saveLocalWizardCursor } from '@/features/setup/utils/draftStorage'
import { SETUP_STEP_IDS, type SetupState, type SetupStep, type SetupStepId } from '@/features/setup/types'

export default function SetupWizardPage() {
  const { scope, isSuperAdmin, missingScope } = useSchoolScope()

  if (missingScope) {
    return (
      <Card>
        <CardContent className="space-y-3 p-8 text-center">
          <p className="text-lg font-semibold">Choose a school to set up</p>
          <p className="text-sm text-[var(--color-muted)]">Open setup from a school's actions on the Schools page.</p>
          <Button asChild>
            <Link to="/super-admin/schools">Go to Schools</Link>
          </Button>
        </CardContent>
      </Card>
    )
  }
  return <SetupWizard key={scope?.schoolId ?? 'self'} isSuperAdmin={isSuperAdmin} query={scopeQuery(scope)} />
}

function SetupWizard({ isSuperAdmin, query }: { isSuperAdmin: boolean; query: string }) {
  const { data: state, isLoading, isError, error, refetch } = useSetupState()
  const { init } = useSetupMutations()
  const autoStarted = useRef(false)

  useEffect(() => {
    if (!isSuperAdmin && state?.status === 'not_started' && !autoStarted.current && !init.isPending) {
      autoStarted.current = true
      init.mutate({})
    }
  }, [isSuperAdmin, state?.status, init])

  if (isLoading || (!isSuperAdmin && state?.status === 'not_started' && init.isPending)) return <PageLoader />
  if (isError || !state) {
    return (
      <Card>
        <CardContent className="space-y-3 p-8 text-center">
          <p className="font-semibold">Could not load school setup</p>
          <p className="text-sm text-[var(--color-muted)]">{error instanceof Error ? error.message : 'Unknown error'}</p>
          <Button variant="outline" onClick={() => refetch()}>
            Retry
          </Button>
        </CardContent>
      </Card>
    )
  }
  if (isSuperAdmin && state.status === 'not_started') return <InitScreen state={state} isSuperAdmin={isSuperAdmin} />
  return <WizardShell state={state} isSuperAdmin={isSuperAdmin} query={query} />
}

function InitScreen({ state, isSuperAdmin }: { state: SetupState; isSuperAdmin: boolean }) {
  const { data: templates = [], isLoading } = useSetupTemplates()
  const { init } = useSetupMutations()
  const available = templates.filter((t) => !t.tenantId || t.tenantId === state.tenantId)
  const [templateId, setTemplateId] = useState<string>('')
  const selected = templateId || available.find((t) => t.isDefault)?.id || available[0]?.id || ''

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2 text-center">
        <Sparkles className="mx-auto h-10 w-10 text-[var(--color-primary)]" />
        <h1 className="text-3xl font-bold tracking-tight">Set up {state.schoolName || 'your school'}</h1>
        <p className="text-[var(--color-muted)]">
          {isSuperAdmin
            ? 'Pick the setup template for this school. You can fill in some steps and hand the rest over to the school admin.'
            : 'A guided 8-step setup of your academic year, structure, campus, curriculum, workload and timetable.'}
        </p>
      </div>

      {isLoading ? (
        <PageLoader />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {available.length === 0 && (
            <p className="text-sm text-[var(--color-muted)] md:col-span-2">No templates yet: the standard steps will be used.</p>
          )}
          {available.map((t) => {
            const steps = t.steps.filter((s) => s.enabled && s.id !== 'review')
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTemplateId(t.id)}
                className={cn(
                  'rounded-2xl border p-4 text-left transition-colors',
                  selected === t.id
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                    : 'border-[var(--color-border)] hover:border-[var(--color-primary)]',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">{t.name}</p>
                  {t.isDefault && <span className="text-xs text-[var(--color-secondary)]">Default</span>}
                </div>
                {t.description && <p className="mt-1 text-sm text-[var(--color-muted)]">{t.description}</p>}
                <p className="mt-2 text-xs text-[var(--color-muted)]">
                  {steps.map((s) => STEP_REGISTRY[s.id].short + (s.required ? '' : '?')).join(' · ')}
                </p>
              </button>
            )
          })}
        </div>
      )}

      <div className="flex justify-center">
        <Button size="lg" isLoading={init.isPending} onClick={() => init.mutate({ templateId: selected || undefined })}>
          Start setup <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}

function isFinished(step: SetupStep) {
  return step.state === 'done' || step.state === 'skipped'
}

function WizardShell({ state, isSuperAdmin, query }: { state: SetupState; isSuperAdmin: boolean; query: string }) {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const { setStep, saveStepDraft, complete, handover, reset, loadSample } = useSetupMutations()
  const steps = useMemo(() => [...state.steps].sort((a, b) => a.order - b.order), [state.steps])
  const isStepLocked = (step: SetupStep) => Boolean(step.locked || !step.enabled)

  const initial = useMemo(() => {
    const localCursor = loadLocalWizardCursor(state.schoolId)
    if (localCursor && steps.some((s) => s.id === localCursor)) return localCursor
    if (state.currentStepId && steps.some((s) => s.id === state.currentStepId)) return state.currentStepId
    if (state.lastCompletedStep && state.lastCompletedStep > 0) {
      const nextStepId = SETUP_STEP_IDS[Math.min(state.lastCompletedStep, SETUP_STEP_IDS.length - 1)]
      if (steps.some((s) => s.id === nextStepId)) return nextStepId
    }
    return steps[0]?.id
  }, [state.schoolId, state.currentStepId, state.lastCompletedStep, steps])

  const [activeId, setActiveId] = useState<SetupStepId | undefined>(initial)
  const [busy, setBusy] = useState(false)
  const [confirmHandover, setConfirmHandover] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [sampleModalOpen, setSampleModalOpen] = useState(false)
  const [samplePreset, setSamplePreset] = useState<'combined' | 'cbse' | 'igcse'>('combined')
  const [sectionRevision, setSectionRevision] = useState(0)

  const index = Math.max(0, steps.findIndex((s) => s.id === activeId))
  const active = steps[index]
  const next = steps[index + 1]
  const prev = steps[index - 1]
  const countable = steps.filter((s) => s.id !== 'review')
  const completedCount = countable.filter(isFinished).length
  const progress = countable.length ? Math.round((completedCount / countable.length) * 100) : 0

  const go = (id: SetupStepId) => {
    setActiveId(id)
    saveLocalWizardCursor(state.schoolId, id, state.lastCompletedStep)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleSaveDraft = async (controller: SectionController | null) => {
    if (!active) return
    setBusy(true)
    try {
      if (controller?.saveDraft) {
        await controller.saveDraft()
      } else {
        const stepNumber = SETUP_STEP_IDS.indexOf(active.id) + 1
        await saveStepDraft.mutateAsync({ stepNumber, currentStepId: active.id })
      }
      saveLocalWizardCursor(state.schoolId, active.id, state.lastCompletedStep)
    } finally {
      setBusy(false)
    }
  }

  const advance = async (controller: SectionController | null, mode: 'done' | 'skipped') => {
    if (!active) return
    setBusy(true)
    try {
      if (active.id === 'review') {
        await complete.mutateAsync()
        clearLocalSetupDrafts(state.schoolId)
        if (!isSuperAdmin) dispatch(updateUser({ isSetupCompleted: true }))
        navigate(isSuperAdmin ? '/super-admin/schools' : '/dashboard')
        return
      }
      if (mode === 'done' && controller?.dirty) await controller.save()
      await setStep.mutateAsync({ stepId: active.id, status: mode, currentStepId: next?.id ?? active.id })
      if (next) go(next.id)
    } catch {
      // mutations and save runners already surface the error
    } finally {
      setBusy(false)
    }
  }

  const handleResetConfirm = async () => {
    await reset.mutateAsync()
    clearLocalSetupDrafts(state.schoolId)
    if (!isSuperAdmin) dispatch(updateUser({ isSetupCompleted: false }))
    setActiveId(steps[0]?.id ?? 'profile')
    setSectionRevision((r) => r + 1)
    setConfirmReset(false)
  }

  const handleLoadSampleConfirm = async () => {
    await loadSample.mutateAsync(samplePreset)
    clearLocalSetupDrafts(state.schoolId)
    setActiveId(steps[0]?.id ?? 'profile')
    setSectionRevision((r) => r + 1)
    setSampleModalOpen(false)
  }

  if (!active) return <PageLoader />
  const def = STEP_REGISTRY[active.id]
  const check = state.checks[active.id]
  const Section = def.Section
  const activeLocked = isStepLocked(active)

  return (
    <WizardNavigationProvider goToStep={go} activeStepId={active.id}>
      <SectionHost>
        {(controller) => (
          <div className="space-y-4">
            {/* Top-right Header Bar inside Wizard */}
            <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] px-5 py-3.5 shadow-sm">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-bold tracking-tight text-[var(--color-foreground)]">
                    School Configuration &amp; Setup Wizard
                  </h1>
                  {state.status === 'completed' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-success)]/15 px-2.5 py-0.5 text-xs font-medium text-[var(--color-success)]">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Setup Completed
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--color-muted)]">
                  Step {index + 1} of {steps.length}: {def.label} — {state.schoolName || APP_NAME}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {state.status === 'completed' && (
                  <Button variant="outline" size="sm" asChild>
                    <Link to={isSuperAdmin ? '/super-admin/schools' : '/dashboard'}>
                      {isSuperAdmin ? 'Back to Schools' : 'Go to Dashboard'}
                    </Link>
                  </Button>
                )}
                <Button variant="outline" size="sm" asChild>
                  <Link to={`/settings/academic${query}`}>Settings View</Link>
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setSampleModalOpen(true)}
                  className="border border-[var(--color-primary)]/40"
                >
                  <DatabaseZap className="mr-1.5 h-4 w-4 text-[var(--color-primary)]" />
                  Load Sample CBSE/IGCSE School Data
                </Button>
              </div>
            </header>

            <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
              {/* Fixed Dark-Teal Left Sidebar */}
              <aside className="flex flex-col justify-between rounded-2xl bg-[var(--color-sidebar)] p-4 text-[var(--color-sidebar-foreground)] shadow-lg lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:self-start">
                <div className="space-y-4 overflow-y-auto pr-0.5">
                  <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--color-primary)]">
                      {APP_NAME} Setup
                    </p>
                    <p className="mt-1 truncate font-semibold text-white">{state.schoolName || 'Your School'}</p>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-300"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-xs text-white/70">
                      <span>{completedCount} of {countable.length} done</span>
                      <span className="font-semibold text-[var(--color-primary)]">{progress}%</span>
                    </div>
                    {state.status === 'handed_over' && (
                      <p className="mt-2 rounded-lg bg-[var(--color-primary)]/15 px-2 py-1 text-xs text-[var(--color-primary)]">
                        Handed over to school admin
                      </p>
                    )}
                  </div>

                  <nav className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0" aria-label="Setup steps">
                    {steps.map((step, i) => {
                      const current = step.id === active.id
                      const done = step.state === 'done'
                      const locked = isStepLocked(step)
                      return (
                        <button
                          key={step.id}
                          type="button"
                          disabled={busy}
                          onClick={() => go(step.id)}
                          className={cn(
                            'flex min-w-max items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-all lg:min-w-0',
                            current
                              ? 'border-[var(--color-primary)]/60 bg-[var(--color-primary)]/15 text-white shadow-sm'
                              : 'border-transparent text-white/80 hover:bg-white/5 hover:text-white',
                            locked && !current && 'opacity-75',
                          )}
                        >
                          <span
                            className={cn(
                              'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition-colors',
                              locked
                                ? 'border-amber-400/60 bg-amber-400/15 text-amber-300'
                                : done
                                  ? 'border-emerald-500 bg-emerald-500 text-white'
                                  : current
                                    ? 'border-[var(--color-primary)] text-[var(--color-primary)]'
                                    : 'border-white/30 text-white/85',
                            )}
                          >
                            {locked ? (
                              <Lock className="h-3.5 w-3.5" />
                            ) : done ? (
                              <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                            ) : step.state === 'skipped' ? (
                              <SkipForward className="h-3.5 w-3.5" />
                            ) : (
                              i + 1
                            )}
                          </span>
                          <span className="hidden lg:block min-w-0 flex-1">
                            <span className={cn('flex items-center justify-between gap-1.5 font-medium', current && 'text-[var(--color-primary)]')}>
                              <span className="truncate">{STEP_REGISTRY[step.id].label}</span>
                              {locked && (
                                <span className="shrink-0 rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                  Locked
                                </span>
                              )}
                            </span>
                            <span className="block truncate text-[11px] text-white/55">
                              {!step.enabled ? 'Disabled in settings' : step.required ? STEP_REGISTRY[step.id].description : 'Optional'}
                            </span>
                          </span>
                          <span className="lg:hidden font-medium">{STEP_REGISTRY[step.id].short}</span>
                        </button>
                      )
                    })}
                  </nav>
                </div>

                <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
                  {isSuperAdmin && state.status === 'in_progress' && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full border-white/20 bg-transparent text-white hover:bg-white/10"
                      onClick={() => setConfirmHandover(true)}
                    >
                      <Send className="mr-2 h-4 w-4" /> Hand over to school
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start text-red-300 hover:bg-red-500/15 hover:text-red-200"
                    onClick={() => setConfirmReset(true)}
                  >
                    <RotateCcw className="mr-2 h-4 w-4" /> Reset Setup
                  </Button>
                </div>
              </aside>

              {/* Main Clean White Card Area + Sticky Bottom Bar */}
              <div className="min-w-0 space-y-6 pb-24">
                {activeLocked && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-warning)]/50 bg-[var(--color-warning)]/10 px-4 py-3.5 text-sm">
                    <div className="flex items-center gap-2.5">
                      <Lock className="h-4 w-4 shrink-0 text-[var(--color-warning)]" />
                      <span className="font-medium text-[var(--color-foreground)]">
                        This step is locked by Admin in Setup Steps settings.
                      </span>
                    </div>
                    <Button size="sm" variant="outline" asChild>
                      <Link to={`/settings/academic/steps${query}`}>Manage Setup Steps</Link>
                    </Button>
                  </div>
                )}

                {activeLocked ? (
                  <fieldset disabled className="pointer-events-none select-none opacity-75 space-y-6">
                    <Section key={`${active.id}-${sectionRevision}`} />
                  </fieldset>
                ) : (
                  <Section key={`${active.id}-${sectionRevision}`} />
                )}

                {check && !check.ok && !activeLocked && active.state !== 'skipped' && active.id !== 'review' && (
                  <div className="rounded-xl border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/10 p-4 text-sm">
                    <p className="font-medium">Before this step can be marked complete:</p>
                    <ul className="mt-1 list-disc pl-5 text-[var(--color-muted)]">
                      {check.messages.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)]/95 p-3.5 shadow-lg backdrop-blur">
                  <Button variant="ghost" disabled={!prev || busy} onClick={() => prev && go(prev.id)}>
                    <ArrowLeft className="mr-2 h-4 w-4" /> Back
                  </Button>
                  <div className="flex flex-wrap items-center gap-2">
                    {!activeLocked && controller?.dirty && (
                      <span className="text-xs font-medium text-[var(--color-warning)]">Unsaved changes</span>
                    )}
                    {!activeLocked && active.id !== 'review' && (
                      <Button
                        variant="outline"
                        disabled={busy}
                        isLoading={controller?.saving || saveStepDraft.isPending}
                        onClick={() => handleSaveDraft(controller)}
                      >
                        <Save className="mr-2 h-4 w-4" /> Save Draft
                      </Button>
                    )}
                    {!activeLocked && !active.required && active.id !== 'review' && (
                      <Button variant="ghost" disabled={busy} onClick={() => advance(controller, 'skipped')}>
                        Skip
                      </Button>
                    )}
                    {activeLocked && next ? (
                      <Button variant="outline" disabled={busy} onClick={() => go(next.id)}>
                        Next Step <ArrowRight className="ml-2 h-4 w-4" />
                      </Button>
                    ) : (
                      <Button isLoading={busy} disabled={activeLocked} onClick={() => advance(controller, 'done')}>
                        {active.id === 'review' ? (
                          <>
                            <CheckCircle2 className="mr-2 h-4 w-4" /> Complete Setup
                          </>
                        ) : (
                          <>
                            Save &amp; Continue <ArrowRight className="ml-2 h-4 w-4" />
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <ConfirmDialog
                open={confirmHandover}
                onOpenChange={setConfirmHandover}
                title="Hand over setup?"
                description="The school's admin and principal will be asked to finish the remaining steps when they sign in."
                confirmLabel="Hand over"
                isLoading={handover.isPending}
                onConfirm={() => handover.mutate(undefined, { onSuccess: () => setConfirmHandover(false) })}
              />

              <ConfirmDialog
                open={confirmReset}
                onOpenChange={setConfirmReset}
                title="Reset School Setup?"
                description="This clears wizard step progress and local drafts so you can restart configuration from Step 1. Your existing academic records remain editable until replaced."
                confirmLabel="Reset Setup"
                variant="destructive"
                isLoading={reset.isPending}
                onConfirm={handleResetConfirm}
              />

              <Dialog open={sampleModalOpen} onOpenChange={setSampleModalOpen}>
                <DialogContent className="max-w-md">
                  <DialogHeader>
                    <DialogTitle>Load Sample CBSE/IGCSE School Data</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-3 text-sm">
                    <p className="text-[var(--color-muted)]">
                      This will overwrite existing divisions, academic year, grades/sections, campus rooms, subjects, workload, and bell schedules with realistic sample data for rapid testing or demos.
                    </p>
                    <div className="space-y-2">
                      {(
                        [
                          { id: 'combined', title: 'Combined CBSE + IGCSE / IBDP', desc: '4 divisions (Pre-Primary to Senior), mixed CBSE & IGCSE syllabuses, science paper components, labs & split workload.' },
                          { id: 'cbse', title: 'CBSE K-12 School', desc: 'Pre-Primary through Grade 12 configured for CBSE curriculum.' },
                          { id: 'igcse', title: 'Cambridge IGCSE & IBDP', desc: 'International divisions with Paper 2, Paper 4 & Paper 6 components.' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSamplePreset(opt.id)}
                          className={cn(
                            'w-full rounded-xl border p-3 text-left transition-colors',
                            samplePreset === opt.id
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                              : 'border-[var(--color-border)] hover:border-[var(--color-primary)]/50',
                          )}
                        >
                          <p className="font-semibold">{opt.title}</p>
                          <p className="text-xs text-[var(--color-muted)]">{opt.desc}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setSampleModalOpen(false)}>
                      Cancel
                    </Button>
                    <Button isLoading={loadSample.isPending} onClick={handleLoadSampleConfirm}>
                      Overwrite &amp; Load Sample Data
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        )}
      </SectionHost>
    </WizardNavigationProvider>
  )
}
