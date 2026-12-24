import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { resolveSchoolScope } from '../middleware/tenantScope.js'
import { ClassSubjectAssignmentModel } from '../models/ClassSubjectAssignment.js'
import { ParentModel } from '../models/Parent.js'
import { Role } from '../models/Role.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { StaffModel } from '../models/Staff.js'
import { StudentModel, type IStudent } from '../models/Student.js'
import { StudentAccessAuditLogModel } from '../models/StudentAccessAuditLog.js'
import {
  StudentDataAccessPolicyModel,
  type DisciplineCategoryPolicy,
  type HealthFieldPermissionRule,
  type IStudentDataAccessPolicy,
  type RoleStudentAccessPolicy,
  type SectionAccessRule,
  type StudentAccessActions,
  type StudentAccessScope,
  type StudentProfileSectionKey,
  type UserStudentAccessException,
} from '../models/StudentDataAccessPolicy.js'
import { StudentParentLinkModel } from '../models/StudentParentLink.js'
import { User } from '../models/User.js'
import { withTimestamps } from '../models/base.js'
import { cacheDelPattern, cacheGet, cacheSet } from '../config/redis.js'
import { AppError, paginate } from '../utils/response.js'
import { resolveStudentIdForUser } from './studentAuth.service.js'

export const ALL_PROFILE_SECTIONS: Array<{
  key: StudentProfileSectionKey
  label: string
  defaultSensitive: boolean
}> = [
  { key: 'personal', label: 'Personal Information', defaultSensitive: false },
  { key: 'parent_guardian', label: 'Parent and Guardian Information', defaultSensitive: false },
  { key: 'academic_enrollment', label: 'Academic Enrollment', defaultSensitive: false },
  { key: 'documents', label: 'Documents', defaultSensitive: false },
  { key: 'confidential_documents', label: 'Confidential Documents', defaultSensitive: true },
  { key: 'academic_tracking', label: 'Academic Tracking', defaultSensitive: false },
  { key: 'communication', label: 'Communication', defaultSensitive: false },
  { key: 'discipline', label: 'Discipline and Behaviour', defaultSensitive: true },
  { key: 'health', label: 'Health Records', defaultSensitive: true },
  { key: 'counselling', label: 'Counselling Records', defaultSensitive: true },
  { key: 'finance', label: 'Financial Information', defaultSensitive: true },
  { key: 'attendance', label: 'Attendance', defaultSensitive: false },
  { key: 'exam_results', label: 'Examination Results', defaultSensitive: false },
  { key: 'emergency_contacts', label: 'Emergency Contacts', defaultSensitive: false },
]

export const DEFAULT_DISCIPLINE_CATEGORIES = [
  'Classroom Disruption',
  'Attendance Issues',
  'Academic Misconduct',
  'Bullying',
  'Physical Misconduct',
  'Behavioural Concerns',
  'Counselling',
  'Confidential Incidents',
  'Other',
]

export const STANDARD_SECURITY_ROLES: Array<{ slug: string; name: string }> = [
  { slug: 'super_admin', name: 'Super Admin' },
  { slug: 'admin', name: 'School Admin' },
  { slug: 'principal', name: 'Principal' },
  { slug: 'vice_principal', name: 'Vice Principal' },
  { slug: 'class_teacher', name: 'Class Teacher' },
  { slug: 'subject_teacher', name: 'Subject Teacher' },
  { slug: 'hod', name: 'Academic Coordinator / HOD' },
  { slug: 'hr', name: 'HR Staff' },
  { slug: 'accountant', name: 'Accountant' },
  { slug: 'receptionist', name: 'Receptionist' },
  { slug: 'cre', name: 'Admission Officer / CRE' },
  { slug: 'counsellor', name: 'Counsellor' },
  { slug: 'medical_staff', name: 'Medical Staff' },
  { slug: 'librarian', name: 'Librarian' },
  { slug: 'parent', name: 'Parent' },
  { slug: 'student', name: 'Student' },
]

const ADMIN_POLICY_ROLES = new Set(['super_admin', 'admin', 'principal'])

export type SecurityActionKey = keyof StudentAccessActions

function emptyActions(): StudentAccessActions {
  return {
    view: false,
    create: false,
    edit: false,
    delete: false,
    approve: false,
    download: false,
    export: false,
    print: false,
    managePermissions: false,
  }
}

function fullActions(managePermissions = false): StudentAccessActions {
  return {
    view: true,
    create: true,
    edit: true,
    delete: true,
    approve: true,
    download: true,
    export: true,
    print: true,
    managePermissions,
  }
}

function readOnlyActions(opts: Partial<StudentAccessActions> = {}): StudentAccessActions {
  return {
    ...emptyActions(),
    view: true,
    ...opts,
  }
}

function rule(
  scope: StudentAccessScope,
  actions: Partial<StudentAccessActions>,
  explicitDeny = false,
): SectionAccessRule {
  return {
    scope,
    explicitDeny,
    actions: { ...emptyActions(), ...actions },
  }
}

export function buildDefaultSensitiveSections(): Record<StudentProfileSectionKey, boolean> {
  const map = {} as Record<StudentProfileSectionKey, boolean>
  for (const s of ALL_PROFILE_SECTIONS) {
    map[s.key] = s.defaultSensitive
  }
  return map
}

