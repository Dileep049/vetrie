import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { AcademicYearModel } from '../models/AcademicYear.js'
import { ClassSubjectAssignmentModel } from '../models/ClassSubjectAssignment.js'
import { GradebookMembershipModel } from '../models/GradebookMembership.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { StaffModel, type IStaff } from '../models/Staff.js'
import { StudentModel } from '../models/Student.js'
import { StudentSubjectEnrollmentModel } from '../models/StudentSubjectEnrollment.js'
import { SubjectModel } from '../models/Subject.js'
import { AppError } from '../utils/response.js'
import { normalizeDash } from './studentSynchronization.service.js'

export type StaffAssignmentRoleFilter =
  | 'subject_teacher'
  | 'class_teacher'
  | 'coordinator'
  | 'hod'
  | 'lms_instructor'
  | 'substitute'
  | 'cre'
  | 'tour_guide'
  | 'all'

function normText(v: unknown): string {
  return String(v ?? '').trim().toLowerCase()
}

function listMatches(list: string[] | undefined, value: string): boolean {
  if (!Array.isArray(list) || list.length === 0) return false
  const target = normText(value)
  return list.some((item) => normText(item) === target)
}

function matchGradeItem(eligibleGrades: string[] | undefined, className?: string, classId?: string): boolean {
  if (!Array.isArray(eligibleGrades) || eligibleGrades.length === 0) return true
  const targets = [className, classId]
    .map((v) => normText(v))
    .filter(Boolean)
  if (targets.length === 0) return true
  return eligibleGrades.some((g) => {
    const ng = normText(g)
    return targets.some((t) => ng === t || ng.replace(/^class\s+/, '') === t.replace(/^class\s+/, ''))
  })
}

function isStaffAcademic(staff: Pick<IStaff, 'staffCategory' | 'department' | 'designation'>): boolean {
  if (staff.staffCategory === 'academic') return true
  if (staff.staffCategory === 'non_academic') return false
  const dept = normText(staff.department)
  const des = normText(staff.designation)
  return (
    dept.includes('academ') ||
    des.includes('teacher') ||
    des.includes('faculty') ||
    des.includes('facilitator') ||
    des.includes('professor') ||
    des.includes('coordinator') ||
    des.includes('hod') ||
    des.includes('principal')
  )
}

export function isStaffCoordinatorEligible(staff: Pick<IStaff, 'coordinatorEligible' | 'academicRoles' | 'designation'>): boolean {
  if (staff.coordinatorEligible === true) return true
  if (staff.coordinatorEligible === false) return false
  const des = normText(staff.designation)
  const roles = (staff.academicRoles || []).map(normText)
  return (
    roles.some((r) => r.includes('coordinator') || r.includes('hod') || r.includes('head') || r.includes('principal')) ||
    des.includes('coordinator') ||
    des.includes('hod') ||
    des.includes('head') ||
    des.includes('vice principal')
  )
}

export function isStaffCreEligible(staff: Pick<IStaff, 'department' | 'designation' | 'academicRoles'>): boolean {
  const dept = normText(staff.department)
  const des = normText(staff.designation)
  const roles = (staff.academicRoles || []).map(normText)
  return (
    roles.some((r) => r.includes('cre') || r.includes('admission') || r.includes('counsell') || r.includes('crm')) ||
    des.includes('cre') ||
    des.includes('admission') ||
    des.includes('counsell') ||
    des.includes('crm') ||
    dept.includes('admission') ||
    dept.includes('admin')
  )
}

