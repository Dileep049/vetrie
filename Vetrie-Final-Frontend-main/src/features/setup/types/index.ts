export const SETUP_STEP_IDS = [
  'profile',
  'year',
  'structure',
  'campus',
  'curriculum',
  'workload',
  'timetable',
  'review',
] as const

export type SetupStepId = (typeof SETUP_STEP_IDS)[number]
export type SetupStatus = 'not_started' | 'in_progress' | 'handed_over' | 'completed'
export type SetupStepState = 'pending' | 'done' | 'skipped'

export interface SetupStepConfig {
  id: SetupStepId
  enabled: boolean
  required: boolean
  locked?: boolean
  order: number
}

export interface SetupStep extends SetupStepConfig {
  state: SetupStepState
}

export interface StepCheck {
  ok: boolean
  messages: string[]
}

export interface SetupState {
  schoolId: string
  tenantId: string
  schoolName: string
  isSetupCompleted?: boolean
  status: SetupStatus
  templateId: string | null
  templateName: string
  catalogPreset: string
  steps: SetupStep[]
  stepOverrides: Array<Partial<SetupStepConfig> & { id: SetupStepId }>
  currentStepId: SetupStepId
  lastCompletedStep?: number
  stepDrafts?: Partial<Record<SetupStepId, unknown>>
  startedBy?: string
  handedOverTo?: string
  handedOverAt?: string
  completedAt?: string
  checks: Partial<Record<SetupStepId, StepCheck>>
}

export interface SetupTemplate {
  id: string
  tenantId?: string
  name: string
  description?: string
  steps: SetupStepConfig[]
  catalogPreset: string
  isDefault: boolean
  createdAt: string
  updatedAt: string
}

export const CATALOG_LIST_KEYS = [
  'syllabuses',
  'previousBoards',
  'divisionKinds',
  'departmentPresets',
  'designations',
  'headTitles',
  'roomKinds',
  'specialRoomPresets',
  'blockNamePresets',
  'subjectTemplates',
  'paperTemplates',
] as const

export type CatalogListKey = (typeof CATALOG_LIST_KEYS)[number]

export interface CatalogItem {
  id: string
  label: string
  code?: string
  active: boolean
  order: number
  meta?: Record<string, unknown>
}

export type SchoolCatalog = Record<CatalogListKey, CatalogItem[]> & {
  id: string
  preset: string
  updatedAt?: string
}

export const CATALOG_PRESETS = [
  { value: 'default', label: 'Generic K-12' },
  { value: 'cbse-k12', label: 'CBSE K-12' },
  { value: 'igcse-k12', label: 'Cambridge / IGCSE K-12' },
]

export type CustomFieldEntity = 'division' | 'grade' | 'section' | 'room' | 'block' | 'subject' | 'academicYear'
export type CustomFieldType = 'text' | 'number' | 'select' | 'multiselect' | 'date' | 'boolean'

export interface CustomFieldDefinition {
  id: string
  entity: CustomFieldEntity
  key: string
  label: string
  type: CustomFieldType
  options: string[]
  required: boolean
  order: number
  active: boolean
}

export type CustomFieldValues = Record<string, unknown>

export interface SchoolProfile {
  id: string
  name: string
  code: string
  tenantName?: string
  email?: string
  phone?: string
  address?: string
  city?: string
  state?: string
  country?: string
  pincode?: string
  principalName?: string
  board?: string
  principalId: string
  vicePrincipalId: string
  lowerHead: { staffId?: string; title?: string }
  upperCoordinatorId: string
}

export interface SchoolBranding {
  appName: string
  logoUrl: string
  faviconUrl: string
  campusImageUrl?: string
  palette: { primary?: string; secondary?: string; tertiary?: string }
  themeId: string
  schoolName?: string
  schoolCode?: string
  address?: string
  phone?: string
  email?: string
}

export interface Term {
  id: string
  name: string
  start: string
  end: string
}

export interface Holiday {
  id: string
  date: string
  name: string
  type?: string
}

export interface AcademicYear {
  id: string
  label: string
  start?: string
  end?: string
  status: 'draft' | 'active' | 'closed'
  isCurrent: boolean
  terms: Term[]
  holidays: Holiday[]
  weekends: boolean[]
  customFields?: CustomFieldValues
}

export interface BreakSlot {
  id: string
  label: string
  start: string
  end: string
}

export interface DayTiming {
  dayIndex: number
  enabled: boolean
  dayStart: string
  dayEnd: string
}

