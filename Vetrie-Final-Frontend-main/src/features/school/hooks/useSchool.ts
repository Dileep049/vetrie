import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import {
  schoolService,
  type AdmissionFilterParams,
  type ParentFilterParams,
  type StaffFilterParams,
  type StudentFilterParams,
} from '../services/schoolService'
import type { Student, StudentParentInput, StudentRegistrationPayload } from '../types/student'
import type { StaffMember } from '../types/staff'
import type { Parent } from '../types/parent'
import type { Admission } from '../types/admission'
import type { ListParams } from '../types'

type Scope = { tenantId?: string; schoolId?: string }

export const schoolKeys = {
  all: ['school'] as const,
  stats: (scope: Scope) => [...schoolKeys.all, 'stats', scope] as const,
  students: (params: StudentFilterParams) => [...schoolKeys.all, 'students', params] as const,
  studentFilterOptions: (scope: Scope) => [...schoolKeys.all, 'student-filter-options', scope] as const,
  studentProfile: (id: string) => [...schoolKeys.all, 'student-profile', id] as const,
  studentEnrollmentOptions: (id: string, params: Record<string, unknown>) =>
    [...schoolKeys.all, 'student-enrollment-options', id, params] as const,
  studentEnrollmentHistory: (id: string) => [...schoolKeys.all, 'student-enrollment-history', id] as const,
  studentAccessPolicy: (schoolId?: string) => [...schoolKeys.all, 'student-access-policy', schoolId] as const,
  myStudentAccessPermissions: (studentId?: string) => [...schoolKeys.all, 'my-student-access-permissions', studentId] as const,
  studentAccessAuditLogs: (params: Record<string, unknown>) =>
    [...schoolKeys.all, 'student-access-audit-logs', params] as const,
  studentHealth: (id: string) => [...schoolKeys.all, 'student-health', id] as const,
  studentStatus: (id: string) => [...schoolKeys.all, 'student-status', id] as const,
  studentFinance: (id: string) => [...schoolKeys.all, 'student-finance', id] as const,
  myStudentProfile: () => [...schoolKeys.all, 'my-student-profile'] as const,
  staff: (params: StaffFilterParams) => [...schoolKeys.all, 'staff', params] as const,
  staffFilterOptions: (scope: Scope) => [...schoolKeys.all, 'staff-filter-options', scope] as const,
  parents: (params: ParentFilterParams) => [...schoolKeys.all, 'parents', params] as const,
  parentProfile: (id: string) => [...schoolKeys.all, 'parent-profile', id] as const,
  allParents: (scope: Scope) => [...schoolKeys.all, 'all-parents', scope] as const,
  admissions: (params: AdmissionFilterParams) => [...schoolKeys.all, 'admissions', params] as const,
  admissionFilterOptions: (scope: Scope) => [...schoolKeys.all, 'admission-filter-options', scope] as const,
  enquiryOptions: (params: Scope & { academicYear?: string; includeHistoricalYear?: string; includeHistoricalClass?: string }) =>
    [...schoolKeys.all, 'enquiry-options', params] as const,
  classes: (params: ListParams & Scope) => [...schoolKeys.all, 'classes', params] as const,
  classCatalog: (scope: Scope) => [...schoolKeys.all, 'class-catalog', scope] as const,
  classSubjects: (params: Record<string, unknown>) => [...schoolKeys.all, 'class-subjects', params] as const,
  academicMappingSubjects: (params: Record<string, unknown>) => [...schoolKeys.all, 'academic-mapping-subjects', params] as const,
  academicMappingTeachers: (params: Record<string, unknown>) => [...schoolKeys.all, 'academic-mapping-teachers', params] as const,
  academicMappingStudents: (params: Record<string, unknown>) => [...schoolKeys.all, 'academic-mapping-students', params] as const,
  families: () => [...schoolKeys.all, 'family-dashboard'] as const,
  familyDashboard: (params: Record<string, unknown>) => [...schoolKeys.all, 'family-dashboard', params] as const,
  familyDetail: (id: string) => [...schoolKeys.all, 'family-detail', id] as const,
  campusTours: (params: Record<string, unknown> = {}) => [...schoolKeys.all, 'campus-tours', params] as const,
  campusTourDashboard: (params: Record<string, unknown>) => [...schoolKeys.all, 'campus-tour-dashboard', params] as const,
  parentVisits: (params: Record<string, unknown>) => [...schoolKeys.all, 'parent-visits', params] as const,
}

function invalidateAll(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: schoolKeys.all })
}