export async function getConfiguredSubjectsForScope(
  req: AuthRequest,
  query: {
    academicYear?: string
    classId?: string
    className?: string
    sectionId?: string
    sectionName?: string
  },
) {
  const tenantFilter = buildTenantFilter(req)
  const [years, classes, subjects] = await Promise.all([
    AcademicYearModel.find(tenantFilter).sort({ startDate: -1 }).lean(),
    SchoolClassModel.find({ ...tenantFilter, status: 'active' }).sort({ order: 1, gradeLabel: 1 }).lean(),
    SubjectModel.find(tenantFilter).sort({ order: 1, name: 1 }).lean(),
  ])

  const reqYear = query.academicYear ? String(query.academicYear).trim() : undefined
  const reqClassId = query.classId ? String(query.classId).trim() : undefined
  const reqClassName = query.className ? String(query.className).trim() : undefined

  const classCandidates = classes.filter((c) => {
    if (reqClassId) return c.id === reqClassId
    if (reqClassName) {
      return (
        normText(c.gradeLabel || c.name) === normText(reqClassName) ||
        normText(c.name) === normText(reqClassName)
      )
    }
    return true
  })

  const matchedClass =
    (reqYear
      ? classCandidates.find((c) => normalizeDash(c.academicYear) === normalizeDash(reqYear))
      : undefined) ||
    classCandidates[0]

  const matchedSubjects = matchedClass
    ? subjects.filter((s) => {
        if (Array.isArray(s.gradeIds) && s.gradeIds.length > 0) {
          return s.gradeIds.includes(matchedClass.id)
        }
        return matchedClass.divisionId ? s.divisionId === matchedClass.divisionId : true
      })
    : subjects

  const seenNames = new Set<string>()
  const uniqueSubjects = []
  for (const s of matchedSubjects) {
    const key = normText(s.name)
    if (!key || seenNames.has(key)) continue
    seenNames.add(key)
    uniqueSubjects.push({
      id: s.id,
      name: s.name,
      code: s.code,
      requirementType: s.requirementType || 'compulsory',
      divisionId: s.divisionId,
      lessonsPerWeek: s.lessonsPerWeek,
    })
  }

  return {
    academicYears: years.map((y) => ({ id: y.id, label: y.label, status: y.status })),
    classId: matchedClass?.id,
    className: matchedClass ? matchedClass.gradeLabel || matchedClass.name : reqClassName,
    academicYear: matchedClass?.academicYear || reqYear,
    divisionId: matchedClass?.divisionId,
    sections: (matchedClass?.sections || []).map((s) => ({
      id: s.id,
      name: s.name,
      classTeacherId: s.classTeacherId,
      classTeacherName: s.classTeacherName,
      coordinatorId: s.coordinatorId,
      coordinatorName: s.coordinatorName,
    })),
    subjects: uniqueSubjects,
  }
}

