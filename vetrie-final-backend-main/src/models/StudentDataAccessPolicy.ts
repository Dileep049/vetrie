import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type StudentProfileSectionKey =
  | 'personal'
  | 'parent_guardian'
  | 'academic_enrollment'
  | 'documents'
  | 'confidential_documents'
  | 'academic_tracking'
  | 'communication'
  | 'discipline'
  | 'health'
  | 'counselling'
  | 'finance'
  | 'attendance'
  | 'exam_results'
  | 'emergency_contacts'

export type StudentAccessScope =
  | 'all_authorized'
  | 'assigned_classes'
  | 'assigned_sections'
  | 'assigned_subjects'
  | 'selected_classes'
  | 'selected_sections'
  | 'selected_students'
  | 'own_children'
  | 'own_profile'
  | 'no_access'

export interface StudentAccessActions {
  view: boolean
  create: boolean
  edit: boolean
  delete: boolean
  approve: boolean
  download: boolean
  export: boolean
  print: boolean
  managePermissions: boolean
}

export interface SectionAccessRule {
  scope: StudentAccessScope
  selectedClasses?: string[]
  selectedSections?: string[]
  selectedSubjectIds?: string[]
  selectedStudentIds?: string[]
  academicYears?: string[]
  explicitDeny?: boolean
  actions: StudentAccessActions
}

export interface RoleStudentAccessPolicy {
  roleSlug: string
  roleName: string
  sections: Partial<Record<StudentProfileSectionKey, SectionAccessRule>>
}

export interface UserStudentAccessException {
  id: string
  userId: string
  userEmail?: string
  userName?: string
  section: StudentProfileSectionKey
  scope: StudentAccessScope
  selectedClasses?: string[]
  selectedSections?: string[]
  selectedSubjectIds?: string[]
  selectedStudentIds?: string[]
  academicYears?: string[]
  explicitDeny: boolean
  actions: StudentAccessActions
  notes?: string
  updatedBy?: string
  updatedAt?: string
}

export interface DisciplineCategoryPolicy {
  category: string
  sensitive?: boolean
  publishedOnlyForParentStudent?: boolean
  roleActions?: Record<
    string,
    {
      view?: boolean
      create?: boolean
      edit?: boolean
      delete?: boolean
      approve?: boolean
      explicitDeny?: boolean
      confidentialityLevels?: Array<'standard' | 'restricted' | 'highly_confidential'>
    }
  >
}

export interface HealthFieldPermissionRule {
  roleSlug: string
  explicitDeny?: boolean
  emergencyMedical: boolean
  medicalHistory: boolean
  allergies: boolean
  bloodGroup: boolean
  medications: boolean
  vaccinations: boolean
  checkups: boolean
  medicalCertificates: boolean
  disabilityInfo: boolean
  doctorHospitalDetails: boolean
  confidentialMedicalNotes: boolean
  canEdit?: boolean
  canDownload?: boolean
  canExport?: boolean
  publishedOnly?: boolean
}

export interface IStudentDataAccessPolicy {
  id: string
  tenantId: string
  schoolId: string
  sensitiveSections: Record<StudentProfileSectionKey, boolean>
  rolePolicies: RoleStudentAccessPolicy[]
  userExceptions: UserStudentAccessException[]
  disciplineCategoryRules: DisciplineCategoryPolicy[]
  healthPermissionRules: HealthFieldPermissionRule[]
  electiveMinDefault?: number
  electiveMaxDefault?: number
  updatedBy?: string
  createdAt: string
  updatedAt: string
}

const schema = defineSchoolScopedSchema(
  {
    sensitiveSections: { type: Schema.Types.Mixed, default: {} },
    rolePolicies: { type: [Schema.Types.Mixed], default: [] },
    userExceptions: { type: [Schema.Types.Mixed], default: [] },
    disciplineCategoryRules: { type: [Schema.Types.Mixed], default: [] },
    healthPermissionRules: { type: [Schema.Types.Mixed], default: [] },
    electiveMinDefault: { type: Number, default: 0 },
    electiveMaxDefault: { type: Number, default: 4 },
    updatedBy: String,
  },
  'student_data_access_policies',
)

export const StudentDataAccessPolicyModel = model<IStudentDataAccessPolicy>(
  'StudentDataAccessPolicy',
  schema,
)