export function useSchoolStats(scope: Scope) {
  return useQuery({
    queryKey: schoolKeys.stats(scope),
    queryFn: () => schoolService.getStats(scope.tenantId, scope.schoolId),
  })
}

export function useStudents(params: StudentFilterParams = {}) {
  return useQuery({
    queryKey: schoolKeys.students(params),
    queryFn: () => schoolService.getStudents(params),
  })
}

export function useStudentFilterOptions(scope: Scope = {}) {
  return useQuery({
    queryKey: schoolKeys.studentFilterOptions(scope),
    queryFn: () => schoolService.getStudentFilterOptions(scope),
  })
}

export function useAdmissionFilterOptions(scope: Scope = {}) {
  return useQuery({
    queryKey: schoolKeys.admissionFilterOptions(scope),
    queryFn: () => schoolService.getAdmissionFilterOptions(scope),
  })
}

export function useStudentProfile(id?: string | null) {
  return useQuery({
    queryKey: schoolKeys.studentProfile(id || ''),
    queryFn: () => schoolService.getStudentProfile(id!),
    enabled: Boolean(id),
  })
}

export function useMyStudentProfile() {
  return useQuery({
    queryKey: schoolKeys.myStudentProfile(),
    queryFn: () => schoolService.getMyStudentProfile(),
  })
}

export function useStudentHealth(id?: string | null) {
  return useQuery({
    queryKey: schoolKeys.studentHealth(id || ''),
    queryFn: () => schoolService.getStudentHealth(id!),
    enabled: Boolean(id),
  })
}