export async function getEligibleStaffForAssignment(
  req: AuthRequest,
  query: {
    subject?: string
    subjectId?: string
    classId?: string
    className?: string
    sectionId?: string
    sectionName?: string
    academicYear?: string
    campus?: string
    roleFilter?: StaffAssignmentRoleFilter
  },
) {
  const tenantFilter = buildTenantFilter(req)
  const roleFilter = (query.roleFilter || 'subject_teacher') as StaffAssignmentRoleFilter

  let subjectName = query.subject ? String(query.subject).trim() : ''
  if (!subjectName && query.subjectId) {
    const sDoc = await SubjectModel.findOne({ id: String(query.subjectId), ...tenantFilter }).select('name').lean()
    if (sDoc) subjectName = sDoc.name
  }

  let resolvedClassName = query.className ? String(query.className).trim() : undefined
  if (query.classId && !resolvedClassName) {
    const cDoc = await SchoolClassModel.findOne({ id: String(query.classId), ...tenantFilter })
      .select('name gradeLabel')
      .lean()
    if (cDoc) resolvedClassName = cDoc.gradeLabel || cDoc.name
  }

  const allActiveStaff = await StaffModel.find({ ...tenantFilter, status: 'active' })
    .sort({ firstName: 1, lastName: 1 })
    .lean()

  const mapped = allActiveStaff.filter((staff) => {
    // Academic year check if configured on staff
    if (
      query.academicYear &&
      Array.isArray(staff.academicYears) &&
      staff.academicYears.length > 0 &&
      !staff.academicYears.some((y) => normalizeDash(y) === normalizeDash(query.academicYear))
    ) {
      return false
    }

    // Campus check if configured on both
    if (query.campus && staff.campus && normText(staff.campus) !== normText(query.campus)) {
      return false
    }

    // Eligible grades / sections check if configured on staff
    if (!matchGradeItem(staff.eligibleGrades, resolvedClassName, query.classId)) {
      return false
    }
    if (
      query.sectionName &&
      Array.isArray(staff.eligibleSections) &&
      staff.eligibleSections.length > 0 &&
      !listMatches(staff.eligibleSections, query.sectionName)
    ) {
      return false
    }

    if (roleFilter === 'subject_teacher' || roleFilter === 'lms_instructor') {
      if (!isStaffAcademic(staff) && (!staff.teachingSubjects || staff.teachingSubjects.length === 0)) {
        return false
      }
      if (roleFilter === 'lms_instructor' && staff.lmsInstructorEligible === false) {
        return false
      }
      if (subjectName) {
        return listMatches(staff.teachingSubjects, subjectName)
      }
      return true
    }

    if (roleFilter === 'coordinator') {
      return isStaffCoordinatorEligible(staff)
    }

    if (roleFilter === 'class_teacher') {
      if (!isStaffAcademic(staff)) return false
      return staff.classTeacherEligible !== false
    }

    if (roleFilter === 'hod') {
      const roles = (staff.academicRoles || []).map(normText)
      const des = normText(staff.designation)
      return roles.some((r) => r.includes('hod') || r.includes('head')) || des.includes('hod') || des.includes('head')
    }

    if (roleFilter === 'substitute') {
      if (staff.substituteEligible === false) return false
      if (!isStaffAcademic(staff) && staff.substituteEligible !== true) return false
      if (subjectName) {
        return listMatches(staff.teachingSubjects, subjectName)
      }
      return true
    }

    if (roleFilter === 'cre') {
      return isStaffCreEligible(staff)
    }

    if (roleFilter === 'tour_guide') {
      return staff.status === 'active'
    }

    return true
  })

  return {
    subject: subjectName || undefined,
    roleFilter,
    shortcutPath: '/staff',
    staff: mapped.map((s) => ({
      id: s.id,
      employeeId: s.employeeId,
      name: `${s.firstName} ${s.lastName ?? ''}`.trim(),
      department: s.department,
      designation: s.designation,
      teachingSubjects: s.teachingSubjects || [],
      eligibleGrades: s.eligibleGrades || [],
      eligibleSections: s.eligibleSections || [],
      classTeacherEligible: s.classTeacherEligible !== false,
      coordinatorEligible: isStaffCoordinatorEligible(s),
      lmsInstructorEligible: s.lmsInstructorEligible !== false,
      substituteEligible: s.substituteEligible !== false,
      academicYears: s.academicYears || [],
      campus: s.campus,
      specialization:
        (s.teachingSubjects || []).length > 0
          ? (s.teachingSubjects || []).join(', ')
          : s.designation,
    })),
  }
}

export async function validateTeacherEligibility(
  tenantFilter: Record<string, unknown>,
  params: {
    teacherId: string
    subject?: string
    subjectId?: string
    classId?: string
    className?: string
    sectionName?: string
    academicYear?: string
    roleFilter: 'subject_teacher' | 'class_teacher' | 'coordinator' | 'lms_instructor'
  },
) {
  const staff = await StaffModel.findOne({ id: params.teacherId, ...tenantFilter }).lean()
  if (!staff) {
    throw new AppError(404, 'Selected staff member not found in this school')
  }
  if (staff.status !== 'active') {
    throw new AppError(400, `${staff.firstName} ${staff.lastName} is not active (${staff.status})`)
  }

  let subjectName = params.subject ? String(params.subject).trim() : ''
  if (!subjectName && params.subjectId) {
    const sDoc = await SubjectModel.findOne({ id: params.subjectId, ...tenantFilter }).select('name').lean()
    if (sDoc) subjectName = sDoc.name
  }

  if (
    params.academicYear &&
    Array.isArray(staff.academicYears) &&
    staff.academicYears.length > 0 &&
    !staff.academicYears.some((y) => normalizeDash(y) === normalizeDash(params.academicYear))
  ) {
    throw new AppError(400, `${staff.firstName} ${staff.lastName} is not eligible for academic year ${params.academicYear}`)
  }

  if (!matchGradeItem(staff.eligibleGrades, params.className, params.classId)) {
    throw new AppError(
      400,
      `${staff.firstName} ${staff.lastName} is not mapped as eligible for ${params.className || 'this grade'}`,
    )
  }

  if (
    params.sectionName &&
    Array.isArray(staff.eligibleSections) &&
    staff.eligibleSections.length > 0 &&
    !listMatches(staff.eligibleSections, params.sectionName)
  ) {
    throw new AppError(
      400,
      `${staff.firstName} ${staff.lastName} is not eligible for section ${params.sectionName}`,
    )
  }

  if (params.roleFilter === 'coordinator' && !isStaffCoordinatorEligible(staff)) {
    throw new AppError(
      400,
      `${staff.firstName} ${staff.lastName} is not configured as Coordinator-eligible in Staff Profile → Academic Assignments`,
    )
  }

  if (params.roleFilter === 'class_teacher' && staff.classTeacherEligible === false) {
    throw new AppError(
      400,
      `${staff.firstName} ${staff.lastName} is marked ineligible for Class Teacher assignment`,
    )
  }

  if (params.roleFilter === 'lms_instructor' && staff.lmsInstructorEligible === false) {
    throw new AppError(
      400,
      `${staff.firstName} ${staff.lastName} is marked ineligible for LMS Instructor assignment`,
    )
  }

  if ((params.roleFilter === 'subject_teacher' || params.roleFilter === 'lms_instructor') && subjectName) {
    if (!listMatches(staff.teachingSubjects, subjectName)) {
      throw new AppError(
        400,
        `${staff.firstName} ${staff.lastName} is not registered to teach "${subjectName}". Update Staff Profile → Academic Assignments first.`,
      )
    }
  }

  return staff
}

