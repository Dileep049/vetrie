import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import {
  schoolService,
  type AdmissionFilterParams,
  type StudentFilterParams,
} from '../services/schoolService'
import type { Student } from '../types/student'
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
  studentHealth: (id: string) => [...schoolKeys.all, 'student-health', id] as const,
  studentStatus: (id: string) => [...schoolKeys.all, 'student-status', id] as const,
  studentFinance: (id: string) => [...schoolKeys.all, 'student-finance', id] as const,
  myStudentProfile: () => [...schoolKeys.all, 'my-student-profile'] as const,
  staff: (params: ListParams & Scope) => [...schoolKeys.all, 'staff', params] as const,
  parents: (params: ListParams & Scope) => [...schoolKeys.all, 'parents', params] as const,
  allParents: (scope: Scope) => [...schoolKeys.all, 'all-parents', scope] as const,
  admissions: (params: AdmissionFilterParams) => [...schoolKeys.all, 'admissions', params] as const,
  admissionFilterOptions: (scope: Scope) => [...schoolKeys.all, 'admission-filter-options', scope] as const,
  classes: (params: ListParams & Scope) => [...schoolKeys.all, 'classes', params] as const,
  classCatalog: (scope: Scope) => [...schoolKeys.all, 'class-catalog', scope] as const,
  classSubjects: (params: Record<string, unknown>) => [...schoolKeys.all, 'class-subjects', params] as const,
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
    mutationFn: (data: Omit<Student, 'id' | 'createdAt' | 'updatedAt' | 'parentName'>) =>
      schoolService.createStudent(data),
    onSuccess: () => { invalidateAll(qc); toast.success('Student added successfully') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Student> }) =>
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
    mutationFn: (id: string) => schoolService.deleteStudent(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Student removed successfully') },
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
        classTeacherId?: string
        classTeacherName?: string
      }
    }) => schoolService.enrollStudentAcademics(id, data),
    onSuccess: (_profile, vars) => {
      invalidateAll(qc)
      qc.invalidateQueries({ queryKey: schoolKeys.studentProfile(vars.id) })
      toast.success('Academic enrollment saved')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove, addTimeline, recordCommunication, enrollAcademics }
}

export function useStaff(params: ListParams & Scope = {}) {
  return useQuery({
    queryKey: schoolKeys.staff(params),
    queryFn: () => schoolService.getStaff(params),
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
      subject: string
      teacherId: string
      teacherName: string
    }) => schoolService.upsertClassSubject(data),
    onSuccess: () => { invalidate(); toast.success('Subject assigned') },
    onError: (e: Error) => toast.error(e.message),
  })
  const removeSubject = useMutation({
    mutationFn: (id: string) => schoolService.deleteClassSubject(id),
    onSuccess: () => { invalidate(); toast.success('Subject removed') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove, addSection, updateStaff, upsertSubject, removeSubject }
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

export function useParents(params: ListParams & Scope = {}) {
  return useQuery({
    queryKey: schoolKeys.parents(params),
    queryFn: () => schoolService.getParents(params),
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
    mutationFn: (id: string) => schoolService.deleteParent(id),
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
