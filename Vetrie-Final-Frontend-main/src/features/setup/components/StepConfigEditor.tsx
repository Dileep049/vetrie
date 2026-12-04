import { ArrowDown, ArrowUp, Lock, Unlock } from 'lucide-react'
import { Button, Switch } from '@/components/ui'
import { cn } from '@/utils/cn'
import { STEP_REGISTRY } from '../registry'
import { SETUP_STEP_IDS, type SetupStepConfig, type SetupStepId } from '../types'

/** Fills in missing steps and normalizes order indices without forcing hardcoded locks. */
export function completeSteps(steps: SetupStepConfig[]): SetupStepConfig[] {
  const byId = new Map(steps.map((s) => [s.id, s]))
  return SETUP_STEP_IDS.map((id, i) => {
    const existing = byId.get(id)
    return existing
      ? { ...existing, locked: Boolean(existing.locked) }
      : { id, enabled: true, required: !['campus', 'workload'].includes(id), locked: false, order: i }
  })
    .sort((a, b) => a.order - b.order)
    .map((s, order) => ({ ...s, order }))
}

/** Kept for compatibility with SetupTemplatesPage; reordering and locking are unrestricted. */
export function stepConfigProblems(_steps: SetupStepConfig[]): string[] {
  return []
}

export function StepConfigEditor({
  steps,
  onChange,
  disabled,
}: {
  steps: SetupStepConfig[]
  onChange: (steps: SetupStepConfig[]) => void
  disabled?: boolean
}) {
  const ordered = completeSteps(steps)

  const patch = (id: SetupStepId, change: Partial<SetupStepConfig>) =>
    onChange(ordered.map((s) => (s.id === id ? { ...s, ...change } : s)))

  const move = (index: number, delta: number) => {
    const next = [...ordered]
    const target = index + delta
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    onChange(next.map((s, order) => ({ ...s, order })))
  }

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)]">
        {ordered.map((step, i) => {
          const def = STEP_REGISTRY[step.id]
          const isLocked = Boolean(step.locked)
          return (
            <li key={step.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
              <div className="flex flex-col">
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  className="h-5"
                  disabled={disabled || i === 0}
                  onClick={() => move(i, -1)}
                  aria-label="Move up"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  className="h-5"
                  disabled={disabled || i === ordered.length - 1}
                  onClick={() => move(i, 1)}
                  aria-label="Move down"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
              </div>

              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--color-border)] text-xs font-semibold text-[var(--color-muted)]">
                {i + 1}
              </span>

              <div className={step.enabled ? 'min-w-0 flex-1' : 'min-w-0 flex-1 opacity-60'}>
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  <span>{def.label}</span>
                  {isLocked && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-warning)]/15 px-2 py-0.5 text-[11px] font-medium text-[var(--color-warning)]">
                      <Lock className="h-3 w-3" /> Locked
                    </span>
                  )}
                  {!step.enabled && (
                    <span className="inline-flex items-center rounded-full bg-[var(--color-muted)]/15 px-2 py-0.5 text-[11px] font-medium text-[var(--color-muted)]">
                      Disabled
                    </span>
                  )}
                </p>
                <p className="text-xs text-[var(--color-muted)]">{def.description}</p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-xs font-medium text-[var(--color-muted)]">
                  Enabled
                  <Switch
                    checked={step.enabled}
                    disabled={disabled}
                    onCheckedChange={(v) => patch(step.id, { enabled: v })}
                  />
                </label>

                <label className="flex items-center gap-2 text-xs font-medium text-[var(--color-muted)]">
                  Required
                  <Switch
                    checked={step.required}
                    disabled={disabled || !step.enabled}
                    onCheckedChange={(v) => patch(step.id, { required: v })}
                  />
                </label>

                <Button
                  type="button"
                  size="sm"
                  variant={isLocked ? 'secondary' : 'outline'}
                  disabled={disabled}
                  onClick={() => patch(step.id, { locked: !isLocked })}
                  className={cn(
                    'min-w-[96px]',
                    isLocked && 'border-[var(--color-warning)]/50 bg-[var(--color-warning)]/15 text-[var(--color-warning)]',
                  )}
                >
                  {isLocked ? (
                    <>
                      <Lock className="mr-1.5 h-3.5 w-3.5" /> Locked
                    </>
                  ) : (
                    <>
                      <Unlock className="mr-1.5 h-3.5 w-3.5" /> Unlocked
                    </>
                  )}
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