function defaultRolePolicyForSlug(slug: string, name: string): RoleStudentAccessPolicy {
  const norm = slug.toLowerCase()
  const sections: Partial<Record<StudentProfileSectionKey, SectionAccessRule>> = {}

  if (norm === 'super_admin' || norm === 'admin') {
    for (const s of ALL_PROFILE_SECTIONS) {
      sections[s.key] = rule('all_authorized', fullActions(true))
    }
    return { roleSlug: slug, roleName: name, sections }
  }

  if (norm === 'principal' || norm === 'vice_principal') {
    for (const s of ALL_PROFILE_SECTIONS) {
      sections[s.key] = rule('all_authorized', {
        view: true,
        create: true,
        edit: true,
        delete: s.key !== 'finance',
        approve: true,
        download: true,
        export: true,
        print: true,
        managePermissions: norm === 'principal',
      })
    }
    return { roleSlug: slug, roleName: name, sections }
  }

  if (norm === 'hod' || norm === 'academic_coordinator') {
    sections.personal = rule('assigned_classes', readOnlyActions({ print: true }))
    sections.parent_guardian = rule('assigned_classes', readOnlyActions())
    sections.emergency_contacts = rule('assigned_classes', readOnlyActions())
    sections.academic_enrollment = rule('all_authorized', { view: true, create: true, edit: true, export: true })
    sections.academic_tracking = rule('all_authorized', { view: true, create: true, edit: true, export: true })
    sections.attendance = rule('all_authorized', { view: true, create: true, edit: true, export: true })
    sections.exam_results = rule('all_authorized', { view: true, create: true, edit: true, approve: true, export: true, print: true })
    sections.documents = rule('assigned_classes', { view: true, download: true })
    sections.communication = rule('assigned_classes', { view: true, create: true })
    sections.discipline = rule('assigned_classes', { view: true, create: true, edit: true })
    sections.health = rule('assigned_classes', readOnlyActions())
    sections.counselling = rule('no_access', emptyActions(), true)
    sections.confidential_documents = rule('no_access', emptyActions(), true)
    sections.finance = rule('no_access', emptyActions(), true)
    return { roleSlug: slug, roleName: name, sections }
  }

  if (norm === 'class_teacher') {
    sections.personal = rule('assigned_classes', readOnlyActions())
    sections.parent_guardian = rule('assigned_classes', readOnlyActions())
    sections.emergency_contacts = rule('assigned_classes', readOnlyActions())
    sections.academic_enrollment = rule('assigned_classes', { view: true, create: true, edit: true })
    sections.academic_tracking = rule('assigned_classes', { view: true, create: true, edit: true })
    sections.attendance = rule('assigned_classes', { view: true, create: true, edit: true, print: true })
    sections.exam_results = rule('assigned_classes', { view: true, create: true, edit: true, print: true })
    sections.communication = rule('assigned_classes', { view: true, create: true })
    sections.documents = rule('assigned_classes', { view: true, download: true })
    sections.discipline = rule('assigned_classes', { view: true, create: true, edit: true })
    sections.health = rule('assigned_classes', readOnlyActions())
    sections.counselling = rule('no_access', emptyActions(), true)
    sections.confidential_documents = rule('no_access', emptyActions(), true)
    sections.finance = rule('no_access', emptyActions(), true)
    return { roleSlug: slug, roleName: name, sections }
  }

  if (norm === 'subject_teacher' || norm === 'teacher') {
    sections.personal = rule('assigned_subjects', readOnlyActions())
    sections.parent_guardian = rule('assigned_subjects', readOnlyActions())
    sections.emergency_contacts = rule('assigned_subjects', readOnlyActions())
    sections.academic_enrollment = rule('assigned_subjects', readOnlyActions())
    sections.academic_tracking = rule('assigned_subjects', { view: true, create: true })
    sections.attendance = rule('assigned_subjects', { view: true, create: true, edit: true })
    sections.exam_results = rule('assigned_subjects', { view: true, create: true, edit: true })
    sections.communication = rule('assigned_subjects', { view: true, create: true })
    sections.discipline = rule('assigned_subjects', { view: true, create: true })
    sections.health = rule('no_access', emptyActions())
    sections.counselling = rule('no_access', emptyActions(), true)
    sections.documents = rule('no_access', emptyActions())
    sections.confidential_documents = rule('no_access', emptyActions(), true)
    sections.finance = rule('no_access', emptyActions(), true)
    return { roleSlug: slug, roleName: name, sections }
  }

  if (norm === 'counsellor') {
    sections.personal = rule('all_authorized', readOnlyActions())
    sections.parent_guardian = rule('all_authorized', readOnlyActions())
    sections.emergency_contacts = rule('all_authorized', readOnlyActions())
    sections.academic_tracking = rule('all_authorized', readOnlyActions())
    sections.communication = rule('all_authorized', { view: true, create: true })
    sections.discipline = rule('all_authorized', { view: true, create: true, edit: true })
    sections.counselling = rule('all_authorized', { view: true, create: true, edit: true, print: true })
    sections.health = rule('no_access', emptyActions())
    sections.finance = rule('no_access', emptyActions(), true)
    return { roleSlug: slug, roleName: name, sections }
  }

  if (norm === 'medical_staff' || norm === 'medical' || norm === 'nurse') {
    sections.personal = rule('all_authorized', readOnlyActions())
    sections.emergency_contacts = rule('all_authorized', readOnlyActions())
    sections.parent_guardian = rule('all_authorized', readOnlyActions())
    sections.health = rule('all_authorized', {
      view: true,
      create: true,
      edit: true,
      delete: true,
      download: true,
      print: true,
    })
    sections.finance = rule('no_access', emptyActions(), true)
    sections.discipline = rule('no_access', emptyActions(), true)
    sections.counselling = rule('no_access', emptyActions(), true)
    return { roleSlug: slug, roleName: name, sections }
  }

  if (norm === 'accountant' || norm === 'accounts') {
    sections.personal = rule('all_authorized', readOnlyActions())
    sections.parent_guardian = rule('all_authorized', readOnlyActions())
    sections.academic_enrollment = rule('all_authorized', readOnlyActions())
    sections.finance = rule('all_authorized', {
      view: true,
      create: true,
      edit: true,
      approve: true,
      download: true,
      export: true,
      print: true,
    })
    sections.health = rule('no_access', emptyActions(), true)
    sections.discipline = rule('no_access', emptyActions(), true)
    sections.counselling = rule('no_access', emptyActions(), true)
    sections.confidential_documents = rule('no_access', emptyActions(), true)
    return { roleSlug: slug, roleName: name, sections }
  }

  if (norm === 'hr') {
    sections.personal = rule('all_authorized', readOnlyActions())
    sections.parent_guardian = rule('all_authorized', readOnlyActions())
    sections.emergency_contacts = rule('all_authorized', readOnlyActions())
    sections.academic_enrollment = rule('all_authorized', readOnlyActions())
    sections.health = rule('all_authorized', readOnlyActions())
    sections.finance = rule('no_access', emptyActions(), true)
    sections.counselling = rule('no_access', emptyActions(), true)
    return { roleSlug: slug, roleName: name, sections }
  }

  if (norm === 'cre' || norm === 'crm' || norm === 'admission_officer' || norm === 'receptionist') {
    sections.personal = rule('all_authorized', { view: true, create: norm === 'cre' || norm === 'admission_officer', edit: norm === 'cre' || norm === 'admission_officer' })
    sections.parent_guardian = rule('all_authorized', readOnlyActions())
    sections.emergency_contacts = rule('all_authorized', readOnlyActions())
    sections.documents = rule('all_authorized', { view: true, download: true })
    sections.academic_enrollment = rule('all_authorized', readOnlyActions())
    sections.health = rule('no_access', emptyActions(), true)
    sections.discipline = rule('no_access', emptyActions(), true)
    sections.counselling = rule('no_access', emptyActions(), true)
    sections.finance = rule('no_access', emptyActions(), true)
    return { roleSlug: slug, roleName: name, sections }
  }

  if (norm === 'librarian' || norm === 'staff') {
    sections.personal = rule('all_authorized', readOnlyActions())
    sections.academic_enrollment = rule('all_authorized', readOnlyActions())
    sections.emergency_contacts = rule('all_authorized', readOnlyActions())
    if (norm === 'staff') {
      sections.health = rule('all_authorized', readOnlyActions())
    }
    sections.finance = rule('no_access', emptyActions(), true)
    sections.counselling = rule('no_access', emptyActions(), true)
    return { roleSlug: slug, roleName: name, sections }
  }

  if (norm === 'parent') {
    sections.personal = rule('own_children', readOnlyActions())
    sections.parent_guardian = rule('own_children', readOnlyActions())
    sections.emergency_contacts = rule('own_children', readOnlyActions())
    sections.academic_enrollment = rule('own_children', readOnlyActions())
    sections.academic_tracking = rule('own_children', readOnlyActions())
    sections.attendance = rule('own_children', readOnlyActions())
    sections.exam_results = rule('own_children', readOnlyActions({ download: true, print: true }))
    sections.documents = rule('own_children', { view: true, download: true })
    sections.communication = rule('own_children', readOnlyActions())
    sections.finance = rule('own_children', readOnlyActions({ download: true, print: true }))
    sections.discipline = rule('own_children', readOnlyActions())
    sections.health = rule('own_children', readOnlyActions())
    sections.counselling = rule('no_access', emptyActions(), true)
    sections.confidential_documents = rule('no_access', emptyActions(), true)
    return { roleSlug: slug, roleName: name, sections }
  }

  if (norm === 'student') {
    sections.personal = rule('own_profile', readOnlyActions())
    sections.parent_guardian = rule('own_profile', readOnlyActions())
    sections.emergency_contacts = rule('own_profile', readOnlyActions())
    sections.academic_enrollment = rule('own_profile', readOnlyActions())
    sections.academic_tracking = rule('own_profile', readOnlyActions())
    sections.attendance = rule('own_profile', readOnlyActions())
    sections.exam_results = rule('own_profile', readOnlyActions({ download: true, print: true }))
    sections.documents = rule('own_profile', { view: true, download: true })
    sections.communication = rule('own_profile', readOnlyActions())
    sections.finance = rule('own_profile', readOnlyActions({ print: true }))
    sections.discipline = rule('own_profile', readOnlyActions())
    sections.health = rule('own_profile', readOnlyActions())
    sections.counselling = rule('no_access', emptyActions(), true)
    sections.confidential_documents = rule('no_access', emptyActions(), true)
    return { roleSlug: slug, roleName: name, sections }
  }

  // Custom / unknown role: least-privilege default
  sections.personal = rule('all_authorized', readOnlyActions())
  return { roleSlug: slug, roleName: name, sections }
}