export interface TimetableDisplayPreferences {
  format?: 'horizontal' | 'vertical'
  mode?: 'code' | 'name'
  showSubject?: boolean
  showTeacher?: boolean
  showRoom?: boolean
  showClass?: boolean
  showResource?: boolean
}

export interface BellSchedule {
  id: string
  academicYearId: string
  divisionId: string
  name: string
  dayStart: string
  dayEnd: string
  lessonsPerDay: number
  lessonMinutes: number
  breaks: BreakSlot[]
  assemblySlot: string
  assemblyMinutes: number
  workingDays?: boolean[]
  dayTimings?: DayTiming[]
  clockFormat?: '12h' | '24h'
  assemblyMode?: 'school' | 'division'
  assemblyDayIndex?: number
  assemblyPeriod?: number
  displayPreferences?: TimetableDisplayPreferences
}

export interface LeadershipMember {
  id: string
  staffId: string
  designation: string
}

export interface Division {
  id: string
  kindId: string
  kind: string
  name: string
  code: string
  syllabuses: string[]
  seniorSpan?: 'to-10' | 'to-12'
  leadership: LeadershipMember[]
  order: number
  customFields?: CustomFieldValues
}

export type CapacityMode = 'fixed' | 'dynamic'

export interface Section {
  id: string
  name: string
  capacityMode: CapacityMode
  capacity?: number
  classTeacherIds: string[]
  customFields?: CustomFieldValues
}

export interface Grade {
  id: string
  name: string
  gradeLabel: string
  academicYear: string
  academicYearId?: string
  divisionId?: string
  capacityMode: CapacityMode
  capacity?: number
  coordinatorId?: string
  order: number
  sections: Section[]
  status: 'active' | 'archived'
  customFields?: CustomFieldValues
}

export interface Floor {
  id: string
  name: string
  level: number
}

export interface Building {
  id: string
  name: string
  floors: Floor[]
}

export interface CampusBlock {
  id: string
  name: string
  divisionId: string
  buildings: Building[]
  customFields?: CustomFieldValues
}

export interface Room {
  id: string
  number: string
  code?: string
  name?: string
  kind: string
  blockId: string
  buildingId?: string
  floorId?: string
  gradeId?: string
  sectionId?: string
  capacity?: number
  isSpecial: boolean
  customFields?: CustomFieldValues
}

export interface Department {
  id: string
  name: string
  hodId?: string
  active: boolean
}

export interface PaperComponent {
  id: string
  code: string
  name: string
  gradeIds: string[]
}

export type SubjectRequirementType = 'compulsory' | 'optional'

export interface Subject {
  id: string
  templateId?: string
  code: string
  name: string
  divisionId: string
  departmentId: string
  syllabus: string
  requirementType?: SubjectRequirementType
  optionGroup?: string
  lessonsPerWeek: number
  gradeLessons?: Record<string, number>
  order?: number
  leadId?: string
  gradeIds: string[]
  papers: PaperComponent[]
  customFields?: CustomFieldValues
}

export interface Approval {
  by: string
  at: string
}

export interface WorkloadAllocation {
  id: string
  gradeId?: string
  sectionId?: string
  sectionName?: string
  groupLabel?: string
  teacherId: string
  lessons: number
  splitClasses?: string
}

export interface WorkloadResourceReq {
  roomId?: string
  code: string
  name?: string
  count: number
}

export interface WorkloadRow {
  id: string
  subjectId: string
  teacherId: string
  hoursPerWeek: number
  allocations?: WorkloadAllocation[]
  sectionCountOverrides?: Record<string, number>
  lessonSplitPattern?: string
  resourceRequirements?: WorkloadResourceReq[]
  hodApproval: Approval | null
  principalApproval: Approval | null
  sectionCount: number
  totalLessons: number
}

export interface StaffDuty {
  id: string
  staffId: string
  dutyType: string
  dayPattern?: string
  slotsPerWeek: number
  minutesPerSlot: number
  divisionId?: string
  notes?: string
}

export interface RolloverPayload {
  sourceYearId: string
  targetLabel: string
  divisions: Array<{
    divisionId: string
    enabled: boolean
    grades: Array<{
      gradeId: string
      enabled: boolean
      coordinatorId?: string
      sections: Array<{
        sectionId: string
        enabled: boolean
        classTeacherIds?: string[]
      }>
    }>
  }>
  terms?: Array<{ id?: string; name: string; start: string; end: string }>
}

export interface StaffOption {
  id: string
  name: string
  designation: string
  department: string
}
