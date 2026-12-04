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
  classId: string
  sectionId: string
  className: string
  sectionName: string
  subject: string
  teacherId: string
  teacherName: string
  createdAt: string
  updatedAt: string
}