export function buildDefaultDisciplineCategories(): DisciplineCategoryPolicy[] {
  return DEFAULT_DISCIPLINE_CATEGORIES.map((category) => {
    const isSensitiveCat = category === 'Counselling' || category === 'Confidential Incidents'
    return {
      category,
      sensitive: isSensitiveCat,
      publishedOnlyForParentStudent: true,
      roleActions: {
        admin: { view: true, create: true, edit: true, delete: true, approve: true, confidentialityLevels: ['standard', 'restricted', 'highly_confidential'] },
        super_admin: { view: true, create: true, edit: true, delete: true, approve: true, confidentialityLevels: ['standard', 'restricted', 'highly_confidential'] },
        principal: { view: true, create: true, edit: true, delete: true, approve: true, confidentialityLevels: ['standard', 'restricted', 'highly_confidential'] },
        vice_principal: { view: true, create: true, edit: true, approve: true, confidentialityLevels: ['standard', 'restricted'] },
        class_teacher: isSensitiveCat
          ? { view: false, create: false, edit: false, explicitDeny: true, confidentialityLevels: [] }
          : { view: true, create: true, edit: true, confidentialityLevels: ['standard'] },
        subject_teacher: isSensitiveCat
          ? { view: false, create: false, edit: false, explicitDeny: true, confidentialityLevels: [] }
          : { view: category === 'Classroom Disruption' || category === 'Behavioural Concerns', create: true, confidentialityLevels: ['standard'] },
        teacher: isSensitiveCat
          ? { view: false, create: false, edit: false, explicitDeny: true, confidentialityLevels: [] }
          : { view: true, create: true, confidentialityLevels: ['standard'] },
        counsellor: {
          view: true,
          create: true,
          edit: true,
          confidentialityLevels: ['standard', 'restricted', 'highly_confidential'],
        },
        parent: isSensitiveCat
          ? { view: false, explicitDeny: true, confidentialityLevels: [] }
          : { view: true, confidentialityLevels: ['standard'] },
        student: isSensitiveCat
          ? { view: false, explicitDeny: true, confidentialityLevels: [] }
          : { view: true, confidentialityLevels: ['standard'] },
      },
    }
  })
}

export function buildDefaultHealthRules(): HealthFieldPermissionRule[] {
  return [
    {
      roleSlug: 'super_admin',
      emergencyMedical: true, medicalHistory: true, allergies: true, bloodGroup: true,
      medications: true, vaccinations: true, checkups: true, medicalCertificates: true,
      disabilityInfo: true, doctorHospitalDetails: true, confidentialMedicalNotes: true,
      canEdit: true, canDownload: true, canExport: true,
    },
    {
      roleSlug: 'admin',
      emergencyMedical: true, medicalHistory: true, allergies: true, bloodGroup: true,
      medications: true, vaccinations: true, checkups: true, medicalCertificates: true,
      disabilityInfo: true, doctorHospitalDetails: true, confidentialMedicalNotes: true,
      canEdit: true, canDownload: true, canExport: true,
    },
    {
      roleSlug: 'principal',
      emergencyMedical: true, medicalHistory: true, allergies: true, bloodGroup: true,
      medications: true, vaccinations: true, checkups: true, medicalCertificates: true,
      disabilityInfo: true, doctorHospitalDetails: true, confidentialMedicalNotes: true,
      canEdit: true, canDownload: true, canExport: true,
    },
    {
      roleSlug: 'medical_staff',
      emergencyMedical: true, medicalHistory: true, allergies: true, bloodGroup: true,
      medications: true, vaccinations: true, checkups: true, medicalCertificates: true,
      disabilityInfo: true, doctorHospitalDetails: true, confidentialMedicalNotes: true,
      canEdit: true, canDownload: true, canExport: false,
    },
    {
      roleSlug: 'class_teacher',
      emergencyMedical: true, medicalHistory: false, allergies: true, bloodGroup: true,
      medications: false, vaccinations: false, checkups: false, medicalCertificates: false,
      disabilityInfo: false, doctorHospitalDetails: false, confidentialMedicalNotes: false,
      canEdit: false, canDownload: false, canExport: false,
    },
    {
      roleSlug: 'teacher',
      emergencyMedical: true, medicalHistory: false, allergies: true, bloodGroup: true,
      medications: false, vaccinations: false, checkups: false, medicalCertificates: false,
      disabilityInfo: false, doctorHospitalDetails: false, confidentialMedicalNotes: false,
      canEdit: false, canDownload: false, canExport: false,
    },
    {
      roleSlug: 'subject_teacher',
      emergencyMedical: false, medicalHistory: false, allergies: false, bloodGroup: false,
      medications: false, vaccinations: false, checkups: false, medicalCertificates: false,
      disabilityInfo: false, doctorHospitalDetails: false, confidentialMedicalNotes: false,
      canEdit: false, canDownload: false, canExport: false,
    },
    {
      roleSlug: 'accountant',
      explicitDeny: true,
      emergencyMedical: false, medicalHistory: false, allergies: false, bloodGroup: false,
      medications: false, vaccinations: false, checkups: false, medicalCertificates: false,
      disabilityInfo: false, doctorHospitalDetails: false, confidentialMedicalNotes: false,
      canEdit: false, canDownload: false, canExport: false,
    },
    {
      roleSlug: 'parent',
      emergencyMedical: true, medicalHistory: true, allergies: true, bloodGroup: true,
      medications: true, vaccinations: true, checkups: true, medicalCertificates: true,
      disabilityInfo: true, doctorHospitalDetails: true, confidentialMedicalNotes: false,
      canEdit: false, canDownload: true, canExport: false, publishedOnly: true,
    },
    {
      roleSlug: 'student',
      emergencyMedical: true, medicalHistory: false, allergies: true, bloodGroup: true,
      medications: false, vaccinations: true, checkups: true, medicalCertificates: false,
      disabilityInfo: false, doctorHospitalDetails: false, confidentialMedicalNotes: false,
      canEdit: false, canDownload: false, canExport: false, publishedOnly: true,
    },
  ]
}

