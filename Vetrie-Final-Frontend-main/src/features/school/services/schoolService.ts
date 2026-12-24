import type {
  Student,
  StudentParentInput,
  StudentRegistrationPayload,
} from '../types/student'
import type { StaffMember } from '../types/staff'
import type { Parent, ParentProfileResponse } from '../types/parent'
import type {
  Admission,
  EnquiryFormOptions,
  LocationOption,
  PreviousSchoolRecord,
} from '../types/admission'
import type { SchoolEntityStats } from '../types/admission'
import type { CampusTour, CampusTourInput } from '../types/campusTour'
import type { ListParams, PaginatedResult } from '../types'
import { api } from '@/services/api'
import { apiGet, apiGetPaginated, apiPost, apiPut, apiPatch, apiDelete } from '@/lib/http'

export interface StudentFilterParams extends ListParams {
  tenantId?: string
  schoolId?: string
  searchBy?: string
  class?: string
  section?: string
  gender?: string
  academicYear?: string
  enrollmentDate?: string
  export?: boolean
}

export interface StudentFilterOptions {
  classes: string[]
  sections: string[]
  classSections: Record<string, string[]>
  academicYears: string[]
  statuses: string[]
  genders: string[]
}

export interface StaffFilterParams extends ListParams {
  tenantId?: string
  schoolId?: string
  searchBy?: string
  department?: string
  designation?: string
  staffCategory?: string
  export?: boolean
}

export interface ParentFilterParams extends ListParams {
  tenantId?: string
  schoolId?: string
  searchBy?: string
}

export interface RegistrationSourceSearchParams {
  tenantId?: string
  schoolId?: string
  searchBy?: string
  search?: string
  page?: number
  limit?: number
}

export interface StudentMatchCheckPayload {
  tenantId?: string
  schoolId?: string
  firstName?: string
  lastName?: string
  dateOfBirth?: string
  admissionNumber?: string
  email?: string
  phone?: string
  parentPhone?: string
  parentEmail?: string
  parentName?: string
}

export interface StudentMatchCheckResult {
  studentMatches: Student[]
  enquiryMatches: Array<Admission & { matchStrength?: 'strong' | 'phone_only'; matchedReasons?: string[] }>
  parentMatches: Parent[]
}

export interface HrFilterOptions {
  departments: string[]
  designations: string[]
  employeeTypes: Array<{ value: string; label: string }>
  statuses: string[]
}

export interface AdmissionFilterParams extends ListParams {
  tenantId?: string
  schoolId?: string
  searchBy?: string
  applyingForClass?: string
  preferredAcademicYear?: string
  applicationDate?: string
  export?: boolean
}

export interface AdmissionFilterOptions {
  classes: string[]
  academicYears: string[]
  statuses: string[]
}