export async function getEnrolledStudentsForCourseScope(
  req: AuthRequest,
  query: {
    academicYear?: string
    classId?: string
    className?: string
    sectionId?: string
    sectionName?: string
    subject?: string
  },
) {
  const tenantFilter = buildTenantFilter(req)
  let className = query.className ? String(query.className).trim() : ''
  let sectionName = query.sectionName ? String(query.sectionName).trim() : ''
  const subject = query.subject ? String(query.subject).trim() : ''

  if (query.classId && (!className || !sectionName)) {
    const cls = await SchoolClassModel.findOne({ id: query.classId, ...tenantFilter }).lean()
    if (cls) {
      if (!className) className = cls.gradeLabel || cls.name
      if (query.sectionId && !sectionName) {
        sectionName = cls.sections.find((s) => s.id === query.sectionId)?.name || ''
      }
    }
  }

  if (!className || !sectionName) return []

  if (subject) {
    const gbFilter: Record<string, unknown> = {
      ...tenantFilter,
      className,
      sectionName,
      status: 'active',
    }
    const memberships = await GradebookMembershipModel.find(gbFilter).lean()
    const matchingMemberships = memberships.filter(
      (m) => normText(m.subjectName) === normText(subject),
    )
    if (matchingMemberships.length > 0) {
      const studentIds = [...new Set(matchingMemberships.map((m) => m.studentId))]
      const stDocs = await StudentModel.find({
        ...tenantFilter,
        id: { $in: studentIds },
        status: 'active',
      })
        .select('id studentCode admissionNumber rollNumber firstName lastName class section academicYear email')
        .lean()
      const byId = new Map(stDocs.map((s) => [s.id, s]))
      return studentIds
        .map((id) => byId.get(id))
        .filter((s): s is NonNullable<typeof s> => Boolean(s))
        .map((s) => ({
          id: s.id,
          name: `${s.firstName} ${s.lastName}`.trim(),
          studentCode: s.studentCode || s.admissionNumber,
          admissionNumber: s.admissionNumber,
          rollNumber: s.rollNumber,
          class: s.class,
          section: s.section,
          academicYear: s.academicYear,
        }))
    }

    const enrDocs = await StudentSubjectEnrollmentModel.find({
      ...tenantFilter,
      className,
      sectionName,
      status: 'active',
    }).lean()
    const matchingEnr = enrDocs.filter((e) => normText(e.subjectName) === normText(subject))
    if (matchingEnr.length > 0) {
      const studentIds = [...new Set(matchingEnr.map((m) => m.studentId))]
      const stDocs = await StudentModel.find({ ...tenantFilter, id: { $in: studentIds }, status: 'active' })
        .select('id studentCode admissionNumber rollNumber firstName lastName class section academicYear')
        .lean()
      return stDocs.map((s) => ({
        id: s.id,
        name: `${s.firstName} ${s.lastName}`.trim(),
        studentCode: s.studentCode || s.admissionNumber,
        admissionNumber: s.admissionNumber,
        rollNumber: s.rollNumber,
        class: s.class,
        section: s.section,
        academicYear: s.academicYear,
      }))
    }
  }

  // Fallback for core class-wide subjects when roster isn't explicitly populated per elective: active students in Class+Section matching subject
  const students = await StudentModel.find({
    ...tenantFilter,
    class: className,
    section: sectionName,
    status: 'active',
  })
    .select('id studentCode admissionNumber rollNumber firstName lastName class section academicYear subjects')
    .sort({ rollNumber: 1, firstName: 1 })
    .lean()

  const filtered = subject
    ? students.filter((s) => !s.subjects || s.subjects.length === 0 || listMatches(s.subjects, subject))
    : students

  return filtered.map((s) => ({
    id: s.id,
    name: `${s.firstName} ${s.lastName}`.trim(),
    studentCode: s.studentCode || s.admissionNumber,
    admissionNumber: s.admissionNumber,
    rollNumber: s.rollNumber,
    class: s.class,
    section: s.section,
    academicYear: s.academicYear,
  }))
}