export function buildDefaultStudentAccessPolicy(
  tenantId: string,
  schoolId: string,
  customRoles: Array<{ slug: string; name: string }> = [],
): IStudentDataAccessPolicy {
  const seen = new Set<string>()
  const rolePolicies: RoleStudentAccessPolicy[] = []
  for (const r of [...STANDARD_SECURITY_ROLES, ...customRoles]) {
    const key = r.slug.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    rolePolicies.push(defaultRolePolicyForSlug(r.slug, r.name))
  }

  return withTimestamps({
    id: `sdap-${uuidv4().slice(0, 8)}`,
    tenantId,
    schoolId,
    sensitiveSections: buildDefaultSensitiveSections(),
    rolePolicies,
    userExceptions: [],
    disciplineCategoryRules: buildDefaultDisciplineCategories(),
    healthPermissionRules: buildDefaultHealthRules(),
    electiveMinDefault: 0,
    electiveMaxDefault: 4,
  })
}

function policyCacheKey(schoolId: string) {
  return `cache:student_access_policy:${schoolId}`
}

export async function invalidateStudentSecurityCaches(schoolId?: string) {
  if (schoolId) {
    await cacheDelPattern(`cache:student_access_policy:${schoolId}*`)
  } else {
    await cacheDelPattern('cache:student_access_policy:*')
  }
  await cacheDelPattern('cache:*/school/student-access*')
  await cacheDelPattern('cache:*/school/students*')
}

export async function getOrInitPolicy(tenantId: string, schoolId: string): Promise<IStudentDataAccessPolicy> {
  const key = policyCacheKey(schoolId)
  const cached = await cacheGet<IStudentDataAccessPolicy>(key)
  if (cached) return cached

  let doc = await StudentDataAccessPolicyModel.findOne({ schoolId }).lean()
  const dbRoles = await Role.find(tenantId ? { $or: [{ tenantId }, { isSystem: true }] } : {})
    .select('slug name')
    .lean()

  if (!doc) {
    const fresh = buildDefaultStudentAccessPolicy(tenantId, schoolId, dbRoles)
    await StudentDataAccessPolicyModel.create(fresh)
    await cacheSet(key, fresh, 120)
    return fresh
  }

  // Ensure any newly created custom role is represented in policy without overwriting existing rules
  const existingSlugs = new Set((doc.rolePolicies || []).map((r) => r.roleSlug.toLowerCase()))
  const missingRoles = dbRoles.filter((r) => !existingSlugs.has(r.slug.toLowerCase()))
  if (missingRoles.length > 0) {
    const additions = missingRoles.map((r) => defaultRolePolicyForSlug(r.slug, r.name))
    const mergedPolicies = [...(doc.rolePolicies || []), ...additions]
    await StudentDataAccessPolicyModel.updateOne(
      { schoolId },
      { $set: { rolePolicies: mergedPolicies } },
    )
    doc = { ...doc, rolePolicies: mergedPolicies }
  }

  await cacheSet(key, doc, 120)
  return doc
}

export interface CallerSecurityContext {
  userId: string
  userName: string
  userRole: string
  roleSlugs: string[]
  tenantId: string
  schoolId: string
  staffId?: string
  assignedClasses: Array<{ className: string; sectionName: string; academicYear?: string }>
  assignedSubjects: Array<{ className: string; sectionName: string; subject: string }>
  linkedChildIds: string[]
  ownStudentId?: string | null
}

export async function resolveCallerContext(
  req: AuthRequest,
  targetSchoolScope?: { tenantId?: string; schoolId?: string },
): Promise<CallerSecurityContext> {
  if (!req.user) throw new AppError(401, 'Authentication required')
  const scope = resolveSchoolScope(req)
  const tenantId = String(targetSchoolScope?.tenantId || scope.tenantId || req.user.tenantId || '')
  const schoolId = String(targetSchoolScope?.schoolId || scope.schoolId || req.user.schoolId || '')
  const baseRole = String(req.user.role || '').toLowerCase()

  const userDoc = await User.findOne({ id: req.user.sub })
    .select('id firstName lastName email role roleId parentId studentId tenantId schoolId')
    .lean()

  const userName = userDoc
    ? `${userDoc.firstName} ${userDoc.lastName}`.trim()
    : req.user.email || req.user.sub

  const roleSlugs = new Set<string>([baseRole])
  if (userDoc?.roleId) {
    const rDoc = await Role.findOne({ id: userDoc.roleId }).select('slug').lean()
    if (rDoc?.slug) roleSlugs.add(rDoc.slug.toLowerCase())
  }

  let staffId: string | undefined
  let staffDoc: { id: string; designation?: string; academicRoles?: string[] } | null = null
  if (baseRole !== 'student' && baseRole !== 'parent' && req.user.email) {
    staffDoc = await StaffModel.findOne({
      ...(tenantId ? { tenantId } : {}),
      ...(schoolId ? { schoolId } : {}),
      email: req.user.email.toLowerCase(),
    })
      .select('id designation academicRoles')
      .lean()
    if (staffDoc) {
      staffId = staffDoc.id
      const des = (staffDoc.designation || '').toLowerCase()
      if (des.includes('medical') || des.includes('nurse') || des.includes('doctor')) {
        roleSlugs.add('medical_staff')
      }
      if (des.includes('counsellor') || des.includes('counselor')) {
        roleSlugs.add('counsellor')
      }
      if (des.includes('librarian')) {
        roleSlugs.add('librarian')
      }
      if (des.includes('receptionist')) {
        roleSlugs.add('receptionist')
      }
      if (des.includes('vice principal')) {
        roleSlugs.add('vice_principal')
      }
    }
  }

  const assignedClasses: CallerSecurityContext['assignedClasses'] = []
  const assignedSubjects: CallerSecurityContext['assignedSubjects'] = []

  if (staffId && schoolId) {
    const [classes, assignments] = await Promise.all([
      SchoolClassModel.find({ schoolId, status: 'active' }).lean(),
      ClassSubjectAssignmentModel.find({ schoolId, teacherId: staffId }).lean(),
    ])
    let isClassTeacher = false
    for (const cls of classes) {
      const clsLabel = cls.gradeLabel || cls.name
      for (const sec of cls.sections || []) {
        if (
          sec.classTeacherId === staffId ||
          sec.coordinatorId === staffId ||
          (Array.isArray(sec.classTeacherIds) && sec.classTeacherIds.includes(staffId))
        ) {
          isClassTeacher = true
          assignedClasses.push({
            className: clsLabel,
            sectionName: sec.name,
            academicYear: cls.academicYear,
          })
        }
      }
    }
    if (isClassTeacher) roleSlugs.add('class_teacher')

    for (const a of assignments) {
      assignedSubjects.push({
        className: a.className,
        sectionName: a.sectionName,
        subject: a.subject,
      })
    }
    if (assignments.length > 0 && baseRole === 'teacher') {
      roleSlugs.add('subject_teacher')
    }
  }

  let linkedChildIds: string[] = []
  if (baseRole === 'parent') {
    const parentIds = new Set<string>()
    if (userDoc?.parentId) parentIds.add(userDoc.parentId)
    if (req.user.parentId) parentIds.add(req.user.parentId)
    if (req.user.email) {
      const pDocs = await ParentModel.find({
        ...(schoolId ? { schoolId } : {}),
        email: req.user.email.toLowerCase(),
      })
        .select('id childrenIds')
        .lean()
      for (const p of pDocs) {
        parentIds.add(p.id)
        for (const cid of p.childrenIds || []) linkedChildIds.push(cid)
      }
    }
    if (parentIds.size > 0) {
      const links = await StudentParentLinkModel.find({
        ...(schoolId ? { schoolId } : {}),
        parentId: { $in: [...parentIds] },
      })
        .select('studentId')
        .lean()
      linkedChildIds = [...new Set([...linkedChildIds, ...links.map((l) => l.studentId)])]
    }
  }

  const ownStudentId = baseRole === 'student' ? await resolveStudentIdForUser(req.user) : null

  return {
    userId: req.user.sub,
    userName,
    userRole: baseRole,
    roleSlugs: [...roleSlugs],
    tenantId,
    schoolId,
    staffId,
    assignedClasses,
    assignedSubjects,
    linkedChildIds,
    ownStudentId,
  }
}