export const schoolService = {
  async getStats(tenantId?: string, schoolId?: string): Promise<SchoolEntityStats> {
    return apiGet<SchoolEntityStats>('/school/stats', { tenantId, schoolId })
  },

  async getStudents(params: StudentFilterParams = {}): Promise<PaginatedResult<Student>> {
    return apiGetPaginated<Student>('/school/students', params)
  },

  async getStudentFilterOptions(params: { tenantId?: string; schoolId?: string } = {}): Promise<StudentFilterOptions> {
    return apiGet<StudentFilterOptions>('/school/students/filter-options', params)
  },

  async getStudent(id: string): Promise<Student> {
    return apiGet<Student>(`/school/students/${id}`)
  },

  async getStudentProfile(id: string): Promise<import('../types/student').StudentProfile> {
    return apiGet(`/school/students/${id}/profile`)
  },

  async getMyStudentProfile(): Promise<import('../types/student').StudentProfile> {
    return apiGet('/school/students/me/profile')
  },

  async enrollStudentAcademics(
    id: string,
    data: {
      program?: string
      academicYear?: string
      semester?: string
      class: string
      section: string
      batch?: string
      coreSubjects?: string[]
      electiveSubjects?: string[]
      subjects?: string[]
      overrideCore?: boolean
      changeType?: 'initial' | 'update' | 'transfer' | 'promotion'
      reason?: string
    },
  ): Promise<import('../types/student').StudentProfile> {
    return apiPost(`/school/students/${id}/academic-enrollment`, data)
  },

  async getEnrollmentOptions(
    studentId: string,
    params: { academicYear?: string; program?: string; className?: string; sectionName?: string } = {},
  ): Promise<import('../types/student').EnrollmentConfiguration> {
    return apiGet(`/school/students/${studentId}/enrollment-options`, params)
  },

  async getStudentEnrollmentHistory(
    studentId: string,
  ): Promise<import('../types/student').StudentEnrollmentHistoryItem[]> {
    return apiGet(`/school/students/${studentId}/enrollments/history`)
  },

  async getStudentSubjectRoster(params: {
    academicYear?: string
    className?: string
    sectionName?: string
    subjectName?: string
    status?: string
  }): Promise<Array<Record<string, unknown>>> {
    return apiGet('/school/students/roster', params)
  },

  async reconcileStudentSynchronization(): Promise<Record<string, unknown>> {
    return apiPost('/school/students/sync/reconcile', {})
  },

  async downloadStudentDocumentBlob(studentId: string, docKey: string): Promise<Blob> {
    const res = await api.get(`/school/students/${studentId}/documents/${docKey}/download`, {
      responseType: 'blob',
    })
    return res.data as Blob
  },

  async addDisciplineIncident(
    studentId: string,
    data: {
      title: string
      description?: string
      severity: 'low' | 'medium' | 'high'
      category: string
      confidentiality?: 'standard' | 'restricted' | 'highly_confidential'
      publishedToParent?: boolean
      publishedToStudent?: boolean
      allowedRoleSlugs?: string[]
      allowedUserIds?: string[]
      actionTaken?: string
      followUpDate?: string
    },
  ): Promise<import('../types/student').StudentTimelineEvent> {
    return apiPost(`/school/students/${studentId}/discipline`, data)
  },

  async updateDisciplineIncident(
    studentId: string,
    eventId: string,
    data: Record<string, unknown>,
  ): Promise<import('../types/student').StudentTimelineEvent> {
    return apiPatch(`/school/students/${studentId}/discipline/${eventId}`, data)
  },

  async deleteDisciplineIncident(studentId: string, eventId: string): Promise<void> {
    await apiDelete(`/school/students/${studentId}/discipline/${eventId}`)
  },

  async getStudentAccessPolicy(schoolId?: string): Promise<import('../types/student').StudentDataAccessPolicy> {
    const res = await apiGet<
      | import('../types/student').StudentDataAccessPolicy
      | { policy: import('../types/student').StudentDataAccessPolicy }
    >('/school/student-access/policy', schoolId ? { schoolId } : undefined)
    return 'policy' in res ? res.policy : res
  },

  async updateStudentAccessPolicy(
    payload: Partial<import('../types/student').StudentDataAccessPolicy> & { schoolId?: string },
  ): Promise<import('../types/student').StudentDataAccessPolicy> {
    return apiPut('/school/student-access/policy', payload)
  },

  async resetStudentAccessPolicy(schoolId?: string): Promise<import('../types/student').StudentDataAccessPolicy> {
    return apiPost('/school/student-access/policy/reset', schoolId ? { schoolId } : {})
  },

  async previewStudentAccessPermissions(payload: {
    schoolId?: string
    roleSlug?: string
    userId?: string
    studentId?: string
  }): Promise<{
    roleSlugs: string[]
    sensitiveSections: Record<string, boolean>
    sections: import('../types/student').EffectiveStudentPermissionsMap
    healthFieldPermissions: import('../types/student').HealthFieldPermissionRule
    disciplineCategories: import('../types/student').DisciplineCategoryRule[]
  }> {
    return apiPost('/school/student-access/policy/preview', payload)
  },

  async getMyStudentAccessPermissions(studentId?: string): Promise<{
    roleSlugs: string[]
    sections: import('../types/student').EffectiveStudentPermissionsMap
    healthFieldPermissions: import('../types/student').HealthFieldPermissionRule
    disciplineCategories: import('../types/student').DisciplineCategoryRule[]
  }> {
    return apiGet('/school/student-access/my-permissions', studentId ? { studentId } : undefined)
  },

  async getStudentAccessAuditLogs(params: {
    schoolId?: string
    studentId?: string
    userId?: string
    action?: string
    granted?: string
    page?: number
    limit?: number
  } = {}): Promise<{ data: import('../types/student').StudentAccessAuditLogItem[]; total: number }> {
    return apiGet('/school/student-access/audit-logs', params)
  },

  async addStudentTimelineEvent(
    id: string,
    data: {
      type: string
      title: string
      description?: string
      occurredAt?: string
      metadata?: Record<string, unknown>
    },
  ): Promise<import('../types/student').StudentTimelineEvent> {
    return apiPost(`/school/students/${id}/timeline`, data)
  },

  async updateStudentDocuments(
    id: string,
    documents: Partial<import('../types/student').StudentDocuments>,
  ): Promise<import('../types/student').StudentProfile> {
    return apiPatch(`/school/students/${id}/documents`, documents)
  },

  async uploadStudentDocument(
    studentId: string,
    data: { documentType: string; imageBase64: string; mimeType?: string },
    onUploadProgress?: (percent: number) => void,
  ): Promise<{ url: string; documentType: string }> {
    return apiPost('/school/uploads/student-document', { studentId, ...data }, { onUploadProgress, timeoutMs: 120_000 })
  },

  async getStudentHealth(id: string): Promise<import('../types/student').StudentHealthProfile> {
    return apiGet(`/school/students/${id}/health`)
  },

  async updateStudentHealthSummary(
    id: string,
    data: Partial<import('../types/student').StudentHealthSummary>,
  ): Promise<import('../types/student').StudentHealthProfile> {
    return apiPatch(`/school/students/${id}/health/summary`, data)
  },

  async addStudentVaccination(
    id: string,
    data: Omit<import('../types/student').StudentVaccination, 'id'>,
  ): Promise<import('../types/student').StudentHealthProfile> {
    return apiPost(`/school/students/${id}/health/vaccinations`, data)
  },

  async updateStudentVaccination(
    id: string,
    vaccId: string,
    data: Partial<import('../types/student').StudentVaccination>,
  ): Promise<import('../types/student').StudentHealthProfile> {
    return apiPut(`/school/students/${id}/health/vaccinations/${vaccId}`, data)
  },

  async deleteStudentVaccination(
    id: string,
    vaccId: string,
  ): Promise<import('../types/student').StudentHealthProfile> {
    return apiDelete(`/school/students/${id}/health/vaccinations/${vaccId}`)
  },

  async addStudentCheckup(
    id: string,
    data: Omit<import('../types/student').StudentHealthCheckup, 'id'>,
  ): Promise<import('../types/student').StudentHealthProfile> {
    return apiPost(`/school/students/${id}/health/checkups`, data)
  },

  async updateStudentCheckup(
    id: string,
    checkupId: string,
    data: Partial<import('../types/student').StudentHealthCheckup>,
  ): Promise<import('../types/student').StudentHealthProfile> {
    return apiPut(`/school/students/${id}/health/checkups/${checkupId}`, data)
  },

  async deleteStudentCheckup(
    id: string,
    checkupId: string,
  ): Promise<import('../types/student').StudentHealthProfile> {
    return apiDelete(`/school/students/${id}/health/checkups/${checkupId}`)
  },

  async addStudentMedicalRecord(
    id: string,
    data: Omit<import('../types/student').StudentMedicalRecord, 'id' | 'recordedBy'>,
  ): Promise<import('../types/student').StudentHealthProfile> {
    return apiPost(`/school/students/${id}/health/medical-records`, data)
  },

  async updateStudentMedicalRecord(
    id: string,
    recordId: string,
    data: Partial<import('../types/student').StudentMedicalRecord>,
  ): Promise<import('../types/student').StudentHealthProfile> {
    return apiPut(`/school/students/${id}/health/medical-records/${recordId}`, data)
  },

  async deleteStudentMedicalRecord(
    id: string,
    recordId: string,
  ): Promise<import('../types/student').StudentHealthProfile> {
    return apiDelete(`/school/students/${id}/health/medical-records/${recordId}`)
  },

  async uploadHealthAttachment(
    data: {
      imageBase64: string
      mimeType?: string
      studentId?: string
    },
    onUploadProgress?: (percent: number) => void,
  ): Promise<{ url: string }> {
    return apiPost('/school/uploads/health-attachment', data, { onUploadProgress, timeoutMs: 120_000 })
  },

  async fetchHealthAttachmentBlob(studentId: string, url: string): Promise<Blob> {
    const res = await api.get<Blob>(`/school/students/${encodeURIComponent(studentId)}/health/attachments/download`, {
      params: { url },
      responseType: 'blob',
    })
    return res.data
  },

  async getStudentStatus(id: string): Promise<import('../types/student').StudentStatusProfile> {
    return apiGet(`/school/students/${id}/status`)
  },

  async applyStudentStatusAction(
    id: string,
    data: {
      action: import('../types/student').StudentStatusAction
      effectiveDate?: string
      reason?: string
      notes?: string
      destinationSchool?: string
      destinationClass?: string
      toCampus?: string
      toClass?: string
      toSection?: string
      toBatch?: string
    },
  ): Promise<import('../types/student').StudentStatusProfile> {
    return apiPost(`/school/students/${id}/status/actions`, data)
  },

  async getStudentFinance(id: string): Promise<import('../types/student').StudentFinanceProfile> {
    return apiGet(`/school/students/${id}/finance`)
  },

  async linkStudentFeePlan(
    id: string,
    feePlanId: string | null,
  ): Promise<import('../types/student').StudentFinanceProfile> {
    return apiPatch(`/school/students/${id}/finance/fee-plan`, { feePlanId })
  },

  async saveStudentScholarship(
    id: string,
    data: Omit<import('../types/student').StudentScholarship, 'id' | 'recordedBy'> & { id?: string },
    scholarshipId?: string,
  ): Promise<import('../types/student').StudentFinanceProfile> {
    if (scholarshipId) {
      return apiPut(`/school/students/${id}/finance/scholarships/${scholarshipId}`, data)
    }
    return apiPost(`/school/students/${id}/finance/scholarships`, data)
  },

  async deleteStudentScholarship(
    id: string,
    scholarshipId: string,
  ): Promise<import('../types/student').StudentFinanceProfile> {
    return apiDelete(`/school/students/${id}/finance/scholarships/${scholarshipId}`)
  },

  async addStudentRefund(
    id: string,
    data: {
      amount: number
      reason: string
      feePaymentId?: string
      reference?: string
      notes?: string
    },
  ): Promise<import('../types/student').StudentFinanceProfile> {
    return apiPost(`/school/students/${id}/finance/refunds`, data)
  },

  async updateStudentRefund(
    id: string,
    refundId: string,
    data: {
      status?: import('../types/student').StudentRefundStatus
      reference?: string
      notes?: string
      processedAt?: string
    },
  ): Promise<import('../types/student').StudentFinanceProfile> {
    return apiPatch(`/school/students/${id}/finance/refunds/${refundId}`, data)
  },

  async recordStudentCommunication(
    id: string,
    data: { channel?: string; summary: string; date?: string },
  ): Promise<Student> {
    return apiPost(`/school/students/${id}/communication`, data)
  },

  async uploadStudentPhoto(
    data: { imageBase64: string; mimeType?: string },
    onUploadProgress?: (percent: number) => void,
  ): Promise<{ url: string }> {
    return apiPost<{ url: string }>('/school/uploads/student-photo', data, { onUploadProgress, timeoutMs: 120_000 })
  },

  async createStudent(data: StudentRegistrationPayload): Promise<Student> {
    return apiPost<Student>('/school/students', data)
  },

  async updateStudent(
    id: string,
    data: Partial<Student> & { parents?: StudentParentInput[] },
  ): Promise<Student> {
    return apiPut<Student>(`/school/students/${id}`, data)
  },

  async deleteStudent(id: string, force = false): Promise<void> {
    await apiDelete(`/school/students/${id}${force ? '?force=true' : ''}`)
  },

  async getRegistrationEnquiries(params: RegistrationSourceSearchParams = {}): Promise<PaginatedResult<Admission>> {
    return apiGetPaginated<Admission>('/school/students/registration-sources/enquiries', params)
  },

  async getRegistrationAdmissions(params: RegistrationSourceSearchParams = {}): Promise<PaginatedResult<Admission>> {
    return apiGetPaginated<Admission>('/school/students/registration-sources/admissions', params)
  },

  async checkStudentRegistrationMatches(
    payload: StudentMatchCheckPayload,
  ): Promise<StudentMatchCheckResult> {
    return apiPost<StudentMatchCheckResult>('/school/students/check-matches', payload)
  },

  async linkStudentParent(
    studentId: string,
    payload: StudentParentInput,
  ): Promise<import('../types/student').StudentProfile> {
    return apiPost<import('../types/student').StudentProfile>(`/school/students/${studentId}/parents`, payload)
  },

  async updateStudentParentLink(
    studentId: string,
    linkId: string,
    payload: { relationship?: string; isPrimary?: boolean; notes?: string },
  ): Promise<import('../types/student').StudentProfile> {
    return apiPatch<import('../types/student').StudentProfile>(
      `/school/students/${studentId}/parents/${linkId}`,
      payload,
    )
  },

  async unlinkStudentParent(
    studentId: string,
    linkId: string,
  ): Promise<import('../types/student').StudentProfile> {
    return apiDelete<import('../types/student').StudentProfile>(
      `/school/students/${studentId}/parents/${linkId}`,
    )
  },

  async linkStudentEnquiry(
    studentId: string,
    payload: { admissionId?: string; enquiryId?: string },
  ): Promise<import('../types/student').StudentProfile> {
    return apiPost<import('../types/student').StudentProfile>(
      `/school/students/${studentId}/link-enquiry`,
      payload,
    )
  },

  async getStaff(params: StaffFilterParams = {}): Promise<PaginatedResult<StaffMember>> {
    return apiGetPaginated<StaffMember>('/school/staff', params)
  },

  async getStaffFilterOptions(params: { tenantId?: string; schoolId?: string } = {}): Promise<HrFilterOptions> {
    return apiGet<HrFilterOptions>('/school/staff/filter-options', params)
  },

  async createStaff(data: Omit<StaffMember, 'id' | 'createdAt' | 'updatedAt'>): Promise<StaffMember> {
    return apiPost<StaffMember>('/school/staff', data)
  },

  async updateStaff(id: string, data: Partial<StaffMember>): Promise<StaffMember> {
    return apiPut<StaffMember>(`/school/staff/${id}`, data)
  },

  async deleteStaff(id: string): Promise<void> {
    await apiDelete(`/school/staff/${id}`)
  },

  async applyStaffLifecycleAction(
    id: string,
    action: string,
    data: Record<string, unknown> = {},
  ): Promise<StaffMember> {
    return apiPost<StaffMember>(`/school/staff/${id}/lifecycle-action`, { action, ...data })
  },

  async getStaffAppraisal(id: string, cycle?: string): Promise<StaffAppraisalLookup> {
    return apiGet<StaffAppraisalLookup>(`/school/staff/${id}/appraisal`, cycle ? { cycle } : undefined)
  },

  async updateStaffDocuments(
    id: string,
    data: {
      documents?: import('../types/staff').StaffDocuments
      inductionChecklist?: import('../types/staff').StaffInductionTask[]
      reportingManagerId?: string
      reportingManagerName?: string
    },
  ): Promise<StaffMember> {
    return apiPatch<StaffMember>(`/school/staff/${id}/documents`, data)
  },

  async getSchoolClasses(params: ListParams & { tenantId?: string; schoolId?: string; status?: string } = {}) {
    return apiGetPaginated<import('../types/schoolClass').SchoolClass>('/school/classes', params)
  },

  async getClassCatalog(tenantId?: string, schoolId?: string) {
    return apiGet<import('../types/schoolClass').ClassCatalogEntry[]>('/school/classes/catalog', {
      tenantId,
      schoolId,
    })
  },

  async createSchoolClass(data: import('../types/schoolClass').CreateSchoolClassInput) {
    return apiPost<import('../types/schoolClass').SchoolClass>('/school/classes', data)
  },

  async updateSchoolClass(id: string, data: Partial<import('../types/schoolClass').SchoolClass>) {
    return apiPut<import('../types/schoolClass').SchoolClass>(`/school/classes/${id}`, data)
  },

  async deleteSchoolClass(id: string) {
    await apiDelete(`/school/classes/${id}`)
  },

  async addClassSection(classId: string, data: Partial<import('../types/schoolClass').ClassSection>) {
    return apiPost<import('../types/schoolClass').SchoolClass>(`/school/classes/${classId}/sections`, data)
  },

  async updateSectionStaff(
    classId: string,
    sectionId: string,
    data: Partial<import('../types/schoolClass').ClassSection>,
  ) {
    return apiPatch<import('../types/schoolClass').SchoolClass>(
      `/school/classes/${classId}/sections/${sectionId}/staff`,
      data,
    )
  },

  async bulkPromoteStudents(data: {
    sourceClass: string
    sourceSection?: string
    sourceAcademicYear?: string
    targetClass: string
    targetSection: string
    targetAcademicYear: string
    reason?: string
    studentIds?: string[]
  }) {
    return apiPost<{
      totalMatched: number
      promotedCount: number
      failedCount: number
      errors: Array<{ studentId: string; name: string; error: string }>
    }>('/school/classes/promote', data)
  },

  async getClassSubjects(params: {
    tenantId?: string
    schoolId?: string
    classId?: string
    sectionId?: string
    class?: string
    section?: string
  } = {}) {
    return apiGet<import('../types/schoolClass').ClassSubjectAssignment[]>('/school/class-subjects', params)
  },

  async getAcademicMappingSubjects(params: {
    academicYear?: string
    classId?: string
    className?: string
    sectionId?: string
    sectionName?: string
  } = {}): Promise<import('../types/schoolClass').AcademicMappingSubjectsResponse> {
    return apiGet('/school/academic-mapping/subjects', params)
  },

  async getAcademicMappingTeachers(params: {
    subject?: string
    subjectId?: string
    classId?: string
    className?: string
    sectionId?: string
    sectionName?: string
    academicYear?: string
    campus?: string
    roleFilter?: string
  } = {}): Promise<import('../types/schoolClass').AcademicMappingTeachersResponse> {
    return apiGet('/school/academic-mapping/teachers', params)
  },

  async getAcademicMappingStudents(params: {
    academicYear?: string
    classId?: string
    className?: string
    sectionId?: string
    sectionName?: string
    subject?: string
  } = {}): Promise<Array<{ id: string; name: string; studentCode: string; admissionNumber: string; rollNumber?: string; class: string; section: string; academicYear?: string }>> {
    return apiGet('/school/academic-mapping/students', params)
  },

  async updateStaffAcademicAssignments(
    id: string,
    data: {
      teachingSubjects?: string[]
      eligibleGrades?: string[]
      eligibleSections?: string[]
      academicYears?: string[]
      academicRoles?: string[]
      department?: string
      campus?: string
      classTeacherEligible?: boolean
      coordinatorEligible?: boolean
      lmsInstructorEligible?: boolean
      substituteEligible?: boolean
      status?: string
    },
  ): Promise<StaffMember> {
    return apiPatch<StaffMember>(`/school/staff/${id}/academic-assignments`, data)
  },

  async upsertClassSubject(data: {
    classId: string
    sectionId: string
    subject: string
    teacherId: string
    teacherName: string
    coTeacherIds?: string[]
  }) {
    return apiPost<import('../types/schoolClass').ClassSubjectAssignment>('/school/class-subjects', data)
  },

  async deleteClassSubject(id: string) {
    await apiDelete(`/school/class-subjects/${id}`)
  },

  async getParents(params: ParentFilterParams = {}): Promise<PaginatedResult<Parent>> {
    return apiGetPaginated<Parent>('/school/parents', params)
  },

  async getAllParents(tenantId?: string, schoolId?: string): Promise<Parent[]> {
    const res = await apiGetPaginated<Parent>('/school/parents', { tenantId, schoolId, limit: 100 })
    return res.data
  },

  async checkParentDuplicates(params: {
    tenantId?: string
    schoolId?: string
    phone?: string
    alternatePhone?: string
    email?: string
    excludeId?: string
  }): Promise<{ matches: Parent[] }> {
    return apiGet<{ matches: Parent[] }>('/school/parents/check-duplicate', params)
  },

  async getParentProfile(id: string): Promise<ParentProfileResponse> {
    return apiGet<ParentProfileResponse>(`/school/parents/${id}/profile`)
  },

  async linkParentStudent(
    parentId: string,
    payload: { studentId: string; relationship?: string; isPrimary?: boolean; notes?: string },
  ): Promise<ParentProfileResponse> {
    return apiPost<ParentProfileResponse>(`/school/parents/${parentId}/students`, payload)
  },

  async updateParentChildRelationship(
    parentId: string,
    linkId: string,
    payload: { relationship?: string; isPrimary?: boolean },
  ): Promise<ParentProfileResponse> {
    return apiPatch<ParentProfileResponse>(`/school/parents/${parentId}/students/${linkId}`, payload)
  },

  async unlinkParentStudent(parentId: string, linkId: string): Promise<ParentProfileResponse> {
    return apiDelete<ParentProfileResponse>(`/school/parents/${parentId}/students/${linkId}`)
  },

  async detectFamilyMatches(payload: {
    parentId?: string
    parentFirstName?: string
    parentLastName?: string
    parentFullName?: string
    phone?: string
    alternatePhone?: string
    email?: string
    excludeParentId?: string
  }): Promise<import('../types/parent').DetectFamilyMatchesResponse> {
    return apiPost('/school/families/detect-matches', payload)
  },

  async getFamilyDashboard(params: {
    page?: number
    limit?: number
    search?: string
    status?: string
    academicYear?: string
    campus?: string
    class?: string
    section?: string
    childrenCount?: string
  } = {}): Promise<import('../types/parent').FamilyDashboardResponse> {
    return apiGet('/school/families/dashboard', params)
  },

  async getFamilyDetail(id: string): Promise<import('../types/parent').FamilyDetailResponse> {
    return apiGet(`/school/families/${id}`)
  },

  async linkFamilyMember(
    familyId: string,
    payload: { parentId?: string; studentId?: string; admissionId?: string; relationship?: string; isPrimary?: boolean },
  ): Promise<import('../types/parent').FamilyDetailResponse> {
    return apiPost(`/school/families/${familyId}/link-member`, payload)
  },

  async mergeFamilies(targetFamilyId: string, sourceFamilyId: string): Promise<import('../types/parent').FamilyDetailResponse> {
    return apiPost(`/school/families/${targetFamilyId}/merge`, { sourceFamilyId })
  },

  async separateFamilyMember(
    familyId: string,
    payload: { parentId?: string; studentId?: string; admissionId?: string; familyName?: string },
  ) {
    return apiPost(`/school/families/${familyId}/separate`, payload)
  },

  async createParent(data: Omit<Parent, 'id' | 'createdAt' | 'updatedAt' | 'childrenNames'>): Promise<Parent> {
    return apiPost<Parent>('/school/parents', data)
  },

  async updateParent(id: string, data: Partial<Parent>): Promise<Parent> {
    return apiPut<Parent>(`/school/parents/${id}`, data)
  },

  async deleteParent(id: string, force = false): Promise<void> {
    await apiDelete(`/school/parents/${id}${force ? '?force=true' : ''}`)
  },

  async getAdmissions(params: AdmissionFilterParams = {}): Promise<PaginatedResult<Admission>> {
    return apiGetPaginated<Admission>('/school/admissions', params)
  },

  async getAdmission(id: string): Promise<Admission> {
    return apiGet<Admission>(`/school/admissions/${id}`)
  },

  async getEnquiryOptions(params: {
    tenantId?: string
    schoolId?: string
    academicYear?: string
    includeHistoricalYear?: string
    includeHistoricalClass?: string
  } = {}): Promise<EnquiryFormOptions> {
    return apiGet<EnquiryFormOptions>('/school/admissions/enquiry-options', params)
  },

  async getLocationCountries(params: {
    tenantId?: string
    schoolId?: string
    search?: string
    page?: number
    limit?: number
  } = {}): Promise<PaginatedResult<LocationOption>> {
    return apiGetPaginated<LocationOption>('/school/locations/countries', params)
  },

  async getLocationStates(params: {
    tenantId?: string
    schoolId?: string
    countryCode?: string
    country?: string
    search?: string
    page?: number
    limit?: number
  } = {}): Promise<PaginatedResult<LocationOption> & { hasStates: boolean; countryCode: string }> {
    return apiGet<PaginatedResult<LocationOption> & { hasStates: boolean; countryCode: string }>(
      '/school/locations/states',
      params,
    )
  },

  async getLocationCities(params: {
    tenantId?: string
    schoolId?: string
    countryCode?: string
    country?: string
    stateCode?: string
    state?: string
    search?: string
    page?: number
    limit?: number
  } = {}): Promise<PaginatedResult<LocationOption>> {
    return apiGetPaginated<LocationOption>('/school/locations/cities', params)
  },

  async createCustomLocation(data: {
    tenantId?: string
    schoolId?: string
    type: 'country' | 'state' | 'city'
    name: string
    code?: string
    countryCode?: string
    countryName?: string
    stateCode?: string
    stateName?: string
    requestGlobalApproval?: boolean
  }): Promise<LocationOption> {
    return apiPost<LocationOption>('/school/locations/custom', data)
  },

  async approveCustomLocation(id: string, approve = true): Promise<unknown> {
    return apiPost(`/school/locations/custom/${id}/approve`, { approve })
  },

  async getPreviousSchools(params: {
    tenantId?: string
    schoolId?: string
    search?: string
    country?: string
    countryCode?: string
    state?: string
    stateCode?: string
    city?: string
    scopeAllLocations?: boolean
    page?: number
    limit?: number
  } = {}): Promise<PaginatedResult<PreviousSchoolRecord>> {
    return apiGetPaginated<PreviousSchoolRecord>('/school/previous-schools', params)
  },

  async createPreviousSchool(data: {
    tenantId?: string
    schoolId?: string
    name: string
    country: string
    countryCode?: string
    state?: string
    stateCode?: string
    city: string
    cityId?: string
    locality?: string
    board?: string
    boards?: string[]
  }): Promise<PreviousSchoolRecord> {
    return apiPost<PreviousSchoolRecord>('/school/previous-schools', data)
  },

  async verifyPreviousSchool(
    id: string,
    status: 'verified' | 'rejected' = 'verified',
    promoteGlobal = false,
  ): Promise<PreviousSchoolRecord> {
    return apiPatch<PreviousSchoolRecord>(`/school/previous-schools/${id}/verify`, {
      status,
      promoteGlobal,
    })
  },

  async getAdmissionFilterOptions(params: { tenantId?: string; schoolId?: string } = {}): Promise<AdmissionFilterOptions> {
    return apiGet<AdmissionFilterOptions>('/school/admissions/filter-options', params)
  },

  async createAdmission(data: Omit<Admission, 'id' | 'createdAt' | 'updatedAt'>): Promise<Admission> {
    return apiPost<Admission>('/school/admissions', data)
  },

  async updateAdmission(id: string, data: Partial<Admission>): Promise<Admission> {
    return apiPut<Admission>(`/school/admissions/${id}`, data)
  },

  async deleteAdmission(id: string): Promise<void> {
    await apiDelete(`/school/admissions/${id}`)
  },

  async enrollAdmission(
    id: string,
    _tenantId: string,
    _schoolId: string,
    options?: { allocatedClass?: string; allocatedSection?: string; enrollmentDate?: string },
  ): Promise<{ student: Student; admission: Admission }> {
    const student = await apiPost<Student>(`/admissions/${id}/enroll`, options ?? {})
    const admission = await apiGet<Admission>(`/school/admissions/${id}`)
    return { student, admission }
  },

  async getEmbedSettings(tenantId?: string, schoolId?: string): Promise<EmbedSettings> {
    return apiGet<EmbedSettings>('/school/embed-settings', { tenantId, schoolId })
  },

  async updateEmbedSettings(
    data: {
      embedEnabled?: boolean
      embedAllowedOrigins?: string[]
      embedTheme?: { primaryColor?: string; logoUrl?: string; welcomeText?: string }
    },
    tenantId?: string,
    schoolId?: string,
  ): Promise<EmbedSettings> {
    return apiPut<EmbedSettings>(`/school/embed-settings?tenantId=${tenantId ?? ''}&schoolId=${schoolId ?? ''}`, data)
  },

  async regenerateEmbedKey(tenantId?: string, schoolId?: string): Promise<EmbedSettings> {
    return apiPost<EmbedSettings>(`/school/embed-settings/regenerate-key?tenantId=${tenantId ?? ''}&schoolId=${schoolId ?? ''}`)
  },

  async getCampusTours(params: ListParams & {
    tenantId?: string
    schoolId?: string
    type?: string
    status?: string
    dateFrom?: string
    dateTo?: string
    campus?: string
    assignedCreId?: string
    guideId?: string
    interestedGrade?: string
    admissionStage?: string
  } = {}): Promise<PaginatedResult<CampusTour>> {
    return apiGetPaginated<CampusTour>('/school/campus-tours', params)
  },

  async getCampusTourById(id: string): Promise<CampusTour> {
    return apiGet<CampusTour>(`/school/campus-tours/${id}`)
  },

  async getCampusTourDashboard(params: {
    dateFrom?: string
    dateTo?: string
    campus?: string
    assignedCre?: string
  } = {}): Promise<import('../types/campusTour').CampusTourDashboardResponse> {
    return apiGet('/school/campus-tours/dashboard', params)
  },

  async getEligibleTourParticipants(params: {
    search?: string
    interestedGrade?: string
    admissionStage?: string
    assignedCre?: string
  } = {}): Promise<import('../types/campusTour').EligibleTourParticipant[]> {
    return apiGet('/school/campus-tours/eligible-participants', params)
  },

  async createCampusTour(data: CampusTourInput): Promise<CampusTour> {
    return apiPost<CampusTour>('/school/campus-tours', data)
  },

  async updateCampusTour(id: string, data: Partial<CampusTourInput> & { status?: CampusTour['status'] }): Promise<CampusTour> {
    return apiPut<CampusTour>(`/school/campus-tours/${id}`, data)
  },

  async deleteCampusTour(id: string): Promise<void> {
    await apiDelete(`/school/campus-tours/${id}`)
  },

  async addCampusTourApplicant(tourId: string, admissionId: string): Promise<{ tour: CampusTour; admission: Admission }> {
    return apiPost<{ tour: CampusTour; admission: Admission }>(`/school/campus-tours/${tourId}/applicants`, { admissionId })
  },

  async addCampusTourParticipants(
    tourId: string,
    participants: Array<{ participantId: string; admissionId?: string; parentId?: string; visitorCount?: number }>,
    allowWaitlist = false,
  ): Promise<{ tour: CampusTour; added: number }> {
    return apiPost(`/school/campus-tours/${tourId}/applicants`, { participants, allowWaitlist })
  },

  async addCampusTourApplicants(
    tourId: string,
    admissionIds: string[],
  ): Promise<{ tour: CampusTour; added: number; admissions: Admission[] }> {
    return apiPost<{ tour: CampusTour; added: number; admissions: Admission[] }>(
      `/school/campus-tours/${tourId}/applicants`,
      { admissionIds },
    )
  },

  async updateCampusTourParticipantStatus(
    tourId: string,
    participantId: string,
    data: {
      status?: import('../types/campusTour').TourParticipantStatus
      visitorCount?: number
      actualVisitDate?: string
      checkInTime?: string
      checkOutTime?: string
      creName?: string
      parentFeedback?: string
      interestLevel?: 'high' | 'medium' | 'low'
      questionsConcerns?: string
      visitNotes?: string
      privateNotes?: string
      nextFollowUpDate?: string
      followUpRemarks?: string
      followUpExecutiveId?: string
      followUpExecutiveName?: string
    },
  ): Promise<{ tour: CampusTour; participant: import('../types/campusTour').CampusTourParticipant }> {
    return apiPatch(`/school/campus-tours/${tourId}/participants/${participantId}`, data)
  },

  async removeCampusTourApplicant(tourId: string, participantId: string): Promise<void> {
    await apiDelete(`/school/campus-tours/${tourId}/applicants/${participantId}`)
  },

  async getParentVisits(params: {
    page?: number
    limit?: number
    search?: string
    status?: string
    purpose?: string
    parentId?: string
    familyId?: string
    admissionId?: string
    dateFrom?: string
    dateTo?: string
  } = {}): Promise<PaginatedResult<import('../types/parent').ParentVisitRecord>> {
    return apiGetPaginated('/school/parent-visits', params)
  },

  async createParentVisit(data: {
    parentId?: string
    familyId?: string
    admissionId?: string
    enquiryId?: string
    applicationNumber?: string
    parentName?: string
    studentName?: string
    mobile?: string
    email?: string
    interestedClass?: string
    visitDate: string
    visitTime: string
    endTime?: string
    purpose: import('../types/parent').VisitPurpose
    isWalkIn?: boolean
    recordCompleted?: boolean
    assignedCreId?: string
    assignedCreName?: string
    assignedStaffId?: string
    assignedStaffName?: string
    meetingLocation?: string
    campus?: string
    visitorCount?: number
    additionalNotes?: string
    feedback?: string
    interestLevel?: 'high' | 'medium' | 'low'
    nextFollowUpDate?: string
  }): Promise<import('../types/parent').ParentVisitRecord> {
    return apiPost('/school/parent-visits', data)
  },

  async updateParentVisit(
    id: string,
    data: Partial<import('../types/parent').ParentVisitRecord>,
  ): Promise<import('../types/parent').ParentVisitRecord> {
    return apiPatch(`/school/parent-visits/${id}`, data)
  },

  async deleteParentVisit(id: string): Promise<void> {
    await apiDelete(`/school/parent-visits/${id}`)
  },

  async getSmtpSettings(tenantId?: string): Promise<SmtpSettings> {
    return apiGet<SmtpSettings>('/school/smtp-settings', { tenantId })
  },

  async updateSmtpSettings(data: Partial<SmtpSettings> & { password?: string }, tenantId?: string): Promise<SmtpSettings> {
    return apiPut<SmtpSettings>(`/school/smtp-settings?tenantId=${tenantId ?? ''}`, data)
  },

  async sendSmtpTest(to: string, tenantId?: string): Promise<{ sent: boolean }> {
    return apiPost<{ sent: boolean }>(`/school/smtp-settings/test?tenantId=${tenantId ?? ''}`, { to })
  },

  async getApplicationFormConfig(tenantId?: string, schoolId?: string): Promise<ApplicationFormConfig> {
    return apiGet<ApplicationFormConfig>('/school/applications/form-config', { tenantId, schoolId })
  },

  async updateApplicationFormConfig(
    fields: ApplicationFormField[],
    tenantId?: string,
    schoolId?: string,
  ): Promise<ApplicationFormConfig> {
    return apiPut<ApplicationFormConfig>(
      `/school/applications/form-config?tenantId=${tenantId ?? ''}&schoolId=${schoolId ?? ''}`,
      { fields },
    )
  },

  async getApplications(params: AdmissionFilterParams = {}): Promise<PaginatedResult<Admission>> {
    return apiGetPaginated<Admission>('/school/applications', params)
  },

  async getMeritConfig(tenantId?: string, schoolId?: string): Promise<MeritCriteria> {
    return apiGet<MeritCriteria>('/school/applications/merit-config', { tenantId, schoolId })
  },

  async updateMeritConfig(
    data: MeritCriteria,
    tenantId?: string,
    schoolId?: string,
  ): Promise<MeritCriteria> {
    return apiPut<MeritCriteria>(
      `/school/applications/merit-config?tenantId=${tenantId ?? ''}&schoolId=${schoolId ?? ''}`,
      data,
    )
  },

  async applyApplicationStageAction(
    id: string,
    action: string,
    patch: Partial<Admission>,
  ): Promise<StageActionResult> {
    return apiPost<StageActionResult>(`/school/applications/${id}/stage-action`, { action, patch })
  },

  async recordRegistrationFee(
    id: string,
    data: {
      amount: number
      paymentDate?: string
      paymentType?: string
      paymentMode?: string
      reference?: string
      remarks?: string
      paymentStatus?: 'pending' | 'paid'
    },
  ): Promise<Admission> {
    return apiPost<Admission>(`/school/applications/${id}/record-registration-fee`, data)
  },

  async confirmRegistrationFee(
    id: string,
    data: {
      amount: number
      paymentDate?: string
      paymentType?: string
      paymentMode?: string
      reference?: string
      remarks?: string
      issueVia?: string
      sendEmail?: boolean
    },
  ): Promise<ConfirmRegistrationFeeResult> {
    return apiPost<ConfirmRegistrationFeeResult>(`/school/applications/${id}/confirm-registration-fee`, data)
  },

  async getApplicationPreview(id: string): Promise<ApplicationPreviewData> {
    return apiGet<ApplicationPreviewData>(`/school/applications/${id}/preview`)
  },

  async saveApplicationPreview(
    id: string,
    data: Record<string, unknown>,
    reconfirm = false,
  ): Promise<ApplicationPreviewData> {
    return apiPost<ApplicationPreviewData>(`/school/applications/${id}/preview-save`, {
      data,
      reconfirm,
    })
  },

  async sendApplicationLink(
    id: string,
    options?: { reconfirmed?: boolean; snapshotHash?: string },
  ): Promise<ConfirmRegistrationFeeResult> {
    return apiPost<ConfirmRegistrationFeeResult>(
      `/school/applications/${id}/send-application-link`,
      options ?? {},
    )
  },

  async getApplicationDocuments(id: string): Promise<ApplicationDocumentsResponse> {
    return apiGet<ApplicationDocumentsResponse>(`/school/applications/${id}/documents`)
  },

  async reviewApplicationDocument(
    id: string,
    docKey: string,
    data: {
      decision: 'verify' | 'reject' | 'request_reupload'
      reason?: string
      correctionInstructions?: string
      remarks?: string
    },
  ): Promise<ReviewDocumentResult> {
    return apiPatch<ReviewDocumentResult>(`/school/applications/${id}/documents/${docKey}/verify`, data)
  },

  async confirmDocumentVerification(
    id: string,
    data: { manualReviewConfirmed: boolean; remarks?: string },
  ): Promise<ConfirmDocumentVerificationResult> {
    return apiPost<ConfirmDocumentVerificationResult>(
      `/school/applications/${id}/documents/confirm-verification`,
      data,
    )
  },

  async getTestPrerequisites(id: string): Promise<TestPrerequisitesResult> {
    return apiGet<TestPrerequisitesResult>(`/school/applications/${id}/test-prerequisites`)
  },

  async scheduleAdmissionTest(
    id: string,
    data: ScheduleAdmissionTestPayload,
  ): Promise<{ admission: Admission; emailSent?: boolean; emailError?: string; isDraft?: boolean }> {
    return apiPost(`/school/applications/${id}/tests/schedule`, data)
  },

  async rescheduleAdmissionTest(
    id: string,
    data: ScheduleAdmissionTestPayload,
  ): Promise<{ admission: Admission; emailSent?: boolean; emailError?: string }> {
    return apiPatch(`/school/applications/${id}/tests/reschedule`, data)
  },

  async cancelAdmissionTest(
    id: string,
    data: { reason: string },
  ): Promise<{ admission: Admission }> {
    return apiPost(`/school/applications/${id}/tests/cancel`, data)
  },

  async publishTestResults(
    id: string,
    data: {
      attendanceStatus?: 'present' | 'absent'
      totalScore?: number
      percentage?: number
      resultStatus?: 'pass' | 'fail' | 'absent' | 'passed' | 'failed'
      test?: Partial<Admission['test']>
    },
  ): Promise<{ admission: Admission }> {
    return apiPost(`/school/applications/${id}/tests/publish-results`, data)
  },
}

