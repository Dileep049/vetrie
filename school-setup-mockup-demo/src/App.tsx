import { SetupShell } from './shell/SetupShell'
import { SetupProvider, useSetup } from './state/SetupContext'
import { CampusStep } from './steps/CampusStep'
import { CurriculumStep } from './steps/CurriculumStep'
import { ReviewStep } from './steps/ReviewStep'
import { StructureStep } from './steps/StructureStep'
import { TimetableStep } from './steps/TimetableStep'
import { WelcomeStep } from './steps/WelcomeStep'
import { WorkloadStep } from './steps/WorkloadStep'
import { YearCalendarStep } from './steps/YearCalendarStep'

function WizardBody() {
  const { state } = useSetup()

  switch (state.currentStep) {
    case 0:
      return <WelcomeStep />
    case 1:
      return <YearCalendarStep />
    case 2:
      return <StructureStep />
    case 3:
      return <CampusStep />
    case 4:
      return <CurriculumStep />
    case 5:
      return <WorkloadStep />
    case 6:
      return <TimetableStep />
    case 7:
      return <ReviewStep />
    default:
      return <WelcomeStep />
  }
}

export default function App() {
  return (
    <SetupProvider>
      <SetupShell>
        <WizardBody />
      </SetupShell>
    </SetupProvider>
  )
}