function matchesStudentScope(
  ctx: CallerSecurityContext,
  ruleObj: SectionAccessRule,
  student?: Pick<IStudent, 'id' | 'class' | 'section' | 'academicYear' | 'subjects'> | null,
): boolean {
  if (ruleObj.scope === 'no_access') return false

  if (
    ruleObj.academicYears?.length &&
    student?.academicYear &&
    !ruleObj.academicYears.some(
      (y) => y.replace(/[\u2013\u2014]/g, '-').toLowerCase() === student.academicYear!.replace(/[\u2013\u2014]/g, '-').toLowerCase(),
    )
  ) {
    return false
  }

  if (ruleObj.scope === 'all_authorized') return true

  if (!student) {
    return true
  }

  switch (ruleObj.scope) {
    case 'own_profile':
      return Boolean(ctx.ownStudentId && ctx.ownStudentId === student.id)
    case 'own_children':
      return ctx.linkedChildIds.includes(student.id)
    case 'selected_students':
      return Boolean(ruleObj.selectedStudentIds?.includes(student.id))
    case 'selected_classes':
      return Boolean(
        ruleObj.selectedClasses?.some(
          (c) => c.trim().toLowerCase() === String(student.class || '').trim().toLowerCase(),
        ),
      )
    case 'selected_sections': {
      const target = `${String(student.class || '').trim().toLowerCase()}|${String(student.section || '').trim().toLowerCase()}`
      const secOnly = String(student.section || '').trim().toLowerCase()
      return Boolean(
        ruleObj.selectedSections?.some((s) => {
          const norm = s.trim().toLowerCase()
          return norm === target || norm === secOnly || norm === `${String(student.class || '').trim().toLowerCase()}-${secOnly}`
        }),
      )
    }
    case 'assigned_classes':
      return ctx.assignedClasses.some(
        (ac) =>
          ac.className.toLowerCase() === String(student.class || '').trim().toLowerCase() &&
          ac.sectionName.toLowerCase() === String(student.section || '').trim().toLowerCase(),
      )
    case 'assigned_sections':
      return ctx.assignedClasses.some(
        (ac) => ac.sectionName.toLowerCase() === String(student.section || '').trim().toLowerCase(),
      )
    case 'assigned_subjects': {
      const stSubs = new Set((student.subjects || []).map((s) => s.trim().toLowerCase()))
      return ctx.assignedSubjects.some(
        (as) =>
          as.className.toLowerCase() === String(student.class || '').trim().toLowerCase() &&
          as.sectionName.toLowerCase() === String(student.section || '').trim().toLowerCase() &&
          (stSubs.size === 0 || stSubs.has(as.subject.trim().toLowerCase())),
      )
    }
    default:
      return false
  }
}

export async function evaluateSectionAccess(
  req: AuthRequest,
  params: {
    section: StudentProfileSectionKey
    action: SecurityActionKey
    student?: Pick<IStudent, 'id' | 'tenantId' | 'schoolId' | 'class' | 'section' | 'academicYear' | 'subjects'> | null
    policy?: IStudentDataAccessPolicy
    ctx?: CallerSecurityContext
  },
): Promise<{
  allowed: boolean
  reason?: string
  matchedScope?: StudentAccessScope
  isSensitive: boolean
}> {
  const ctx = params.ctx || (await resolveCallerContext(req, params.student || undefined))

  // Strict cross-school isolation check
  if (
    params.student &&
    ctx.userRole !== 'super_admin' &&
    ((params.student.tenantId && ctx.tenantId && params.student.tenantId !== ctx.tenantId) ||
      (params.student.schoolId && ctx.schoolId && params.student.schoolId !== ctx.schoolId))
  ) {
    return { allowed: false, reason: 'Cross-school student access denied', isSensitive: true }
  }

  const targetSchoolId = params.student?.schoolId || ctx.schoolId
  const targetTenantId = params.student?.tenantId || ctx.tenantId
  const policy =
    params.policy ||
    (targetSchoolId ? await getOrInitPolicy(targetTenantId, targetSchoolId) : buildDefaultStudentAccessPolicy(targetTenantId, targetSchoolId))

  const isSensitive = Boolean(policy.sensitiveSections?.[params.section])

  // Super Admin has full authority within tenant/school
  if (ctx.userRole === 'super_admin') {
    return { allowed: true, matchedScope: 'all_authorized', isSensitive }
  }

  // 1. Evaluate explicit user exceptions FIRST (explicit deny wins unconditionally!)
  const userRules = (policy.userExceptions || []).filter(
    (ex) =>
      ex.section === params.section &&
      (ex.userId === ctx.userId ||
        (ex.userEmail && req.user?.email && ex.userEmail.toLowerCase() === req.user.email.toLowerCase())),
  )

  for (const denyEx of userRules.filter((u) => u.explicitDeny)) {
    const scopeMatches = matchesStudentScope(ctx, denyEx, params.student)
    if (scopeMatches || denyEx.scope === 'no_access' || denyEx.scope === 'all_authorized') {
      return {
        allowed: false,
        reason: 'Explicit user deny rule applied',
        isSensitive,
      }
    }
  }

  for (const allowEx of userRules.filter((u) => !u.explicitDeny)) {
    if (allowEx.actions?.[params.action] && matchesStudentScope(ctx, allowEx, params.student)) {
      return {
        allowed: true,
        matchedScope: allowEx.scope,
        isSensitive,
      }
    }
  }

  // 2. Evaluate Role Policies (multi-role safe: explicit deny on ANY matching role blocks before allow!)
  const matchedPolicies = (policy.rolePolicies || []).filter((rp) =>
    ctx.roleSlugs.includes(rp.roleSlug.toLowerCase()),
  )

  for (const rp of matchedPolicies) {
    const secRule = rp.sections?.[params.section]
    if (secRule?.explicitDeny) {
      return {
        allowed: false,
        reason: `Explicit role deny rule on ${rp.roleName}`,
        isSensitive,
      }
    }
  }

  for (const rp of matchedPolicies) {
    const secRule = rp.sections?.[params.section]
    if (!secRule) continue
    if (secRule.actions?.[params.action] && matchesStudentScope(ctx, secRule, params.student)) {
      return {
        allowed: true,
        matchedScope: secRule.scope,
        isSensitive,
      }
    }
  }

  return {
    allowed: false,
    reason: isSensitive
      ? 'Restricted sensitive section — explicit permission required'
      : `Permission "${params.action}" on section "${params.section}" denied`,
    isSensitive,
  }
}

