import type { SetupStepId } from '../types'

interface LocalSetupDraftEnvelope {
  currentStepId?: SetupStepId
  lastCompletedStep?: number
  updatedAt: string
  steps: Partial<Record<SetupStepId, unknown>>
}

function keyFor(schoolId: string) {
  return `vetrie_setup_draft_${schoolId || 'default'}`
}

function readEnvelope(schoolId: string): LocalSetupDraftEnvelope {
  try {
    const raw = localStorage.getItem(keyFor(schoolId))
    if (!raw) return { updatedAt: new Date().toISOString(), steps: {} }
    const parsed = JSON.parse(raw) as LocalSetupDraftEnvelope
    return {
      currentStepId: parsed.currentStepId,
      lastCompletedStep: parsed.lastCompletedStep,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
      steps: parsed.steps || {},
    }
  } catch {
    return { updatedAt: new Date().toISOString(), steps: {} }
  }
}

function writeEnvelope(schoolId: string, env: LocalSetupDraftEnvelope) {
  try {
    localStorage.setItem(keyFor(schoolId), JSON.stringify({ ...env, updatedAt: new Date().toISOString() }))
  } catch {
    // ignore storage quota errors
  }
}

export function saveLocalStepDraft(schoolId: string, stepId: SetupStepId, data: unknown) {
  const env = readEnvelope(schoolId)
  env.steps[stepId] = data
  env.currentStepId = stepId
  writeEnvelope(schoolId, env)
}

export function loadLocalStepDraft<T>(schoolId: string, stepId: SetupStepId): T | undefined {
  const env = readEnvelope(schoolId)
  return env.steps[stepId] as T | undefined
}

export function clearLocalStepDraft(schoolId: string, stepId: SetupStepId) {
  const env = readEnvelope(schoolId)
  if (stepId in env.steps) {
    delete env.steps[stepId]
    writeEnvelope(schoolId, env)
  }
}

export function saveLocalWizardCursor(schoolId: string, stepId: SetupStepId, lastCompletedStep?: number) {
  const env = readEnvelope(schoolId)
  env.currentStepId = stepId
  if (lastCompletedStep !== undefined) env.lastCompletedStep = lastCompletedStep
  writeEnvelope(schoolId, env)
}

export function loadLocalWizardCursor(schoolId: string): SetupStepId | undefined {
  return readEnvelope(schoolId).currentStepId
}

export function clearLocalSetupDrafts(schoolId: string) {
  try {
    localStorage.removeItem(keyFor(schoolId))
  } catch {
    // ignore
  }
}
