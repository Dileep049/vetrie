import { useState, type ReactNode } from 'react'
import {
  SectionHostContext,
  StepIdContext,
  WizardNavContext,
  type SectionController,
} from './sectionControllerHooks'
import type { SetupStepId } from '../types'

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

/** Hosts one section and exposes its save/dirty state to the wizard footer or settings toolbar. */
export function SectionHost({ children }: { children: (controller: SectionController | null) => ReactNode }) {
  const [controller, setController] = useState<SectionController | null>(null)
  return <SectionHostContext.Provider value={setController}>{children(controller)}</SectionHostContext.Provider>
}
