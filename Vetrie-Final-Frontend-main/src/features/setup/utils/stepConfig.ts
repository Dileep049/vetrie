import { SETUP_STEP_IDS, type SetupStepConfig } from '../types'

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
