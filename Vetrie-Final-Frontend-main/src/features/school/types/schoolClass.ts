export interface ClassSection {
  id: string
  name: string
  classTeacherId?: string
  classTeacherName?: string
  coordinatorId?: string
  coordinatorName?: string
  capacity?: number
}

export interface SchoolClass {
  id: string
  tenantId: string
  schoolId: string
  name: string
  gradeLabel: string
  academicYear: string
  sections: ClassSection[]
  status: 'active' | 'archived'
  createdAt: string
  updatedAt: string
}

/** Payload for creating a class — section ids are assigned by the API */
export type CreateSchoolClassInput = Omit<Partial<SchoolClass>, 'sections'> & {
  sections?: Array<Partial<ClassSection> & { name: string }>
}

export interface ClassCatalogEntry {
  classId: string
  sectionId: string
  class: string
  section: string
  academicYear: string
  classTeacherId?: string
  classTeacherName?: string
  coordinatorId?: string
  coordinatorName?: string
}

export interface ClassSubjectAssignment {
  id: string
  tenantId: string
  schoolId: string
  academicYear?: string
  classId: string
  sectionId: string
  className: string
  sectionName: string
  subjectId?: string
  subject: string
  teacherId: string
  teacherName: string
  coTeacherIds?: string[]
  coTeacherNames?: string[]
  createdAt: string
  updatedAt: string
}

export interface AcademicMappingSubjectOption {
  id: string
  name: string
  code?: string
  requirementType?: 'compulsory' | 'optional'
  divisionId?: string
  lessonsPerWeek?: number
}

export interface AcademicMappingSubjectsResponse {
  academicYears: Array<{ id: string; label: string; status: string }>
  classId?: string
  className?: string
  academicYear?: string
  divisionId?: string
  sections: Array<{
    id: string
    name: string
    classTeacherId?: string
    classTeacherName?: string
    coordinatorId?: string
    coordinatorName?: string
  }>
  subjects: AcademicMappingSubjectOption[]
}

export interface AcademicMappingTeacherOption {
  id: string
  employeeId: string
  name: string
  department: string
  designation: string
  teachingSubjects: string[]
  eligibleGrades: string[]
  eligibleSections: string[]
  classTeacherEligible: boolean
  coordinatorEligible: boolean
  lmsInstructorEligible: boolean
  substituteEligible: boolean
  academicYears: string[]
  campus?: string
  specialization: string
}

export interface AcademicMappingTeachersResponse {
  subject?: string
  roleFilter: string
  shortcutPath: string
  staff: AcademicMappingTeacherOption[]
}