export interface StaffAppraisalLookup {
  staffId: string
  cycle: string
  staffCategory: 'academic' | 'non_academic'
  appraisal: {
    id: string
    cycle: string
    staffCategory?: 'academic' | 'non_academic'
    rating: number
    kraScore?: number
    feedbackScore?: number
    compositeScore?: number
    band: string
    incrementPercent: number
    hrAction: string
    kras?: Array<{
      key: string
      label: string
      weight: number
      rating: number
      score: number
      kpis: Array<{ key: string; label: string; rating: number }>
    }>
    feedback?: Array<{ source: string; label: string; weight: number; score: number }>
    remarks?: string
  } | null
}

export interface MeritCriteria {
  academicWeight: number
  testWeight: number
  interviewWeight: number
  extracurricularWeight: number
}

export interface StageActionResult {
  admission: Admission
  emailSent?: boolean
  emailError?: string
}

export interface EmbedSettings {
  schoolId: string
  schoolName: string
  embedEnabled: boolean
  embedPublicKey: string | null
  embedAllowedOrigins: string[]
  embedTheme: {
    primaryColor?: string
    logoUrl?: string
    welcomeText?: string
  }
}

export interface SmtpSettings {
  enabled: boolean
  host: string
  port: number
  secure: boolean
  username: string
  passwordSet: boolean
  fromEmail: string
  fromName: string
}