export async function recordStudentAccessAudit(
  req: AuthRequest,
  entry: {
    schoolId?: string
    tenantId?: string
    studentId?: string
    module: string
    profileSection: string
    recordCategory?: string
    action:
      | 'view'
      | 'create'
      | 'edit'
      | 'delete'
      | 'approve'
      | 'download'
      | 'export'
      | 'print'
      | 'manage_permissions'
      | 'permission_denied'
    granted: boolean
    reason?: string
    metadata?: Record<string, unknown>
  },
) {
  if (!req.user) return
  try {
    const scope = resolveSchoolScope(req)
    // Strip any potential confidential medical/disciplinary payload from metadata
    let safeMeta: Record<string, unknown> | undefined
    if (entry.metadata) {
      safeMeta = {}
      for (const [k, v] of Object.entries(entry.metadata)) {
        if (/medical|allerg|diagnos|note|description|incident|medication/i.test(k)) continue
        safeMeta[k] = v
      }
    }
    await StudentAccessAuditLogModel.create(
      withTimestamps({
        id: `sal-${uuidv4().slice(0, 8)}`,
        tenantId: String(entry.tenantId || scope.tenantId || req.user.tenantId || ''),
        schoolId: String(entry.schoolId || scope.schoolId || req.user.schoolId || ''),
        userId: req.user.sub,
        userName: req.user.email || req.user.sub,
        userRole: req.user.role,
        studentId: entry.studentId,
        module: entry.module,
        profileSection: entry.profileSection,
        recordCategory: entry.recordCategory,
        action: entry.action,
        granted: entry.granted,
        reason: entry.reason,
        metadata: safeMeta,
      }),
    )
  } catch {
    // Audit write should never break primary read flow if DB is momentarily unavailable
  }
}

export async function computeEffectiveStudentPermissions(
  req: AuthRequest,
  student?: Pick<IStudent, 'id' | 'tenantId' | 'schoolId' | 'class' | 'section' | 'academicYear' | 'subjects'> | null,
  explicitCtx?: CallerSecurityContext,
) {
  const ctx = explicitCtx || (await resolveCallerContext(req, student || undefined))
  const policy = ctx.schoolId
    ? await getOrInitPolicy(ctx.tenantId, ctx.schoolId)
    : buildDefaultStudentAccessPolicy(ctx.tenantId, ctx.schoolId)

  const sections: Record<
    string,
    {
      isSensitive: boolean
      scope?: StudentAccessScope
      actions: StudentAccessActions
    }
  > = {}

  for (const sec of ALL_PROFILE_SECTIONS) {
    const actions = emptyActions()
    const actionKeys: SecurityActionKey[] = [
      'view',
      'create',
      'edit',
      'delete',
      'approve',
      'download',
      'export',
      'print',
      'managePermissions',
    ]
    let matchedScope: StudentAccessScope | undefined
    for (const ak of actionKeys) {
      const res = await evaluateSectionAccess(req, {
        section: sec.key,
        action: ak,
        student,
        policy,
        ctx,
      })
      actions[ak] = res.allowed
      if (res.allowed && !matchedScope) matchedScope = res.matchedScope
    }
    sections[sec.key] = {
      isSensitive: Boolean(policy.sensitiveSections?.[sec.key]),
      scope: matchedScope ?? 'no_access',
      actions,
    }
  }

  return {
    roleSlugs: ctx.roleSlugs,
    sensitiveSections: policy.sensitiveSections,
    sections,
    disciplineCategories: policy.disciplineCategoryRules,
    healthFieldPermissions: resolveEffectiveHealthFields(ctx, policy),
  }
}

export function resolveEffectiveHealthFields(
  ctx: CallerSecurityContext,
  policy: IStudentDataAccessPolicy,
): HealthFieldPermissionRule {
  if (ctx.userRole === 'super_admin') {
    return buildDefaultHealthRules()[0]
  }

  const matched = (policy.healthPermissionRules || []).filter((r) =>
    ctx.roleSlugs.includes(r.roleSlug.toLowerCase()),
  )
  if (matched.some((m) => m.explicitDeny)) {
    return {
      roleSlug: ctx.userRole,
      explicitDeny: true,
      emergencyMedical: false,
      medicalHistory: false,
      allergies: false,
      bloodGroup: false,
      medications: false,
      vaccinations: false,
      checkups: false,
      medicalCertificates: false,
      disabilityInfo: false,
      doctorHospitalDetails: false,
      confidentialMedicalNotes: false,
      canEdit: false,
      canDownload: false,
      canExport: false,
    }
  }

  const combined: HealthFieldPermissionRule = {
    roleSlug: ctx.userRole,
    emergencyMedical: false,
    medicalHistory: false,
    allergies: false,
    bloodGroup: false,
    medications: false,
    vaccinations: false,
    checkups: false,
    medicalCertificates: false,
    disabilityInfo: false,
    doctorHospitalDetails: false,
    confidentialMedicalNotes: false,
    canEdit: false,
    canDownload: false,
    canExport: false,
    publishedOnly: ctx.userRole === 'parent' || ctx.userRole === 'student',
  }

  for (const r of matched) {
    if (r.emergencyMedical) combined.emergencyMedical = true
    if (r.medicalHistory) combined.medicalHistory = true
    if (r.allergies) combined.allergies = true
    if (r.bloodGroup) combined.bloodGroup = true
    if (r.medications) combined.medications = true
    if (r.vaccinations) combined.vaccinations = true
    if (r.checkups) combined.checkups = true
    if (r.medicalCertificates) combined.medicalCertificates = true
    if (r.disabilityInfo) combined.disabilityInfo = true
    if (r.doctorHospitalDetails) combined.doctorHospitalDetails = true
    if (r.confidentialMedicalNotes) combined.confidentialMedicalNotes = true
    if (r.canEdit) combined.canEdit = true
    if (r.canDownload) combined.canDownload = true
    if (r.canExport) combined.canExport = true
  }

  return combined
}