export function useStudentHealthMutations() {
  const qc = useQueryClient()
  const invalidate = (studentId: string) => {
    qc.invalidateQueries({ queryKey: schoolKeys.studentHealth(studentId) })
    qc.invalidateQueries({ queryKey: schoolKeys.studentProfile(studentId) })
  }

  const updateSummary = useMutation({
    mutationFn: ({
      id, data,
    }: { id: string; data: Partial<import('../types/student').StudentHealthSummary> }) =>
      schoolService.updateStudentHealthSummary(id, data),
    onSuccess: (_d, vars) => { invalidate(vars.id); toast.success('Health summary updated') },
    onError: (e: Error) => toast.error(e.message),
  })

  const addVaccination = useMutation({
    mutationFn: ({
      id, data,
    }: { id: string; data: Omit<import('../types/student').StudentVaccination, 'id'> }) =>
      schoolService.addStudentVaccination(id, data),
    onSuccess: (_d, vars) => { invalidate(vars.id); toast.success('Vaccination added') },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteVaccination = useMutation({
    mutationFn: ({ id, vaccId }: { id: string; vaccId: string }) =>
      schoolService.deleteStudentVaccination(id, vaccId),
    onSuccess: (_d, vars) => { invalidate(vars.id); toast.success('Vaccination removed') },
    onError: (e: Error) => toast.error(e.message),
  })

  const addCheckup = useMutation({
    mutationFn: ({
      id, data,
    }: { id: string; data: Omit<import('../types/student').StudentHealthCheckup, 'id'> }) =>
      schoolService.addStudentCheckup(id, data),
    onSuccess: (_d, vars) => { invalidate(vars.id); toast.success('Check-up added') },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteCheckup = useMutation({
    mutationFn: ({ id, checkupId }: { id: string; checkupId: string }) =>
      schoolService.deleteStudentCheckup(id, checkupId),
    onSuccess: (_d, vars) => { invalidate(vars.id); toast.success('Check-up removed') },
    onError: (e: Error) => toast.error(e.message),
  })

  const addMedicalRecord = useMutation({
    mutationFn: ({
      id, data,
    }: {
      id: string
      data: Omit<import('../types/student').StudentMedicalRecord, 'id' | 'recordedBy'>
    }) => schoolService.addStudentMedicalRecord(id, data),
    onSuccess: (_d, vars) => { invalidate(vars.id); toast.success('Medical record added') },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteMedicalRecord = useMutation({
    mutationFn: ({ id, recordId }: { id: string; recordId: string }) =>
      schoolService.deleteStudentMedicalRecord(id, recordId),
    onSuccess: (_d, vars) => { invalidate(vars.id); toast.success('Medical record removed') },
    onError: (e: Error) => toast.error(e.message),
  })

  return {
    updateSummary,
    addVaccination,
    deleteVaccination,
    addCheckup,
    deleteCheckup,
    addMedicalRecord,
    deleteMedicalRecord,
  }
}

export function useStudentStatus(id?: string | null) {
  return useQuery({
    queryKey: schoolKeys.studentStatus(id || ''),
    queryFn: () => schoolService.getStudentStatus(id!),
    enabled: Boolean(id),
  })
}

export function useStudentStatusMutations() {
  const qc = useQueryClient()
  const invalidate = (studentId: string) => {
    qc.invalidateQueries({ queryKey: schoolKeys.studentStatus(studentId) })
    qc.invalidateQueries({ queryKey: schoolKeys.studentProfile(studentId) })
    invalidateAll(qc)
  }

  const applyAction = useMutation({
    mutationFn: ({
      id, data,
    }: {
      id: string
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
      }
    }) => schoolService.applyStudentStatusAction(id, data),
    onSuccess: (_d, vars) => {
      invalidate(vars.id)
      toast.success('Student status updated')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  return { applyAction }
}

export function useStudentFinance(id?: string | null) {
  return useQuery({
    queryKey: schoolKeys.studentFinance(id || ''),
    queryFn: () => schoolService.getStudentFinance(id!),
    enabled: Boolean(id),
  })
}

export function useStudentFinanceMutations() {
  const qc = useQueryClient()
  const invalidate = (studentId: string) => {
    qc.invalidateQueries({ queryKey: schoolKeys.studentFinance(studentId) })
    qc.invalidateQueries({ queryKey: schoolKeys.studentProfile(studentId) })
  }

  const linkFeePlan = useMutation({
    mutationFn: ({ id, feePlanId }: { id: string; feePlanId: string | null }) =>
      schoolService.linkStudentFeePlan(id, feePlanId),
    onSuccess: (_d, vars) => { invalidate(vars.id); toast.success('Fee plan updated') },
    onError: (e: Error) => toast.error(e.message),
  })

  const saveScholarship = useMutation({
    mutationFn: ({
      id, data, scholarshipId,
    }: {
      id: string
      data: Omit<import('../types/student').StudentScholarship, 'id' | 'recordedBy'>
      scholarshipId?: string
    }) => schoolService.saveStudentScholarship(id, data, scholarshipId),
    onSuccess: (_d, vars) => { invalidate(vars.id); toast.success('Scholarship saved') },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteScholarship = useMutation({
    mutationFn: ({ id, scholarshipId }: { id: string; scholarshipId: string }) =>
      schoolService.deleteStudentScholarship(id, scholarshipId),
    onSuccess: (_d, vars) => { invalidate(vars.id); toast.success('Scholarship removed') },
    onError: (e: Error) => toast.error(e.message),
  })

  const addRefund = useMutation({
    mutationFn: ({
      id, data,
    }: {
      id: string
      data: {
        amount: number
        reason: string
        feePaymentId?: string
        reference?: string
        notes?: string
      }
    }) => schoolService.addStudentRefund(id, data),
    onSuccess: (_d, vars) => { invalidate(vars.id); toast.success('Refund recorded') },
    onError: (e: Error) => toast.error(e.message),
  })

  const updateRefund = useMutation({
    mutationFn: ({
      id, refundId, data,
    }: {
      id: string
      refundId: string
      data: {
        status?: import('../types/student').StudentRefundStatus
        reference?: string
        notes?: string
        processedAt?: string
      }
    }) => schoolService.updateStudentRefund(id, refundId, data),
    onSuccess: (_d, vars) => { invalidate(vars.id); toast.success('Refund updated') },
    onError: (e: Error) => toast.error(e.message),
  })

  return { linkFeePlan, saveScholarship, deleteScholarship, addRefund, updateRefund }
}

export function useStudentMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: StudentRegistrationPayload) =>
      schoolService.createStudent(data),
    onSuccess: () => { invalidateAll(qc); toast.success('Student registered successfully') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Student> & { parents?: StudentParentInput[] } }) =>
      schoolService.updateStudent(id, data),
    onSuccess: (_data, vars) => {
      invalidateAll(qc)
      qc.invalidateQueries({ queryKey: schoolKeys.studentProfile(vars.id) })
      qc.invalidateQueries({ queryKey: ['students'] })
      qc.invalidateQueries({ queryKey: ['student'] })
      qc.invalidateQueries({ queryKey: ['academics'] })
      qc.invalidateQueries({ queryKey: ['attendance'] })
      qc.invalidateQueries({ queryKey: ['auth'] })
      toast.success('Student updated successfully')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (input: string | { id: string; force?: boolean }) =>
      typeof input === 'string'
        ? schoolService.deleteStudent(input, false)
        : schoolService.deleteStudent(input.id, Boolean(input.force)),
    onSuccess: () => { invalidateAll(qc); toast.success('Student removed successfully') },
    onError: (e: Error) => toast.error(e.message),
  })
  const linkParent = useMutation({
    mutationFn: ({ studentId, data }: { studentId: string; data: StudentParentInput }) =>
      schoolService.linkStudentParent(studentId, data),
    onSuccess: (_d, vars) => {
      invalidateAll(qc)
      qc.invalidateQueries({ queryKey: schoolKeys.studentProfile(vars.studentId) })
      toast.success('Parent linked to student')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const updateParentLink = useMutation({
    mutationFn: ({
      studentId,
      linkId,
      data,
    }: {
      studentId: string
      linkId: string
      data: { relationship?: string; isPrimary?: boolean; notes?: string }
    }) => schoolService.updateStudentParentLink(studentId, linkId, data),
    onSuccess: (_d, vars) => {
      invalidateAll(qc)
      qc.invalidateQueries({ queryKey: schoolKeys.studentProfile(vars.studentId) })
      toast.success('Parent link updated')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const unlinkParent = useMutation({
    mutationFn: ({ studentId, linkId }: { studentId: string; linkId: string }) =>
      schoolService.unlinkStudentParent(studentId, linkId),
    onSuccess: (_d, vars) => {
      invalidateAll(qc)
      qc.invalidateQueries({ queryKey: schoolKeys.studentProfile(vars.studentId) })
      toast.success('Parent unlinked from student')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const linkEnquiry = useMutation({
    mutationFn: ({
      studentId,
      data,
    }: {
      studentId: string
      data: { admissionId?: string; enquiryId?: string }
    }) => schoolService.linkStudentEnquiry(studentId, data),
    onSuccess: (_d, vars) => {
      invalidateAll(qc)
      qc.invalidateQueries({ queryKey: schoolKeys.studentProfile(vars.studentId) })
      toast.success('Enquiry linked to student')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const addTimeline = useMutation({
    mutationFn: ({
      id, data,
    }: {
      id: string
      data: {
        type: string
        title: string
        description?: string
        occurredAt?: string
        metadata?: Record<string, unknown>
      }
    }) =>
      schoolService.addStudentTimelineEvent(id, data),
    onSuccess: (_e, vars) => {
      qc.invalidateQueries({ queryKey: schoolKeys.studentProfile(vars.id) })
      toast.success('Timeline event added')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const recordCommunication = useMutation({
    mutationFn: ({
      id, data,
    }: { id: string; data: { channel?: string; summary: string; date?: string } }) =>
      schoolService.recordStudentCommunication(id, data),
    onSuccess: (_e, vars) => {
      invalidateAll(qc)
      qc.invalidateQueries({ queryKey: schoolKeys.studentProfile(vars.id) })
      toast.success('Communication recorded')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const enrollAcademics = useMutation({
    mutationFn: ({
      id, data,
    }: {
      id: string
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
      }
    }) => schoolService.enrollStudentAcademics(id, data),
    onSuccess: (_profile, vars) => {
      invalidateAll(qc)
      qc.invalidateQueries({ queryKey: schoolKeys.studentProfile(vars.id) })
      qc.invalidateQueries({ queryKey: schoolKeys.studentEnrollmentHistory(vars.id) })
      toast.success('Academic enrollment synchronized across all modules')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const addDiscipline = useMutation({
    mutationFn: ({
      id, data,
    }: {
      id: string
      data: Parameters<typeof schoolService.addDisciplineIncident>[1]
    }) => schoolService.addDisciplineIncident(id, data),
    onSuccess: (_res, vars) => {
      invalidateAll(qc)
      qc.invalidateQueries({ queryKey: schoolKeys.studentProfile(vars.id) })
      toast.success('Discipline incident recorded')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const updateDiscipline = useMutation({
    mutationFn: ({
      id, eventId, data,
    }: {
      id: string
      eventId: string
      data: Record<string, unknown>
    }) => schoolService.updateDisciplineIncident(id, eventId, data),
    onSuccess: (_res, vars) => {
      invalidateAll(qc)
      qc.invalidateQueries({ queryKey: schoolKeys.studentProfile(vars.id) })
      toast.success('Discipline incident updated')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const deleteDiscipline = useMutation({
    mutationFn: ({ id, eventId }: { id: string; eventId: string }) =>
      schoolService.deleteDisciplineIncident(id, eventId),
    onSuccess: (_res, vars) => {
      invalidateAll(qc)
      qc.invalidateQueries({ queryKey: schoolKeys.studentProfile(vars.id) })
      toast.success('Discipline incident deleted')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return {
    create,
    update,
    remove,
    linkParent,
    updateParentLink,
    unlinkParent,
    linkEnquiry,
    addTimeline,
    recordCommunication,
    enrollAcademics,
    addDiscipline,
    updateDiscipline,
    deleteDiscipline,
  }
}

export function useStaff(params: StaffFilterParams = {}) {
  return useQuery({
    queryKey: schoolKeys.staff(params),
    queryFn: () => schoolService.getStaff(params),
  })
}

export function useStaffFilterOptions(scope: Scope = {}) {
  return useQuery({
    queryKey: schoolKeys.staffFilterOptions(scope),
    queryFn: () => schoolService.getStaffFilterOptions(scope),
  })
}

export function useClassCatalog(scope: Scope = {}) {
  return useQuery({
    queryKey: schoolKeys.classCatalog(scope),
    queryFn: () => schoolService.getClassCatalog(scope.tenantId, scope.schoolId),
  })
}

export function useSchoolClasses(params: ListParams & Scope & { status?: string } = {}) {
  return useQuery({
    queryKey: schoolKeys.classes(params),
    queryFn: () => schoolService.getSchoolClasses(params),
  })
}

export function useClassSubjects(params: {
  tenantId?: string
  schoolId?: string
  classId?: string
  sectionId?: string
  class?: string
  section?: string
} = {}) {
  return useQuery({
    queryKey: schoolKeys.classSubjects(params),
    queryFn: () => schoolService.getClassSubjects(params),
    enabled: Boolean(params.classId || params.class),
  })
}

export function useSchoolClassMutations() {
  const qc = useQueryClient()
  const invalidate = () => {
    invalidateAll(qc)
    qc.invalidateQueries({ queryKey: schoolKeys.all })
    qc.invalidateQueries({ queryKey: ['academics'] })
    qc.invalidateQueries({ queryKey: ['setup'] })
  }
  const create = useMutation({
    mutationFn: (data: import('../types/schoolClass').CreateSchoolClassInput) =>
      schoolService.createSchoolClass(data),
    onSuccess: () => { invalidate(); toast.success('Class created') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<import('../types/schoolClass').SchoolClass> }) =>
      schoolService.updateSchoolClass(id, data),
    onSuccess: () => { invalidate(); toast.success('Class updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => schoolService.deleteSchoolClass(id),
    onSuccess: () => { invalidate(); toast.success('Class removed') },
    onError: (e: Error) => toast.error(e.message),
  })
  const addSection = useMutation({
    mutationFn: ({ classId, data }: { classId: string; data: Partial<import('../types/schoolClass').ClassSection> }) =>
      schoolService.addClassSection(classId, data),
    onSuccess: () => { invalidate(); toast.success('Section added') },
    onError: (e: Error) => toast.error(e.message),
  })
  const updateStaff = useMutation({
    mutationFn: ({
      classId, sectionId, data,
    }: { classId: string; sectionId: string; data: Partial<import('../types/schoolClass').ClassSection> }) =>
      schoolService.updateSectionStaff(classId, sectionId, data),
    onSuccess: () => { invalidate(); toast.success('Section updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const upsertSubject = useMutation({
    mutationFn: (data: {
      classId: string
      sectionId: string
      academicYear?: string
      subjectId?: string
      subject: string
      teacherId: string
      teacherName: string
      coTeacherIds?: string[]
    }) => schoolService.upsertClassSubject(data),
    onSuccess: () => { invalidate(); toast.success('Subject assigned') },
    onError: (e: Error) => toast.error(e.message),
  })
  const removeSubject = useMutation({
    mutationFn: (id: string) => schoolService.deleteClassSubject(id),
    onSuccess: () => { invalidate(); toast.success('Subject removed') },
    onError: (e: Error) => toast.error(e.message),
  })
  const bulkPromote = useMutation({
    mutationFn: (data: {
      sourceClass: string
      sourceSection?: string
      sourceAcademicYear?: string
      targetClass: string
      targetSection: string
      targetAcademicYear: string
      reason?: string
      studentIds?: string[]
    }) => schoolService.bulkPromoteStudents(data),
    onSuccess: (res) => {
      invalidate()
      toast.success(`Promoted ${res.promotedCount} of ${res.totalMatched} student(s)`)
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove, addSection, updateStaff, upsertSubject, removeSubject, bulkPromote }
}

export function useStaffMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: Omit<StaffMember, 'id' | 'createdAt' | 'updatedAt'>) =>
      schoolService.createStaff(data),
    onSuccess: () => { invalidateAll(qc); toast.success('Staff member added successfully') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<StaffMember> }) =>
      schoolService.updateStaff(id, data),
    onSuccess: () => { invalidateAll(qc); toast.success('Staff member updated successfully') },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => schoolService.deleteStaff(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Staff member removed successfully') },
    onError: (e: Error) => toast.error(e.message),
  })
  const lifecycle = useMutation({
    mutationFn: ({
      id, action, data,
    }: { id: string; action: string; data?: Record<string, unknown> }) =>
      schoolService.applyStaffLifecycleAction(id, action, data),
    onSuccess: () => {
      invalidateAll(qc)
      qc.invalidateQueries({ queryKey: ['hrms-performance'] })
      toast.success('Staff lifecycle updated')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove, lifecycle }
}

export function useParents(params: ParentFilterParams = {}) {
  return useQuery({
    queryKey: schoolKeys.parents(params),
    queryFn: () => schoolService.getParents(params),
  })
}

export function useParentProfile(id: string | null) {
  return useQuery({
    queryKey: schoolKeys.parentProfile(id || ''),
    queryFn: () => schoolService.getParentProfile(id!),
    enabled: Boolean(id),
  })
}

export function useAllParents(scope: Scope) {
  return useQuery({
    queryKey: schoolKeys.allParents(scope),
    queryFn: () => schoolService.getAllParents(scope.tenantId, scope.schoolId),
  })
}

export function useParentMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: Omit<Parent, 'id' | 'createdAt' | 'updatedAt' | 'childrenNames'>) =>
      schoolService.createParent(data),
    onSuccess: () => { invalidateAll(qc); toast.success('Parent added successfully') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Parent> }) =>
      schoolService.updateParent(id, data),
    onSuccess: () => { invalidateAll(qc); toast.success('Parent updated successfully') },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (input: string | { id: string; force?: boolean }) =>
      typeof input === 'string'
        ? schoolService.deleteParent(input, false)
        : schoolService.deleteParent(input.id, Boolean(input.force)),
    onSuccess: () => { invalidateAll(qc); toast.success('Parent removed successfully') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove }
}

export function useAdmissions(params: AdmissionFilterParams = {}) {
  return useQuery({
    queryKey: schoolKeys.admissions(params),
    queryFn: () => schoolService.getAdmissions(params),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  })
}

export function useEnquiryOptions(
  params: Scope & {
    academicYear?: string
    includeHistoricalYear?: string
    includeHistoricalClass?: string
    enabled?: boolean
  } = {},
) {
  const { enabled = true, ...query } = params
  return useQuery({
    queryKey: schoolKeys.enquiryOptions(query),
    queryFn: () => schoolService.getEnquiryOptions(query),
    enabled,
    staleTime: 15_000,
  })
}

export function useAdmissionMutations(scope: Scope) {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: Omit<Admission, 'id' | 'createdAt' | 'updatedAt'>) =>
      schoolService.createAdmission(data),
    onSuccess: () => { invalidateAll(qc); toast.success('Enquiry registered successfully') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Admission> }) =>
      schoolService.updateAdmission(id, data),
    onSuccess: (_saved, vars) => {
      invalidateAll(qc)
      toast.success(vars.data.status ? 'Application stage updated' : 'Admission record updated')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => schoolService.deleteAdmission(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Admission record removed') },
    onError: (e: Error) => toast.error(e.message),
  })
  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: Admission['status'] }) =>
      schoolService.updateAdmission(id, { status }),
    onSuccess: () => { invalidateAll(qc); toast.success('Admission stage updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const enroll = useMutation({
    mutationFn: ({
      id,
      options,
    }: {
      id: string
      options?: {
        allocatedClass?: string
        allocatedSection?: string
        enrollmentDate?: string
      }
    }) => schoolService.enrollAdmission(id, scope.tenantId!, scope.schoolId!, options),
    onSuccess: () => { invalidateAll(qc); toast.success('Student enrolled — enrollment number generated') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove, updateStatus, enroll }
}

export function useStudentEnrollmentOptions(
  studentId?: string | null,
  params: { academicYear?: string; program?: string; className?: string; sectionName?: string } = {},
) {
  return useQuery({
    queryKey: schoolKeys.studentEnrollmentOptions(studentId || '', params),
    queryFn: () => schoolService.getEnrollmentOptions(studentId!, params),
    enabled: Boolean(studentId),
  })
}

export function useStudentEnrollmentHistory(studentId?: string | null) {
  return useQuery({
    queryKey: schoolKeys.studentEnrollmentHistory(studentId || ''),
    queryFn: () => schoolService.getStudentEnrollmentHistory(studentId!),
    enabled: Boolean(studentId),
  })
}

export function useStudentAccessPolicy(schoolId?: string) {
  return useQuery({
    queryKey: schoolKeys.studentAccessPolicy(schoolId),
    queryFn: () => schoolService.getStudentAccessPolicy(schoolId),
  })
}

export function useStudentAccessPolicyMutations() {
  const qc = useQueryClient()
  const update = useMutation({
    mutationFn: (payload: Parameters<typeof schoolService.updateStudentAccessPolicy>[0]) =>
      schoolService.updateStudentAccessPolicy(payload),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: schoolKeys.studentAccessPolicy(vars.schoolId) })
      qc.invalidateQueries({ queryKey: schoolKeys.all })
      toast.success('Student data access permissions saved')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const reset = useMutation({
    mutationFn: (schoolId?: string) => schoolService.resetStudentAccessPolicy(schoolId),
    onSuccess: (_data, schoolId) => {
      qc.invalidateQueries({ queryKey: schoolKeys.studentAccessPolicy(schoolId) })
      qc.invalidateQueries({ queryKey: schoolKeys.all })
      toast.success('Student data access policy reset to defaults')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const reconcile = useMutation({
    mutationFn: () => schoolService.reconcileStudentSynchronization(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: schoolKeys.all })
      toast.success('Student synchronization reconciled across all modules')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return { update, reset, reconcile }
}

export function useStudentAccessAuditLogs(params: {
  schoolId?: string
  studentId?: string
  userId?: string
  action?: string
  granted?: string
  page?: number
  limit?: number
} = {}) {
  return useQuery({
    queryKey: schoolKeys.studentAccessAuditLogs(params),
    queryFn: () => schoolService.getStudentAccessAuditLogs(params),
  })
}

export function useAcademicMappingSubjects(
  params: {
    academicYear?: string
    classId?: string
    className?: string
    sectionId?: string
    sectionName?: string
    enabled?: boolean
  } = {},
) {
  const { enabled = true, ...query } = params
  return useQuery({
    queryKey: schoolKeys.academicMappingSubjects(query),
    queryFn: () => schoolService.getAcademicMappingSubjects(query),
    enabled,
  })
}

export function useAcademicMappingTeachers(
  params: {
    subject?: string
    subjectId?: string
    classId?: string
    className?: string
    sectionId?: string
    sectionName?: string
    academicYear?: string
    campus?: string
    roleFilter?: string
    enabled?: boolean
  } = {},
) {
  const { enabled = true, ...query } = params
  return useQuery({
    queryKey: schoolKeys.academicMappingTeachers(query),
    queryFn: () => schoolService.getAcademicMappingTeachers(query),
    enabled,
  })
}

export function useAcademicMappingStudents(
  params: {
    academicYear?: string
    classId?: string
    className?: string
    sectionId?: string
    sectionName?: string
    subject?: string
    enabled?: boolean
  } = {},
) {
  const { enabled = true, ...query } = params
  return useQuery({
    queryKey: schoolKeys.academicMappingStudents(query),
    queryFn: () => schoolService.getAcademicMappingStudents(query),
    enabled: enabled && Boolean(query.className || query.classId) && Boolean(query.sectionName || query.sectionId),
  })
}

export function useStaffAcademicAssignmentsMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof schoolService.updateStaffAcademicAssignments>[1] }) =>
      schoolService.updateStaffAcademicAssignments(id, data),
    onSuccess: () => {
      invalidateAll(qc)
      toast.success('Staff academic assignments updated')
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

export function useFamilyDashboard(params: {
  page?: number
  limit?: number
  search?: string
  status?: string
  academicYear?: string
  campus?: string
  class?: string
  section?: string
  childrenCount?: string
  enabled?: boolean
} = {}) {
  const { enabled = true, ...query } = params
  return useQuery({
    queryKey: schoolKeys.familyDashboard(query),
    queryFn: () => schoolService.getFamilyDashboard(query),
    enabled,
  })
}

export function useFamilyDetail(id?: string | null) {
  return useQuery({
    queryKey: schoolKeys.familyDetail(id || ''),
    queryFn: () => schoolService.getFamilyDetail(id!),
    enabled: Boolean(id),
  })
}

export function useParentLinkChildMutations() {
  const qc = useQueryClient()
  const linkStudent = useMutation({
    mutationFn: ({
      parentId,
      payload,
    }: {
      parentId: string
      payload: { studentId: string; relationship?: string; isPrimary?: boolean; notes?: string }
    }) => schoolService.linkParentStudent(parentId, payload),
    onSuccess: (_res, vars) => {
      invalidateAll(qc)
      qc.invalidateQueries({ queryKey: schoolKeys.parentProfile(vars.parentId) })
      toast.success('Student linked to parent')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const updateRelationship = useMutation({
    mutationFn: ({
      parentId,
      linkId,
      payload,
    }: {
      parentId: string
      linkId: string
      payload: { relationship?: string; isPrimary?: boolean }
    }) => schoolService.updateParentChildRelationship(parentId, linkId, payload),
    onSuccess: (_res, vars) => {
      invalidateAll(qc)
      qc.invalidateQueries({ queryKey: schoolKeys.parentProfile(vars.parentId) })
      toast.success('Relationship updated')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const unlinkStudent = useMutation({
    mutationFn: ({ parentId, linkId }: { parentId: string; linkId: string }) =>
      schoolService.unlinkParentStudent(parentId, linkId),
    onSuccess: (_res, vars) => {
      invalidateAll(qc)
      qc.invalidateQueries({ queryKey: schoolKeys.parentProfile(vars.parentId) })
      toast.success('Student unlinked from parent')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return { linkStudent, updateRelationship, unlinkStudent }
}

export function useCampusTours(params: Parameters<typeof schoolService.getCampusTours>[0] = {}) {
  return useQuery({
    queryKey: schoolKeys.campusTours(params as Record<string, unknown>),
    queryFn: () => schoolService.getCampusTours(params),
  })
}

export function useCampusTourMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: import('../types/campusTour').CampusTourInput) =>
      schoolService.createCampusTour(data),
    onSuccess: () => {
      invalidateAll(qc)
      toast.success('Campus tour created')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string
      data: Partial<import('../types/campusTour').CampusTourInput> & {
        status?: import('../types/campusTour').CampusTour['status']
      }
    }) => schoolService.updateCampusTour(id, data),
    onSuccess: () => {
      invalidateAll(qc)
      toast.success('Campus tour updated')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => schoolService.deleteCampusTour(id),
    onSuccess: () => {
      invalidateAll(qc)
      toast.success('Campus tour deleted')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove }
}

export function useCampusTourDashboard(
  params: { dateFrom?: string; dateTo?: string; campus?: string; assignedCre?: string; enabled?: boolean } = {},
) {
  const { enabled = true, ...query } = params
  return useQuery({
    queryKey: schoolKeys.campusTourDashboard(query),
    queryFn: () => schoolService.getCampusTourDashboard(query),
    enabled,
  })
}

export function useCampusTourEligibleParticipants(params: {
  search?: string
  interestedGrade?: string
  admissionStage?: string
  assignedCre?: string
  enabled?: boolean
} = {}) {
  const { enabled = true, ...query } = params
  return useQuery({
    queryKey: [...schoolKeys.all, 'campus-tour-eligible', query] as const,
    queryFn: () => schoolService.getEligibleTourParticipants(query),
    enabled,
  })
}

export function useParentVisits(params: {
  page?: number
  limit?: number
  search?: string
  status?: string
  purpose?: string
  parentId?: string
  familyId?: string
  admissionId?: string
  assignedCreId?: string
  dateFrom?: string
  dateTo?: string
  enabled?: boolean
} = {}) {
  const { enabled = true, ...query } = params
  return useQuery({
    queryKey: schoolKeys.parentVisits(query),
    queryFn: () => schoolService.getParentVisits(query),
    enabled,
  })
}

export function useParentVisitMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: Parameters<typeof schoolService.createParentVisit>[0]) =>
      schoolService.createParentVisit(data),
    onSuccess: () => {
      invalidateAll(qc)
      toast.success('Visit recorded successfully')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<import('../types/parent').ParentVisitRecord> }) =>
      schoolService.updateParentVisit(id, data),
    onSuccess: () => {
      invalidateAll(qc)
      toast.success('Visit updated')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => schoolService.deleteParentVisit(id),
    onSuccess: () => {
      invalidateAll(qc)
      toast.success('Visit deleted')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove }
}