export interface ApplicationFormField {
  key: string
  label: string
  type: 'text' | 'email' | 'tel' | 'date' | 'select' | 'textarea' | 'number'
  enabled: boolean
  required: boolean
  options?: string[]
  order: number
}

export interface ApplicationFormConfig {
  id: string
  tenantId: string
  schoolId: string
  fields: ApplicationFormField[]
  createdAt?: string
  updatedAt?: string
}

export interface ConfirmRegistrationFeeResult {
  admission: Admission
  applicationLink: string
  emailSent: boolean
  emailError?: string
  expiresAt?: string
}

export type PreviewFieldState =
  | 'reconfirmed_by_cre'
  | 'prefilled_from_enquiry'
  | 'missing'
  | 'to_be_completed_by_parent'

export interface ApplicationPreviewRequiredDocument {
  key: string
  label: string
  required: boolean
  applicableGrades?: string[]
  instructions?: string
}

export interface ApplicationPreviewData {
  admissionId: string
  enquiryId: string
  applicationNumber?: string
  status: string
  school: {
    name: string
    logoUrl?: string
    address?: string
    phone?: string
    email?: string
  }
  fields: ApplicationFormField[]
  requiredDocuments: ApplicationPreviewRequiredDocument[]
  prefill: Record<string, unknown>
  fieldStates: Record<string, PreviewFieldState>
  snapshotHash: string
  previewReconfirmed: boolean
  previewReconfirmedAt?: string
  previewReconfirmedBy?: string
  feeConfirmed: boolean
  registrationFeeRequired: boolean
  canSendLink: boolean
  applicationLinkSentAt?: string
  applicationTokenExpiresAt?: string
}