export async function canAccessDisciplineEvent(
  req: AuthRequest,
  policy: IStudentDataAccessPolicy,
  ctx: CallerSecurityContext,
  student: Pick<IStudent, 'id' | 'tenantId' | 'schoolId' | 'class' | 'section' | 'academicYear' | 'subjects'>,
  event: Record<string, unknown>,
  action: 'view' | 'create' | 'edit' | 'delete' | 'approve' = 'view',
): Promise<boolean> {
  const baseEval = await evaluateSectionAccess(req, {
    section: 'discipline',
    action,
    student,
    policy,
    ctx,
  })
  if (!baseEval.allowed) return false
  if (ctx.userRole === 'super_admin') return true

  const confidentiality = String(
    event.confidentiality ||
      (event.metadata as Record<string, unknown> | undefined)?.confidentiality ||
      'standard',
  ) as 'standard' | 'restricted' | 'highly_confidential'

  const allowedUserIds = Array.isArray(event.allowedUserIds)
    ? (event.allowedUserIds as string[])
    : undefined
  const allowedRoleSlugs = Array.isArray(event.allowedRoleSlugs)
    ? (event.allowedRoleSlugs as string[])
    : undefined

  if (confidentiality === 'highly_confidential') {
    const userExplicitlyListed = allowedUserIds?.includes(ctx.userId)
    const roleExplicitlyListed = allowedRoleSlugs?.some((s) => ctx.roleSlugs.includes(s.toLowerCase()))
    const isCreator = event.recordedByUserId && event.recordedByUserId === ctx.userId
    if (!userExplicitlyListed && !roleExplicitlyListed && !isCreator && !['admin', 'principal'].includes(ctx.userRole)) {
      return false
    }
  } else if (confidentiality === 'restricted' && (allowedRoleSlugs?.length || allowedUserIds?.length)) {
    const userOk = allowedUserIds?.includes(ctx.userId)
    const roleOk = allowedRoleSlugs?.some((s) => ctx.roleSlugs.includes(s.toLowerCase()))
    if (!userOk && !roleOk && !['admin', 'principal'].includes(ctx.userRole)) {
      return false
    }
  }

  // Parent & Student published gate
  if (ctx.userRole === 'parent') {
    const published = Boolean(
      event.publishedToParent ??
        (event.metadata as Record<string, unknown> | undefined)?.publishedToParent,
    )
    if (!published) return false
  }
  if (ctx.userRole === 'student') {
    const published = Boolean(
      event.publishedToStudent ??
        (event.metadata as Record<string, unknown> | undefined)?.publishedToStudent,
    )
    if (!published) return false
  }

  const catName = String(
    event.category ||
      (event.metadata as Record<string, unknown> | undefined)?.category ||
      'Other',
  ).trim()

  const catRule = (policy.disciplineCategoryRules || []).find(
    (c) => c.category.toLowerCase() === catName.toLowerCase(),
  )
  if (!catRule) return true

  // Check category-level explicit deny across matched roles
  for (const slug of ctx.roleSlugs) {
    const rRule = catRule.roleActions?.[slug]
    if (rRule?.explicitDeny) return false
  }

  // If category has roleActions configured for any of caller's roles, enforce them
  const matchingCatRules = ctx.roleSlugs
    .map((s) => catRule.roleActions?.[s])
    .filter(Boolean)

  if (matchingCatRules.length > 0) {
    const actionAllowed = matchingCatRules.some((r) => Boolean(r?.[action]))
    if (!actionAllowed) return false
    if (action === 'view') {
      const levelAllowed = matchingCatRules.some(
        (r) =>
          !r?.confidentialityLevels ||
          r.confidentialityLevels.includes(confidentiality),
      )
      if (!levelAllowed) return false
    }
  } else if (catRule.sensitive && !['admin', 'principal'].includes(ctx.userRole)) {
    return false
  }

  return true
}

export async function assertCanManageStudentPolicy(
  req: AuthRequest,
  tenantId: string,
  schoolId: string,
) {
  if (!req.user) throw new AppError(401, 'Authentication required')
  const role = req.user.role.toLowerCase()
  if (ADMIN_POLICY_ROLES.has(role)) return

  // Check if user was explicitly delegated managePermissions via policy
  const policy = await getOrInitPolicy(tenantId, schoolId)
  const res = await evaluateSectionAccess(req, {
    section: 'personal',
    action: 'managePermissions',
    policy,
  })
  if (!res.allowed) {
    await recordStudentAccessAudit(req, {
      tenantId,
      schoolId,
      module: 'student_data_access',
      profileSection: 'policy',
      action: 'permission_denied',
      granted: false,
      reason: 'Unauthorized attempt to manage student data access permissions',
    })
    throw new AppError(403, 'You are not authorized to manage student data permissions')
  }
}

