import type { ComponentType } from 'react'
import { ProfileSection } from './sections/ProfileSection'
import { AcademicYearSection } from './sections/AcademicYearSection'
import { StructureSection } from './sections/StructureSection'
import { CampusSection } from './sections/CampusSection'
import { CurriculumSection } from './sections/CurriculumSection'
import { WorkloadSection } from './sections/WorkloadSection'
import { BellScheduleSection } from './sections/BellScheduleSection'
import { ReviewSection } from './sections/ReviewSection'
import type { SetupStepId } from './types'

export interface StepDefinition {
  label: string
  short: string
  description: string
  Section: ComponentType
  dependsOn: SetupStepId[]
  /** Settings route slug; review has no settings page. */
  settingsSlug?: string
}

/**
 * Every step the wizard knows how to render. Which of them run, their order and whether they
 * are required come from the school's setup template on the server.
 */
export const STEP_REGISTRY: Record<SetupStepId, StepDefinition> = {
  profile: {
    label: 'School profile',
    short: 'School',
    description: 'Name, leadership and divisions',
    Section: ProfileSection,
    dependsOn: [],
    settingsSlug: 'profile',
  },
  year: {
    label: 'Academic year',
    short: 'Year',
    description: 'Terms, working days and holidays',
    Section: AcademicYearSection,
    dependsOn: [],
    settingsSlug: 'year',
  },
  structure: {
    label: 'Structure',
    short: 'Structure',
    description: 'Grades, sections and coordinators',
    Section: StructureSection,
    dependsOn: ['profile'],
    settingsSlug: 'structure',
  },
  campus: {
    label: 'Campus',
    short: 'Campus',
    description: 'Blocks, buildings and rooms',
    Section: CampusSection,
    dependsOn: ['structure'],
    settingsSlug: 'campus',
  },
  curriculum: {
    label: 'Curriculum',
    short: 'Subjects',
    description: 'Departments and subjects',
    Section: CurriculumSection,
    dependsOn: ['structure'],
    settingsSlug: 'curriculum',
  },
  workload: {
    label: 'Staff workload',
    short: 'Workload',
    description: 'Teacher assignments and approvals',
    Section: WorkloadSection,
    dependsOn: ['curriculum'],
    settingsSlug: 'workload',
  },
  timetable: {
    label: 'Bell schedule',
    short: 'Slots',
    description: 'School hours, periods and breaks',
    Section: BellScheduleSection,
    dependsOn: ['year'],
    settingsSlug: 'bell-schedule',
  },
  review: {
    label: 'Review & finish',
    short: 'Finish',
    description: 'Check everything and activate the year',
    Section: ReviewSection,
    dependsOn: [],
  },
}