export interface ApplicationDocumentsResponse {
  admissionId: string
  applicationNumber?: string
  status: string
  verificationStatus: string
  documentsVerificationMeta?: Admission['documentsVerificationMeta']
  documents: import('../types/admission').AdmissionDocumentRecord[]
  counts: import('../types/admission').AdmissionDocumentCounts
}

export interface ReviewDocumentResult {
  documents: import('../types/admission').AdmissionDocumentRecord[]
  counts: import('../types/admission').AdmissionDocumentCounts
  verificationStatus?: string
}

export interface ConfirmDocumentVerificationResult {
  admission: Admission
  documents: import('../types/admission').AdmissionDocumentRecord[]
  counts: import('../types/admission').AdmissionDocumentCounts
}

export interface TestPrerequisitesResult {
  canSchedule: boolean
  isExemptGrade: boolean
  status: string
  blockers: Array<{ code: string; label: string; resolved?: boolean }>
  evaluators: Array<{
    id: string
    employeeId?: string
    name: string
    email?: string
    department?: string
    designation?: string
  }>
}

export interface ScheduleAdmissionTestPayload {
  isDraft?: boolean
  testName?: string
  testType?: string
  testDate?: string
  startTime?: string
  endTime?: string
  testMode?: 'offline' | 'online'
  testCenter?: string
  meetingLink?: string
  evaluatorId?: string
  evaluatorName?: string
  maximumMarks?: number
  instructions?: string
  remarks?: string
  rescheduleReason?: string
  examSubjects?: Array<{ name: string; maxMarks?: number; isCustom?: boolean }>
}
