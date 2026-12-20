import type { Student } from '../types/student'
import type { StaffMember } from '../types/staff'
import type { Parent } from '../types/parent'
import type { Admission } from '../types/admission'
import type { SchoolEntityStats } from '../types/admission'
import type { CampusTour, CampusTourInput } from '../types/campusTour'
import type { ListParams, PaginatedResult } from '../types'
import { apiGet, apiGetPaginated, apiPost, apiPut, apiPatch, apiDelete } from '@/lib/http'

export interface StudentFilterParams extends ListParams {
  tenantId?: string
  schoolId?: string
  searchBy?: string
  class?: string
  section?: string
  gender?: string
  enrollmentDate?: string
}

export interface StudentFilterOptions {
  classes: string[]
  sections: string[]
  classSections: Record<string, string[]>
  statuses: string[]
  genders: string[]
}

export interface AdmissionFilterParams extends ListParams {
  tenantId?: string
  schoolId?: string
  searchBy?: string
  applyingForClass?: string
  preferredAcademicYear?: string
  applicationDate?: string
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
      classTeacherId?: string
      classTeacherName?: string
    },
  ): Promise<import('../types/student').StudentProfile> {
    return apiPost(`/school/students/${id}/academic-enrollment`, data)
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
    },
    onUploadProgress?: (percent: number) => void,
  ): Promise<{ url: string }> {
    return apiPost('/school/uploads/health-attachment', data, { onUploadProgress, timeoutMs: 120_000 })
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

  async createStudent(data: Omit<Student, 'id' | 'createdAt' | 'updatedAt' | 'parentName'>): Promise<Student> {
    return apiPost<Student>('/school/students', data)
  },

  async updateStudent(id: string, data: Partial<Student>): Promise<Student> {
    return apiPut<Student>(`/school/students/${id}`, data)
  },

  async deleteStudent(id: string): Promise<void> {
    await apiDelete(`/school/students/${id}`)
  },

  async getStaff(params: ListParams & { tenantId?: string; schoolId?: string } = {}): Promise<PaginatedResult<StaffMember>> {
    return apiGetPaginated<StaffMember>('/school/staff', params)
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

  async upsertClassSubject(data: {
    classId: string
    sectionId: string
    subject: string
    teacherId: string
    teacherName: string
  }) {
    return apiPost<import('../types/schoolClass').ClassSubjectAssignment>('/school/class-subjects', data)
  },

  async deleteClassSubject(id: string) {
    await apiDelete(`/school/class-subjects/${id}`)
  },

  async getParents(params: ListParams & { tenantId?: string; schoolId?: string } = {}): Promise<PaginatedResult<Parent>> {
    return apiGetPaginated<Parent>('/school/parents', params)
  },

  async getAllParents(tenantId?: string, schoolId?: string): Promise<Parent[]> {
    const res = await apiGetPaginated<Parent>('/school/parents', { tenantId, schoolId, limit: 100 })
    return res.data
  },

  async createParent(data: Omit<Parent, 'id' | 'createdAt' | 'updatedAt' | 'childrenNames'>): Promise<Parent> {
    return apiPost<Parent>('/school/parents', data)
  },

  async updateParent(id: string, data: Partial<Parent>): Promise<Parent> {
    return apiPut<Parent>(`/school/parents/${id}`, data)
  },

  async deleteParent(id: string): Promise<void> {
    await apiDelete(`/school/parents/${id}`)
  },

  async getAdmissions(params: AdmissionFilterParams = {}): Promise<PaginatedResult<Admission>> {
    return apiGetPaginated<Admission>('/school/admissions', params)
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

  async getCampusTours(params: ListParams & { tenantId?: string; schoolId?: string; type?: string; status?: string } = {}): Promise<PaginatedResult<CampusTour>> {
    return apiGetPaginated<CampusTour>('/school/campus-tours', params)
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

  async addCampusTourApplicants(
    tourId: string,
    admissionIds: string[],
  ): Promise<{ tour: CampusTour; added: number; admissions: Admission[] }> {
    return apiPost<{ tour: CampusTour; added: number; admissions: Admission[] }>(
      `/school/campus-tours/${tourId}/applicants`,
      { admissionIds },
    )
  },

  async removeCampusTourApplicant(tourId: string, admissionId: string): Promise<void> {
    await apiDelete(`/school/campus-tours/${tourId}/applicants/${admissionId}`)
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

  async getApplications(params: ListParams & { tenantId?: string; schoolId?: string } = {}): Promise<PaginatedResult<Admission>> {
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
      reference?: string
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
      reference?: string
      issueVia?: string
      sendEmail?: boolean
    },
  ): Promise<ConfirmRegistrationFeeResult> {
    return apiPost<ConfirmRegistrationFeeResult>(`/school/applications/${id}/confirm-registration-fee`, data)
  },

  async sendApplicationLink(id: string): Promise<ConfirmRegistrationFeeResult> {
    return apiPost<ConfirmRegistrationFeeResult>(`/school/applications/${id}/send-application-link`)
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
}
