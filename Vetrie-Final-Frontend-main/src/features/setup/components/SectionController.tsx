import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { setupKeys, useSetupState } from '../hooks/useSetupData'
import { setupService } from '../services/setupService'
import { SETUP_STEP_IDS, type SetupStepId } from '../types'
import { clearLocalStepDraft, loadLocalStepDraft, saveLocalStepDraft } from '../utils/draftStorage'

export interface SectionController {
  save: () => Promise<void>
  saveDraft?: () => Promise<void>
  dirty: boolean
  saving: boolean
}

const SectionHostContext = createContext<((c: SectionController | null) => void) | null>(null)
const WizardNavContext = createContext<((stepId: SetupStepId) => void) | null>(null)
const StepIdContext = createContext<SetupStepId | null>(null)

export function WizardNavigationProvider({
  goToStep,
  activeStepId,
  children,
}: {
  goToStep: (stepId: SetupStepId) => void
  activeStepId: SetupStepId
  children: ReactNode
}) {
  return (
    <WizardNavContext.Provider value={goToStep}>
      <StepIdContext.Provider value={activeStepId}>{children}</StepIdContext.Provider>
    </WizardNavContext.Provider>
  )
}

export function useWizardNavigation() {
  return useContext(WizardNavContext)
}

/** Hosts one section and exposes its save/dirty state to the wizard footer or settings toolbar. */
export function SectionHost({ children }: { children: (controller: SectionController | null) => ReactNode }) {
  const [controller, setController] = useState<SectionController | null>(null)
  return <SectionHostContext.Provider value={setController}>{children(controller)}</SectionHostContext.Provider>
}

/** Registers the section's save and draft-save functions with the surrounding host. */
export function useSectionController(
  save: () => Promise<void>,
  dirty: boolean,
  draftPayload?: unknown,
) {
  const register = useContext(SectionHostContext)
  const stepId = useContext(StepIdContext)
  const { data: setupState } = useSetupState(false)
  const qc = useQueryClient()
  const saveRef = useRef(save)
  saveRef.current = save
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

  useEffect(() => {
    register?.({ save: run, saveDraft: runDraft, dirty, saving })
  }, [register, run, runDraft, dirty, saving])

  useEffect(() => () => register?.(null), [register])
}

/**
 * Local editable copy of server data. `reload()` re-seeds it from the latest server data,
 * which sections call after saving so temp ids are replaced by real ones.
 * Optionally hydrates an unsaved step draft from backend/localStorage when available.
 */
export function useDraft<T>(source: T | undefined, stepId?: SetupStepId) {
  const { data: setupState } = useSetupState(false)
  const [draft, setDraft] = useState<T | undefined>(undefined)
  const [baseline, setBaseline] = useState('')
  const [needsReset, setNeedsReset] = useState(true)
  const skipLocalOnResetRef = useRef(false)

  useEffect(() => {
    if (needsReset && source !== undefined) {
      let initial = structuredClone(source)
      if (!skipLocalOnResetRef.current && stepId && setupState?.schoolId) {
        const local = loadLocalStepDraft<T>(setupState.schoolId, stepId)
        const remote = setupState.stepDrafts?.[stepId] as T | undefined
        const candidate = local ?? remote
        if (candidate && typeof candidate === 'object' && !Array.isArray(candidate) && typeof source === 'object' && !Array.isArray(source)) {
          initial = { ...initial, ...candidate }
        }
      }
      skipLocalOnResetRef.current = false
      setDraft(initial)
      setBaseline(JSON.stringify(source))
      setNeedsReset(false)
    }
  }, [needsReset, source, stepId, setupState?.schoolId, setupState?.stepDrafts])

  useEffect(() => {
    if (!stepId || draft === undefined || !setupState?.schoolId) return
    saveLocalStepDraft(setupState.schoolId, stepId, draft)
  }, [draft, stepId, setupState?.schoolId])

  const dirty = draft !== undefined && JSON.stringify(draft) !== baseline
  return {
    draft,
    setDraft: setDraft as Dispatch<SetStateAction<T>>,
    dirty,
    reload: (discardLocal = false) => {
      if (discardLocal) {
        skipLocalOnResetRef.current = true
        if (stepId && setupState?.schoolId) {
          clearLocalStepDraft(setupState.schoolId, stepId)
        }
      }
      setNeedsReset(true)
    },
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
