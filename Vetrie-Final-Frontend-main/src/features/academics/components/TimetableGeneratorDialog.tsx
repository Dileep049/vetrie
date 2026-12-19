import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react'
import {
  academicsKeys,
  useTimetableGenerationJob,
  useTimetableGeneratorMutations,
} from '../hooks/useAcademics'
import type {
  DirectSubjectDemandInput,
  GenerationConfig,
  ReadinessReport,
  TargetSectionInput,
} from '../types/timetable'
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui'

interface ClassCatalogOption {
  class: string
  section: string
}

interface SubjectOption {
  id: string
  code?: string
  name: string
}

interface TeacherOption {
  id: string
  name: string
}

interface RoomOption {
  id: string
  number: string
  name?: string
}

interface DirectRowDraft {
  id: string
  targetKey: string // '__selected__' or `${class}::${section}`
  subject: string
  weeklyPeriods: number
  teacherId: string // '__auto__' or teacher.id
  roomId: string // '__auto__' or room.id
}

interface TimetableGeneratorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  academicYearId?: string
  sourceVersionId?: string
  sourceVersionName?: string
  classCatalog?: ClassCatalogOption[]
  subjectCatalog?: SubjectOption[]
  teachers?: TeacherOption[]
  rooms?: RoomOption[]
  onReviewDraft: (versionId: string) => void
}

type WizardStep = 1 | 2 | 3

const DEFAULT_SUBJECT_SUGGESTIONS = [
  'Mathematics',
  'Science',
  'English',
  'Social Studies',
  'Computer Science',
]

function sectionKey(c: string, s: string): string {
  return `${c}::${s}`
}

function makeDirectRow(defaultSubject: string): DirectRowDraft {
  return {
    id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    targetKey: '__selected__',
    subject: defaultSubject,
    weeklyPeriods: 5,
    teacherId: '__auto__',
    roomId: '__auto__',
  }
}

