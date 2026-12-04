export type { Student, StudentStatus, Gender } from './student'
export type { StaffMember, StaffStatus } from './staff'
export type { Parent, ParentRelation, ParentStatus } from './parent'
export type {
  Admission,
  AdmissionStatus,
  AdmissionSource,
  AdmissionParents,
  AdmissionTestRecord,
  AdmissionInterviewRecord,
  AdmissionEvaluation,
  SchoolEntityStats,
  StageAction,
} from './admission'
export {
  ADMISSION_STATUS_LABELS,
  ADMISSION_PIPELINE,
  STAGE_ACTION_LABELS,
  DEFAULT_TEST_SUBJECTS,
  normalizeAdmissionStatus,
  getStageActions,
} from './admission'
export type { ListParams, PaginatedResult } from '@/features/super-admin/types'
