import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { setupKeys, scopeKey, useSetupState } from '../hooks/useSetupData'
import { setupService } from '../services/setupService'
import { SETUP_STEP_IDS, type SetupStepId } from '../types'
import { clearLocalStepDraft, loadLocalStepDraft, saveLocalStepDraft } from '../utils/draftStorage'

export interface SectionController {
  save: () => Promise<void>
  saveDraft?: () => Promise<void>
  discard?: () => void
  dirty: boolean
  saving: boolean
}

export const SectionHostContext = createContext<((c: SectionController | null) => void) | null>(null)
export const WizardNavContext = createContext<((stepId: SetupStepId) => void) | null>(null)
export const StepIdContext = createContext<SetupStepId | null>(null)

export function useWizardNavigation() {
  return useContext(WizardNavContext)
}

/** Registers the section's save and draft-save functions with the surrounding host. */
export function useSectionController(
  save: () => Promise<void>,
  dirty: boolean,
  draftPayload?: unknown,
  discard?: () => void,
) {
  const register = useContext(SectionHostContext)
  const stepId = useContext(StepIdContext)
  const { data: setupState } = useSetupState(false)
  const qc = useQueryClient()
  const saveRef = useRef(save)
  saveRef.current = save
  const discardRef = useRef(discard)
  discardRef.current = discard
  const draftRef = useRef(draftPayload)
  draftRef.current = draftPayload
  const [saving, setSaving] = useState(false)

  const persistDraftOnly = useCallback(async () => {
    if (!stepId) return
    const schoolId = setupState?.schoolId ?? 'self'
    const stepNumber = SETUP_STEP_IDS.indexOf(stepId) + 1
    if (draftRef.current !== undefined) {
      saveLocalStepDraft(schoolId, stepId, draftRef.current)
    }
    try {
      const nextState = await setupService.saveStepDraft(stepNumber, {
        draft: (draftRef.current ?? {}) as Record<string, unknown>,
        currentStepId: stepId,
      })
      qc.setQueryData(setupKeys.state(), nextState)
    } catch {
      // localStorage fallback already persisted
    }
  }, [qc, setupState?.schoolId, stepId])

  const run = useCallback(async () => {
    setSaving(true)
    try {
      await saveRef.current()
      await persistDraftOnly()
    } finally {
      setSaving(false)
    }
  }, [persistDraftOnly])

  const runDraft = useCallback(async () => {
    setSaving(true)
    try {
      await saveRef.current()
      await persistDraftOnly()
    } catch {
      await persistDraftOnly()
      toast.success('Draft saved locally & to wizard state')
    } finally {
      setSaving(false)
    }
  }, [persistDraftOnly])

  const handleDiscard = useCallback(() => {
    discardRef.current?.()
  }, [])

  useEffect(() => {
    register?.({ save: run, saveDraft: runDraft, discard: handleDiscard, dirty, saving })
  }, [register, run, runDraft, handleDiscard, dirty, saving])

  useEffect(() => () => register?.(null), [register])
}

/**
 * Local editable copy of server data. `reload()` re-seeds it from the latest server data,
 * which sections call after saving so temp ids are replaced by real ones.
 * Optionally hydrates an unsaved step draft from backend/localStorage when available.
 */
export function useDraft<T>(source: T | undefined, stepId?: SetupStepId) {
  const isWizard = useContext(StepIdContext) !== null
  const { data: setupState } = useSetupState(false)
  const draftSchoolId = setupState?.schoolId ?? scopeKey()
  const [draft, setDraft] = useState<T | undefined>(undefined)
  const [baseline, setBaseline] = useState('')
  const [needsReset, setNeedsReset] = useState(true)
  const skipLocalOnResetRef = useRef(false)

  useEffect(() => {
    if (needsReset && source !== undefined) {
      let initial = structuredClone(source)
      if (!skipLocalOnResetRef.current && stepId && draftSchoolId) {
        const local = loadLocalStepDraft<T>(draftSchoolId, stepId)
        const remote = isWizard ? (setupState?.stepDrafts?.[stepId] as T | undefined) : undefined
        const candidate = local ?? remote
        if (
          candidate &&
          typeof candidate === 'object' &&
          !Array.isArray(candidate) &&
          typeof source === 'object' &&
          !Array.isArray(source)
        ) {
          initial = { ...initial, ...candidate }
        }
      }
      skipLocalOnResetRef.current = false
      setDraft(initial)
      setBaseline(JSON.stringify(source))
      setNeedsReset(false)
    }
  }, [needsReset, source, stepId, isWizard, draftSchoolId, setupState?.stepDrafts])

  useEffect(() => {
    if (!stepId || draft === undefined || !draftSchoolId) return
    saveLocalStepDraft(draftSchoolId, stepId, draft)
  }, [draft, stepId, draftSchoolId])

  const dirty = draft !== undefined && JSON.stringify(draft) !== baseline
  const reload = useCallback(
    (discardLocal = false) => {
      if (discardLocal) {
        skipLocalOnResetRef.current = true
        if (stepId && draftSchoolId) {
          clearLocalStepDraft(draftSchoolId, stepId)
        }
      }
      setNeedsReset(true)
    },
    [stepId, draftSchoolId],
  )
  const discard = useCallback(() => reload(true), [reload])

  return {
    draft,
    setDraft: setDraft as Dispatch<SetStateAction<T>>,
    dirty,
    reload,
    discard,
  }
}

/** Wraps a section save: runs writes, refetches setup data, re-seeds the draft, reports errors. */
export function useSaveRunner(reload: (discardLocal?: boolean) => void) {
  const qc = useQueryClient()
  return useCallback(
    async (writes: () => Promise<void>, successMessage = 'Saved') => {
      try {
        await writes()
        toast.success(successMessage)
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Save failed')
        await qc.invalidateQueries({ queryKey: setupKeys.all })
        reload()
        throw err
      }
      await qc.invalidateQueries({ queryKey: setupKeys.all })
      reload(true)
    },
    [qc, reload],
  )
}