export async function validateCourseAssignmentPayload(
  req: AuthRequest,
  body: Record<string, unknown>,
) {
  const tenantFilter = buildTenantFilter(req)
  const className = String(body.class || '').trim()
  const sectionName = String(body.section || '').trim()
  const subject = String(body.subject || '').trim()
  const teacherId = String(body.teacherId || '').trim()
  const academicYear = body.academicYear ? String(body.academicYear).trim() : undefined

  if (!className || !sectionName || !subject || !teacherId) {
    throw new AppError(400, 'Subject, class, section, and instructor are required')
  }

  // Verify Class & Section
  const classes = await SchoolClassModel.find({ ...tenantFilter, status: 'active' }).lean()
  const classMatches = classes.filter(
    (c) => normText(c.gradeLabel || c.name) === normText(className),
  )
  const matchedClass =
    (academicYear ? classMatches.find((c) => normalizeDash(c.academicYear) === normalizeDash(academicYear)) : undefined) ||
    classMatches[0]

  if (matchedClass && matchedClass.sections?.length > 0) {
    const secOk = matchedClass.sections.some((s) => normText(s.name) === normText(sectionName))
    if (!secOk) {
      throw new AppError(400, `Section "${sectionName}" does not exist under "${className}"`)
    }
  }

  // Verify Subject exists in curriculum when Subjects are configured
  const subjScope = await getConfiguredSubjectsForScope(req, {
    academicYear,
    classId: matchedClass?.id,
    className,
    sectionName,
  })
  const matchedSubject = subjScope.subjects.find((s) => normText(s.name) === normText(subject))
  if (subjScope.subjects.length > 0 && !matchedSubject) {
    throw new AppError(
      400,
      `Subject "${subject}" is not configured for ${className} in the Academic Curriculum`,
    )
  }

  // Verify Teacher Eligibility for this LMS Subject & Class
  const teacher = await validateTeacherEligibility(tenantFilter, {
    teacherId,
    subject: matchedSubject?.name || subject,
    subjectId: matchedSubject?.id,
    classId: matchedClass?.id,
    className,
    sectionName,
    academicYear,
    roleFilter: 'lms_instructor',
  })

  // Synchronize Enrolled Students for the LMS Course
  const enrolledStudents = await getEnrolledStudentsForCourseScope(req, {
    academicYear: academicYear || matchedClass?.academicYear,
    classId: matchedClass?.id,
    className,
    sectionName,
    subject: matchedSubject?.name || subject,
  })

  // Also ensure ClassSubjectAssignment awareness if configured (optional metadata)
  const existingCsa = await ClassSubjectAssignmentModel.findOne({
    ...tenantFilter,
    className,
    sectionName,
    subject: matchedSubject?.name || subject,
  })
    .select('id teacherId')
    .lean()

  return {
    academicYear: academicYear || matchedClass?.academicYear,
    classId: matchedClass?.id,
    sectionId: matchedClass?.sections.find((s) => normText(s.name) === normText(sectionName))?.id,
    subjectId: matchedSubject?.id,
    subject: matchedSubject?.name || subject,
    teacherId: teacher.id,
    teacherName: `${teacher.firstName} ${teacher.lastName}`.trim(),
    enrolledStudentIds: enrolledStudents.map((s) => s.id),
    assignmentLinked: Boolean(existingCsa),
  }
}