export function TimetableGeneratorDialog({
  open,
  onOpenChange,
  academicYearId,
  sourceVersionId,
  sourceVersionName,
  classCatalog = [],
  subjectCatalog = [],
  teachers = [],
  rooms = [],
  onReviewDraft,
}: TimetableGeneratorDialogProps) {
  const qc = useQueryClient()
  const [step, setStep] = useState<WizardStep>(1)
  const [readiness, setReadiness] = useState<ReadinessReport | null>(null)
  const [draftName, setDraftName] = useState('')
  const [config, setConfig] = useState<GenerationConfig>({
    spreadEvenly: true,
    minimizeTeacherGaps: true,
    balanceDailyLoad: true,
    keepLockedSlots: true,
    timeLimitMs: 6000,
  })
  const [selectedSectionKeys, setSelectedSectionKeys] = useState<string[]>([])
  const [directRows, setDirectRows] = useState<DirectRowDraft[]>([])
  const [autoFillRemaining, setAutoFillRemaining] = useState(false)
  const [jobId, setJobId] = useState<string | null>(null)

  const { validateReadiness, startGeneration, cancelGeneration } = useTimetableGeneratorMutations()
  const { data: job } = useTimetableGenerationJob(jobId)

  const uniqueSections = useMemo(() => {
    const seen = new Set<string>()
    const list: ClassCatalogOption[] = []
    for (const item of classCatalog) {
      const k = sectionKey(item.class, item.section)
      if (!seen.has(k)) {
        seen.add(k)
        list.push(item)
      }
    }
    return list
  }, [classCatalog])

  const subjectOptions = useMemo(() => {
    const names = new Set<string>()
    const out: string[] = []
    for (const s of subjectCatalog) {
      if (s.name && !names.has(s.name)) {
        names.add(s.name)
        out.push(s.name)
      }
    }
    for (const fallback of DEFAULT_SUBJECT_SUGGESTIONS) {
      if (!names.has(fallback)) {
        names.add(fallback)
        out.push(fallback)
      }
    }
    return out
  }, [subjectCatalog])

  const runReadinessCheck = () => {
    setReadiness(null)
    validateReadiness.mutate(
      { academicYearId, sourceVersionId },
      {
        onSuccess: (report) => {
          setReadiness(report)
          const emptyDemandSections = report.warnings
            .filter((w) => w.code === 'NO_SUBJECT_DEMAND')
            .map((w) => {
              const matched = uniqueSections.find(
                (sec) => `${sec.class}-${sec.section}`.toLowerCase() === w.entityName.toLowerCase(),
              )
              return matched ? sectionKey(matched.class, matched.section) : null
            })
            .filter((k): k is string => Boolean(k))

          if (emptyDemandSections.length > 0) {
            setSelectedSectionKeys(emptyDemandSections)
          } else {
            setSelectedSectionKeys(uniqueSections.map((s) => sectionKey(s.class, s.section)))
          }
        },
      },
    )
  }

  useEffect(() => {
    if (!open) return
    setStep(1)
    setJobId(null)
    setDraftName('')
    setDirectRows([])
    setAutoFillRemaining(false)
    runReadinessCheck()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, academicYearId])

  useEffect(() => {
    if (job?.status === 'completed') {
      qc.invalidateQueries({ queryKey: academicsKeys.all })
    }
  }, [job?.status, qc])

  const isJobRunning = Boolean(
    job && ['queued', 'validating', 'generating', 'optimizing'].includes(job.status),
  )

  const toggleSectionKey = (key: string) => {
    setSelectedSectionKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    )
  }

  const handleAddDirectRow = () => {
    const usedSubjects = new Set(directRows.map((r) => r.subject))
    const nextSubject = subjectOptions.find((s) => !usedSubjects.has(s)) ?? subjectOptions[0] ?? 'Mathematics'
    setDirectRows((prev) => [...prev, makeDirectRow(nextSubject)])
  }

  const updateDirectRow = (id: string, patch: Partial<DirectRowDraft>) => {
    setDirectRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }

  const removeDirectRow = (id: string) => {
    setDirectRows((prev) => prev.filter((r) => r.id !== id))
  }

  const handleStart = () => {
    const targetSections: TargetSectionInput[] = selectedSectionKeys
      .map((key) => {
        const [cls, sec] = key.split('::')
        return cls && sec ? { class: cls, section: sec } : null
      })
      .filter((x): x is TargetSectionInput => Boolean(x))

    const expandedDemands: DirectSubjectDemandInput[] = []
    for (const row of directRows) {
      const subject = row.subject.trim()
      const weeklyPeriods = Number(row.weeklyPeriods) || 0
      if (!subject || weeklyPeriods <= 0) continue

      const rowTargets: TargetSectionInput[] =
        row.targetKey === '__selected__'
          ? targetSections
          : (() => {
              const [cls, sec] = row.targetKey.split('::')
              return cls && sec ? [{ class: cls, section: sec }] : []
            })()

      for (const target of rowTargets) {
        expandedDemands.push({
          class: target.class,
          section: target.section,
          subject,
          weeklyPeriods,
          teacherId: row.teacherId !== '__auto__' ? row.teacherId : undefined,
          roomId: row.roomId !== '__auto__' ? row.roomId : undefined,
        })
      }
    }

    setStep(3)
    startGeneration.mutate(
      {
        academicYearId,
        sourceVersionId,
        draftName: draftName.trim() || undefined,
        config,
        targetSections: targetSections.length > 0 ? targetSections : undefined,
        directDemands: expandedDemands.length > 0 ? expandedDemands : undefined,
        autoFillRemaining,
      },
      {
        onSuccess: (createdJob) => setJobId(createdJob.id),
        onError: () => setStep(2),
      },
    )
  }

  const handleReviewDraft = () => {
    if (!job?.targetVersionId) return
    qc.invalidateQueries({ queryKey: academicsKeys.all })
    onReviewDraft(job.targetVersionId)
    onOpenChange(false)
  }

  const statusLabel: Record<string, string> = {
    queued: 'Queued for solver...',
    validating: 'Validating setup & constraints...',
    generating: 'Running MRV backtracking solver...',
    optimizing: 'Optimizing soft constraints (spread & gaps)...',
    completed: 'Generation completed!',
    blocked: 'Generation blocked by setup errors.',
    failed: 'Generation failed.',
    cancelled: 'Generation cancelled.',
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!isJobRunning) onOpenChange(next) }}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[var(--color-secondary)]" />
            Auto-Generate Timetable Draft
          </DialogTitle>
          <DialogDescription>
            Step {step} of 3 ·{' '}
            {step === 1
              ? 'Pre-Generation Readiness Check'
              : step === 2
                ? 'Preferences & Direct Subject Setup'
                : 'Solver Progress & Quality Summary'}
          </DialogDescription>
        </DialogHeader>

        {/* Step Indicator */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          {[
            { num: 1, label: '1. Readiness' },
            { num: 2, label: '2. Preferences' },
            { num: 3, label: '3. Generate' },
          ].map((s) => (
            <div
              key={s.num}
              className={`rounded-lg border px-3 py-1.5 text-center font-medium ${
                step === s.num
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/15 text-[var(--color-foreground)]'
                  : step > s.num
                    ? 'border-[var(--color-success)]/40 bg-[var(--color-success)]/10 text-[var(--color-success)]'
                    : 'border-[var(--color-border)] text-[var(--color-muted)]'
              }`}
            >
              {s.label}
            </div>
          ))}
        </div>

        {/* Step 1: Readiness Check */}
        {step === 1 && (
          <div className="space-y-4">
            {validateReadiness.isPending && (
              <div className="flex items-center gap-3 rounded-xl border border-[var(--color-border)] p-6 text-sm">
                <Loader2 className="h-5 w-5 animate-spin text-[var(--color-secondary)]" />
                <span>Checking Academic Year, Bell Schedule, Workload, Teachers &amp; Rooms...</span>
              </div>
            )}

            {readiness && (
              <>
                <div className="flex items-center justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-3.5">
                  <div className="flex items-center gap-2.5">
                    {readiness.status === 'blocked' ? (
                      <XCircle className="h-5 w-5 text-[var(--color-danger)]" />
                    ) : readiness.status === 'ready_with_warnings' ? (
                      <AlertTriangle className="h-5 w-5 text-[var(--color-warning)]" />
                    ) : (
                      <CheckCircle2 className="h-5 w-5 text-[var(--color-success)]" />
                    )}
                    <div>
                      <p className="text-sm font-semibold">
                        {readiness.status === 'blocked'
                          ? `Blocked (${readiness.blockers.length} critical issue${readiness.blockers.length === 1 ? '' : 's'})`
                          : readiness.status === 'ready_with_warnings'
                            ? `Ready with ${readiness.warnings.length} warning${readiness.warnings.length === 1 ? '' : 's'}`
                            : 'All setup checks passed!'}
                      </p>
                      <p className="text-xs text-[var(--color-muted)]">
                        {readiness.status === 'blocked'
                          ? 'Resolve blockers below before running the solver.'
                          : 'You can configure Direct Subject & Period Setup in Step 2 for any unmapped sections.'}
                      </p>
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={runReadinessCheck} isLoading={validateReadiness.isPending}>
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Re-check
                  </Button>
                </div>

                {readiness.blockers.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-danger)] flex items-center gap-1.5">
                      <ShieldAlert className="h-3.5 w-3.5" /> Blockers ({readiness.blockers.length})
                    </p>
                    <div className="max-h-48 overflow-y-auto space-y-2">
                      {readiness.blockers.map((b, i) => (
                        <div
                          key={`${b.code}-${i}`}
                          className="rounded-xl border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center gap-2">
                            <Badge variant="danger" className="text-[10px]">{b.code}</Badge>
                            <span className="font-semibold">{b.entityName}</span>
                          </div>
                          <p>{b.message}</p>
                          <p className="text-[var(--color-muted)]">Fix: {b.suggestedFix}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {readiness.warnings.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-warning)] flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5" /> Warnings ({readiness.warnings.length})
                    </p>
                    <div className="max-h-44 overflow-y-auto space-y-2">
                      {readiness.warnings.map((w, i) => (
                        <div
                          key={`${w.code}-${i}`}
                          className="rounded-xl border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/10 p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center gap-2">
                            <Badge variant="warning" className="text-[10px]">{w.code}</Badge>
                            <span className="font-semibold">{w.entityName}</span>
                          </div>
                          <p>{w.message}</p>
                          <p className="text-[var(--color-muted)]">Suggestion: {w.suggestedFix}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              <Button
                disabled={!readiness || readiness.status === 'blocked' || validateReadiness.isPending}
                onClick={() => setStep(2)}
              >
                Next: Preferences
              </Button>
            </DialogFooter>
          </div>
        )}

        {/* Step 2: Preferences & Direct Subject Setup */}
        {step === 2 && (
          <div className="space-y-4">
            <Input
              label="Draft Version Name (optional)"
              placeholder="Auto-named if left blank (e.g. 2026-27 Auto-Draft v2)"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
            />

            {/* Direct Subject & Period Setup */}
            <div className="space-y-3 rounded-xl border border-[var(--color-border)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                    Direct Subject &amp; Period Setup
                  </p>
                  <p className="text-xs text-[var(--color-muted)] mt-0.5">
                    Configure weekly periods directly for sections like 10-B, 10-C, 10-D without leaving this wizard.
                  </p>
                </div>
                <Button type="button" size="sm" variant="outline" onClick={handleAddDirectRow}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Subject Row
                </Button>
              </div>

              {uniqueSections.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--color-foreground)]">
                      Target Class / Section(s)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="text-[var(--color-secondary)] hover:underline"
                        onClick={() =>
                          setSelectedSectionKeys(
                            uniqueSections.map((s) => sectionKey(s.class, s.section)),
                          )
                        }
                      >
                        Select all
                      </button>
                      <button
                        type="button"
                        className="text-[var(--color-muted)] hover:underline"
                        onClick={() => setSelectedSectionKeys([])}
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {uniqueSections.map((sec) => {
                      const k = sectionKey(sec.class, sec.section)
                      const selected = selectedSectionKeys.includes(k)
                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() => toggleSectionKey(k)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                            selected
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/15 text-[var(--color-foreground)]'
                              : 'border-[var(--color-border)] text-[var(--color-muted)] hover:border-[var(--color-primary)]/50'
                          }`}
                        >
                          Class {sec.class}-{sec.section}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {directRows.length > 0 && (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {directRows.map((row) => (
                    <div
                      key={row.id}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] p-2.5"
                    >
                      <div className="sm:col-span-3">
                        <Select
                          value={row.targetKey}
                          onValueChange={(v) => updateDirectRow(row.id, { targetKey: v })}
                        >
                          <SelectTrigger label="Section" className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__selected__">
                              Selected ({selectedSectionKeys.length || 0})
                            </SelectItem>
                            {uniqueSections.map((sec) => {
                              const k = sectionKey(sec.class, sec.section)
                              return (
                                <SelectItem key={k} value={k}>
                                  {sec.class}-{sec.section}
                                </SelectItem>
                              )
                            })}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="sm:col-span-3">
                        <Select
                          value={row.subject}
                          onValueChange={(v) => updateDirectRow(row.id, { subject: v })}
                        >
                          <SelectTrigger label="Subject" className="h-9 text-xs">
                            <SelectValue placeholder="Subject" />
                          </SelectTrigger>
                          <SelectContent>
                            {subjectOptions.map((subj) => (
                              <SelectItem key={subj} value={subj}>
                                {subj}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="sm:col-span-2">
                        <Input
                          label="Periods/wk"
                          type="number"
                          min={1}
                          max={20}
                          className="h-9 text-xs"
                          value={row.weeklyPeriods}
                          onChange={(e) =>
                            updateDirectRow(row.id, {
                              weeklyPeriods: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                            })
                          }
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <Select
                          value={row.teacherId}
                          onValueChange={(v) => updateDirectRow(row.id, { teacherId: v })}
                        >
                          <SelectTrigger label="Teacher" className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__auto__">Auto-assign</SelectItem>
                            {teachers.map((t) => (
                              <SelectItem key={t.id} value={t.id}>
                                {t.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="sm:col-span-2 flex items-end gap-1">
                        <div className="flex-1 min-w-0">
                          <Select
                            value={row.roomId}
                            onValueChange={(v) => updateDirectRow(row.id, { roomId: v })}
                          >
                            <SelectTrigger label="Room" className="h-9 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__auto__">Auto-assign</SelectItem>
                              {rooms.map((r) => (
                                <SelectItem key={r.id} value={r.id}>
                                  {r.name ? `${r.number} · ${r.name}` : r.number}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-9 w-8 shrink-0 text-[var(--color-danger)]"
                          aria-label="Remove subject row"
                          onClick={() => removeDirectRow(row.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-1 border-t border-[var(--color-border)]/60">
                <Checkbox
                  label="Auto-fill remaining empty periods for selected sections (respecting teacher/room/class conflicts & locked slots)"
                  checked={autoFillRemaining}
                  onCheckedChange={(v) => setAutoFillRemaining(Boolean(v))}
                />
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-[var(--color-border)] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                Soft Optimization Goals
              </p>
              <Checkbox
                label="Spread subjects evenly across the week (avoid >2 consecutive periods)"
                checked={config.spreadEvenly}
                onCheckedChange={(v) => setConfig((c) => ({ ...c, spreadEvenly: Boolean(v) }))}
              />
              <Checkbox
                label="Minimize teacher free-period gaps during the day"
                checked={config.minimizeTeacherGaps}
                onCheckedChange={(v) => setConfig((c) => ({ ...c, minimizeTeacherGaps: Boolean(v) }))}
              />
              <Checkbox
                label="Balance daily teaching workload across school days"
                checked={config.balanceDailyLoad}
                onCheckedChange={(v) => setConfig((c) => ({ ...c, balanceDailyLoad: Boolean(v) }))}
              />
              {sourceVersionId && (
                <Checkbox
                  label={`Keep locked slots from "${sourceVersionName || 'current version'}"`}
                  checked={config.keepLockedSlots}
                  onCheckedChange={(v) => setConfig((c) => ({ ...c, keepLockedSlots: Boolean(v) }))}
                />
              )}
            </div>

            <Select
              value={String(config.timeLimitMs ?? 6000)}
              onValueChange={(v) => setConfig((c) => ({ ...c, timeLimitMs: Number(v) }))}
            >
              <SelectTrigger label="Optimization Time Budget">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="3000">Fast (3 seconds)</SelectItem>
                <SelectItem value="6000">Balanced (6 seconds)</SelectItem>
                <SelectItem value="10000">Thorough (10 seconds)</SelectItem>
              </SelectContent>
            </Select>

            <DialogFooter>
              <Button variant="outline" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button onClick={handleStart} isLoading={startGeneration.isPending}>
                <Sparkles className="h-4 w-4 mr-2" /> Generate Draft Timetable
              </Button>
            </DialogFooter>
          </div>
        )}

        {/* Step 3: Live Progress & Result */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--color-border)] p-4 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium flex items-center gap-2">
                  {isJobRunning && <Loader2 className="h-4 w-4 animate-spin text-[var(--color-secondary)]" />}
                  {job?.status === 'completed' && <CheckCircle2 className="h-4 w-4 text-[var(--color-success)]" />}
                  {(job?.status === 'failed' || job?.status === 'cancelled') && (
                    <XCircle className="h-4 w-4 text-[var(--color-danger)]" />
                  )}
                  {statusLabel[job?.status || 'queued'] ?? job?.status}
                </span>
                <span className="font-semibold tabular-nums">{job?.progress ?? 0}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-border)]">
                <div
                  className="h-full rounded-full bg-[var(--color-secondary)] transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, job?.progress ?? 5))}%` }}
                />
              </div>
              {job?.error && (
                <p className="text-xs text-[var(--color-danger)]">{job.error}</p>
              )}
            </div>

            {job?.status === 'completed' && job.qualitySummary && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-[var(--color-border)] p-3">
                    <p className="text-[11px] text-[var(--color-muted)]">Placed Lessons</p>
                    <p className="text-lg font-bold text-[var(--color-success)] tabular-nums">
                      {job.qualitySummary.placedCount} / {job.qualitySummary.totalRequired}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--color-border)] p-3">
                    <p className="text-[11px] text-[var(--color-muted)]">Unplaced</p>
                    <p className="text-lg font-bold tabular-nums">{job.qualitySummary.unplacedCount}</p>
                  </div>
                  <div className="rounded-xl border border-[var(--color-border)] p-3">
                    <p className="text-[11px] text-[var(--color-muted)]">Hard Violations</p>
                    <p className="text-lg font-bold tabular-nums">{job.qualitySummary.hardViolations}</p>
                  </div>
                  <div className="rounded-xl border border-[var(--color-border)] p-3">
                    <p className="text-[11px] text-[var(--color-muted)]">Soft Penalty</p>
                    <p className="text-lg font-bold tabular-nums">{job.qualitySummary.softPenaltyScore}</p>
                  </div>
                </div>

                {job.unplacedLessons && job.unplacedLessons.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[var(--color-warning)]">
                      Unplaced Lessons ({job.unplacedLessons.length})
                    </p>
                    <div className="max-h-40 overflow-y-auto space-y-1.5">
                      {job.unplacedLessons.map((u, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/10 p-2.5 text-xs"
                        >
                          <p className="font-semibold">
                            Class {u.className}-{u.sectionName} · {u.subjectName} ({u.teacherName})
                          </p>
                          <p className="text-[var(--color-muted)]">{u.reason}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <DialogFooter>
              {isJobRunning ? (
                <Button
                  variant="destructive"
                  onClick={() => jobId && cancelGeneration.mutate(jobId)}
                  isLoading={cancelGeneration.isPending}
                >
                  Cancel Generation
                </Button>
              ) : (
                <>
                  <Button variant="outline" onClick={() => onOpenChange(false)}>
                    Close
                  </Button>
                  {job?.status === 'completed' && job.targetVersionId && (
                    <Button onClick={handleReviewDraft}>
                      Review Draft
                    </Button>
                  )}
                </>
              )}
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