export const studentAccessPolicyService = {
  async getPolicy(req: AuthRequest) {
    const scope = resolveSchoolScope(req)
    const tenantId = String(scope.tenantId || req.user?.tenantId || '')
    const schoolId = String(scope.schoolId || req.user?.schoolId || '')
    if (!schoolId) throw new AppError(400, 'School scope required')
    await assertCanManageStudentPolicy(req, tenantId, schoolId)

    const [policy, roles, classes, staff, students, users] = await Promise.all([
      getOrInitPolicy(tenantId, schoolId),
      Role.find(tenantId ? { $or: [{ tenantId }, { isSystem: true }] } : {})
        .select('id slug name isSystem')
        .lean(),
      SchoolClassModel.find({ schoolId, status: 'active' })
        .select('id name gradeLabel academicYear sections')
        .sort({ order: 1, gradeLabel: 1 })
        .lean(),
      StaffModel.find({ schoolId, status: 'active' })
        .select('id employeeId firstName lastName designation')
        .lean(),
      StudentModel.find({ schoolId })
        .select('id firstName lastName admissionNumber class section')
        .sort({ firstName: 1 })
        .limit(500)
        .lean(),
      User.find({ ...(tenantId ? { tenantId } : {}), isActive: true })
        .select('id email firstName lastName role')
        .limit(300)
        .lean(),
    ])

    return {
      policy,
      sections: ALL_PROFILE_SECTIONS,
      roles,
      classes,
      staff,
      students,
      users,
    }
  },

  async updatePolicy(req: AuthRequest, body: Record<string, unknown>) {
    const scope = resolveSchoolScope(req)
    const tenantId = String(scope.tenantId || req.user?.tenantId || '')
    const schoolId = String(scope.schoolId || req.user?.schoolId || '')
    if (!schoolId) throw new AppError(400, 'School scope required')

    // Never allow unauthorized users to change permissions OR escalate their own access
    if (!req.user || !ADMIN_POLICY_ROLES.has(req.user.role.toLowerCase())) {
      await assertCanManageStudentPolicy(req, tenantId, schoolId)
    }

    const existing = await getOrInitPolicy(tenantId, schoolId)
    const now = new Date().toISOString()

    // Prevent non-super_admin users from stripping super_admin managePermissions or granting self managePermissions via userExceptions
    const incomingExceptions = Array.isArray(body.userExceptions)
      ? (body.userExceptions as UserStudentAccessException[])
      : existing.userExceptions

    if (
      req.user &&
      !['super_admin', 'admin'].includes(req.user.role.toLowerCase()) &&
      incomingExceptions.some(
        (ex) =>
          (ex.userId === req.user!.sub || ex.userEmail === req.user!.email) &&
          ex.actions?.managePermissions,
      )
    ) {
      throw new AppError(403, 'Users cannot grant permission management to themselves')
    }

    const nextPatch = {
      sensitiveSections:
        body.sensitiveSections && typeof body.sensitiveSections === 'object'
          ? (body.sensitiveSections as Record<StudentProfileSectionKey, boolean>)
          : existing.sensitiveSections,
      rolePolicies: Array.isArray(body.rolePolicies)
        ? (body.rolePolicies as RoleStudentAccessPolicy[])
        : existing.rolePolicies,
      userExceptions: incomingExceptions,
      disciplineCategoryRules: Array.isArray(body.disciplineCategoryRules)
        ? (body.disciplineCategoryRules as DisciplineCategoryPolicy[])
        : existing.disciplineCategoryRules,
      healthPermissionRules: Array.isArray(body.healthPermissionRules)
        ? (body.healthPermissionRules as HealthFieldPermissionRule[])
        : existing.healthPermissionRules,
      electiveMinDefault:
        body.electiveMinDefault !== undefined
          ? Number(body.electiveMinDefault)
          : existing.electiveMinDefault ?? 0,
      electiveMaxDefault:
        body.electiveMaxDefault !== undefined
          ? Number(body.electiveMaxDefault)
          : existing.electiveMaxDefault ?? 4,
      updatedBy: req.user?.email || req.user?.sub || 'Admin',
      updatedAt: now,
    }

    const updated = await StudentDataAccessPolicyModel.findOneAndUpdate(
      { schoolId },
      { $set: nextPatch },
      { new: true, upsert: true },
    ).lean()

    await invalidateStudentSecurityCaches(schoolId)
    await recordStudentAccessAudit(req, {
      tenantId,
      schoolId,
      module: 'student_data_access',
      profileSection: 'policy',
      action: 'manage_permissions',
      granted: true,
      reason: 'Updated school student data access policy',
    })

    return updated
  },

  async resetPolicy(req: AuthRequest) {
    const scope = resolveSchoolScope(req)
    const tenantId = String(scope.tenantId || req.user?.tenantId || '')
    const schoolId = String(scope.schoolId || req.user?.schoolId || '')
    if (!schoolId) throw new AppError(400, 'School scope required')
    await assertCanManageStudentPolicy(req, tenantId, schoolId)

    const dbRoles = await Role.find(tenantId ? { $or: [{ tenantId }, { isSystem: true }] } : {})
      .select('slug name')
      .lean()
    const fresh = buildDefaultStudentAccessPolicy(tenantId, schoolId, dbRoles)
    await StudentDataAccessPolicyModel.findOneAndUpdate(
      { schoolId },
      { $set: { ...fresh, updatedBy: req.user?.email || 'Admin' } },
      { upsert: true, new: true },
    )
    await invalidateStudentSecurityCaches(schoolId)
    await recordStudentAccessAudit(req, {
      tenantId,
      schoolId,
      module: 'student_data_access',
      profileSection: 'policy',
      action: 'manage_permissions',
      granted: true,
      reason: 'Reset school student data access policy to defaults',
    })
    return fresh
  },

  async previewEffectivePermissions(req: AuthRequest, body: Record<string, unknown>) {
    const scope = resolveSchoolScope(req)
    const tenantId = String(scope.tenantId || req.user?.tenantId || '')
    const schoolId = String(scope.schoolId || req.user?.schoolId || '')
    if (!schoolId) throw new AppError(400, 'School scope required')
    await assertCanManageStudentPolicy(req, tenantId, schoolId)

    const roleSlug = String(body.roleSlug || 'teacher').toLowerCase()
    const studentId = body.studentId ? String(body.studentId) : undefined
    const userId = body.userId ? String(body.userId) : undefined

    const student = studentId
      ? await StudentModel.findOne({ id: studentId, schoolId }).lean()
      : null

    let simulatedCtx: CallerSecurityContext = {
      userId: userId || 'preview-user',
      userName: 'Preview User',
      userRole: roleSlug,
      roleSlugs: [roleSlug],
      tenantId,
      schoolId,
      assignedClasses: student && roleSlug === 'class_teacher'
        ? [{ className: student.class, sectionName: student.section }]
        : [],
      assignedSubjects: student && roleSlug === 'subject_teacher'
        ? (student.subjects || ['Mathematics']).map((sub) => ({
            className: student.class,
            sectionName: student.section,
            subject: sub,
          }))
        : [],
      linkedChildIds: student && roleSlug === 'parent' ? [student.id] : [],
      ownStudentId: student && roleSlug === 'student' ? student.id : null,
    }

    if (userId) {
      const targetUser = await User.findOne({ id: userId }).lean()
      if (targetUser) {
        const fakeReq = { ...req, user: { ...req.user!, sub: targetUser.id, email: targetUser.email, role: targetUser.role, tenantId, schoolId } } as AuthRequest
        simulatedCtx = await resolveCallerContext(fakeReq, { tenantId, schoolId })
      }
    }

    return computeEffectiveStudentPermissions(req, student, simulatedCtx)
  },

  async getMyPermissions(req: AuthRequest, studentId?: string) {
    const scope = resolveSchoolScope(req)
    let student = null
    if (studentId) {
      student = await StudentModel.findOne({
        id: studentId,
        ...(scope.tenantId ? { tenantId: scope.tenantId } : {}),
        ...(scope.schoolId ? { schoolId: scope.schoolId } : {}),
      }).lean()
    }
    return computeEffectiveStudentPermissions(req, student)
  },

  async listAuditLogs(req: AuthRequest, query: Record<string, unknown> = {}) {
    const scope = resolveSchoolScope(req)
    const tenantId = String(scope.tenantId || req.user?.tenantId || '')
    const schoolId = String(scope.schoolId || req.user?.schoolId || '')
    if (!req.user || !['super_admin', 'admin', 'principal'].includes(req.user.role.toLowerCase())) {
      await assertCanManageStudentPolicy(req, tenantId, schoolId)
    }

    const page = Math.max(1, Number(query.page) || 1)
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25))
    const filter: Record<string, unknown> = {}
    if (tenantId) filter.tenantId = tenantId
    if (schoolId) filter.schoolId = schoolId
    if (query.studentId) filter.studentId = String(query.studentId)
    if (query.profileSection) filter.profileSection = String(query.profileSection)
    if (query.action) filter.action = String(query.action)
    if (query.granted === 'true') filter.granted = true
    if (query.granted === 'false') filter.granted = false

    const rows = await StudentAccessAuditLogModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(500)
      .lean()
    return paginate(rows, page, limit)
  },
}
