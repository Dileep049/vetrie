import { v4 as uuidv4 } from 'uuid'
import type { ClientSession } from 'mongoose'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { AcademicYearModel } from '../models/AcademicYear.js'
import { AttendanceModel } from '../models/Attendance.js'
import { ClassSubjectAssignmentModel } from '../models/ClassSubjectAssignment.js'
import { CourseModel } from '../models/Course.js'
import { DivisionModel } from '../models/Division.js'
import { GradebookMembershipModel } from '../models/GradebookMembership.js'
import { ResultModel } from '../models/Result.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { StaffModel } from '../models/Staff.js'
import { StudentModel } from '../models/Student.js'
import { StudentDataAccessPolicyModel } from '../models/StudentDataAccessPolicy.js'
import { StudentEnrollmentHistoryModel } from '../models/StudentEnrollmentHistory.js'
import { StudentSubjectEnrollmentModel } from '../models/StudentSubjectEnrollment.js'
import { SubjectModel } from '../models/Subject.js'
import { withTimestamps } from '../models/base.js'
import { cacheDelPattern } from '../config/redis.js'
import { logger } from '../config/logger.js'
import { runWithOptionalTransaction } from '../utils/dbTransaction.js'
import { AppError } from '../utils/response.js'
import { createStudentTimelineEvent } from './studentTimeline.service.js'

const CORE_OVERRIDE_ROLES = new Set(['admin', 'super_admin', 'principal'])

export function normalizeDash(value: unknown): string {
  return String(value ?? '')
    .replace(/[\u2013\u2014]/g, '-')
    .trim()
    .toLowerCase()
}

function actorLabel(req: AuthRequest): string {
  return req.user?.email || req.user?.sub || 'System'
}

export async function invalidateStudentSyncCaches() {
  await Promise.all([
    cacheDelPattern('cache:*/school/students*'),
    cacheDelPattern('cache:*/school/classes*'),
    cacheDelPattern('cache:*/class-subjects*'),
    cacheDelPattern('cache:*/academics/*'),
    cacheDelPattern('cache:*/attendance*'),
    cacheDelPattern('cache:*/results*'),
    cacheDelPattern('cache:*/exams*'),
    cacheDelPattern('cache:*/homework*'),
    cacheDelPattern('cache:*/assignments*'),
    cacheDelPattern('cache:*/school/stats*'),
  ])
}

export interface ResolvedClassTeacherInfo {
  configured: boolean
  classId?: string
  className?: string
  academicYear?: string
  divisionId?: string
  sectionId?: string
  sectionName?: string
  teacherId?: string
  teacherName?: string
  employeeId?: string
  avatarUrl?: string
  designation?: string
}

export async function resolveClassTeacher(
  scope: { tenantId?: string; schoolId?: string },
  params: { academicYear?: string; className?: string; sectionName?: string },
): Promise<ResolvedClassTeacherInfo> {
  const className = String(params.className ?? '').trim()
  const sectionName = String(params.sectionName ?? '').trim()
  if (!className || !sectionName) {
    return { configured: false }
  }

  const filter: Record<string, unknown> = { status: 'active' }
  if (scope.tenantId) filter.tenantId = scope.tenantId
  if (scope.schoolId) filter.schoolId = scope.schoolId

  const candidates = await SchoolClassModel.find(filter).sort({ order: 1, createdAt: -1 }).lean()
  const classNorm = className.toLowerCase()
  const yearNorm = normalizeDash(params.academicYear)

  const classMatches = candidates.filter((c) => {
    const g = String(c.gradeLabel || c.name || '').trim().toLowerCase()
    return g === classNorm
  })

  const matchedClass =
    (yearNorm
      ? classMatches.find((c) => normalizeDash(c.academicYear) === yearNorm)
      : undefined) ||
    classMatches[0]

  if (!matchedClass) {
    return { configured: false }
  }

  const secNorm = sectionName.toLowerCase()
  const section = (matchedClass.sections || []).find(
    (s) => String(s.name || '').trim().toLowerCase() === secNorm,
  )

  if (!section) {
    return {
      configured: false,
      classId: matchedClass.id,
      className: matchedClass.gradeLabel || matchedClass.name,
      academicYear: matchedClass.academicYear,
      divisionId: matchedClass.divisionId,
    }
  }

  const teacherId = section.classTeacherId ? String(section.classTeacherId) : undefined
  const teacherNameRaw = section.classTeacherName ? String(section.classTeacherName) : undefined
  if (!teacherId && !teacherNameRaw) {
    return {
      configured: false,
      classId: matchedClass.id,
      className: matchedClass.gradeLabel || matchedClass.name,
      academicYear: matchedClass.academicYear,
      divisionId: matchedClass.divisionId,
      sectionId: section.id,
      sectionName: section.name,
    }
  }

  const staff = teacherId
    ? await StaffModel.findOne({
        ...(scope.tenantId ? { tenantId: scope.tenantId } : {}),
        ...(scope.schoolId ? { schoolId: scope.schoolId } : {}),
        id: teacherId,
      })
        .select('id employeeId firstName lastName avatarUrl photographUrl designation')
        .lean()
    : null

  return {
    configured: true,
    classId: matchedClass.id,
    className: matchedClass.gradeLabel || matchedClass.name,
    academicYear: matchedClass.academicYear,
    divisionId: matchedClass.divisionId,
    sectionId: section.id,
    sectionName: section.name,
    teacherId: staff?.id || teacherId,
    teacherName: staff
      ? `${staff.firstName} ${staff.lastName}`.trim()
      : teacherNameRaw,
    employeeId: staff?.employeeId,
    avatarUrl: (staff as { avatarUrl?: string; photographUrl?: string } | null)?.avatarUrl ||
      (staff as { avatarUrl?: string; photographUrl?: string } | null)?.photographUrl,
    designation: staff?.designation,
  }
}

export async function getEnrollmentConfiguration(
  req: AuthRequest,
  studentId: string,
  query: Record<string, unknown> = {},
) {
  const tenantFilter = buildTenantFilter(req)
  const student = await StudentModel.findOne({ id: studentId, ...tenantFilter }).lean()
  if (!student) throw new AppError(404, 'Student not found')

  const scope = { tenantId: student.tenantId, schoolId: student.schoolId }

  const [yearsRaw, divisionsRaw, classesRaw, subjectsRaw, assignmentsRaw, policyDoc] =
    await Promise.all([
      AcademicYearModel.find(scope).sort({ isCurrent: -1, start: 1, label: 1 }).lean(),
      DivisionModel.find(scope).sort({ order: 1, name: 1 }).lean(),
      SchoolClassModel.find({ ...scope, status: 'active' }).sort({ order: 1, gradeLabel: 1 }).lean(),
      SubjectModel.find(scope).sort({ order: 1, name: 1 }).lean(),
      ClassSubjectAssignmentModel.find(scope).lean(),
      StudentDataAccessPolicyModel.findOne(scope).lean(),
    ])

  const selectedAcademicYear = String(
    query.academicYear ?? student.academicYear ?? yearsRaw.find((y) => y.isCurrent)?.label ?? yearsRaw[0]?.label ?? '',
  ).trim()

  const selectedYearNorm = normalizeDash(selectedAcademicYear)
  const selectedYearDoc = yearsRaw.find((y) => normalizeDash(y.label) === selectedYearNorm)

  // Classes matching selected academic year (fall back to all active classes if none year-scoped yet)
  const yearFilteredClasses = selectedAcademicYear
    ? classesRaw.filter(
        (c) =>
          (selectedYearDoc && c.academicYearId === selectedYearDoc.id) ||
          normalizeDash(c.academicYear) === selectedYearNorm,
      )
    : classesRaw
  const effectiveYearClasses = yearFilteredClasses.length > 0 ? yearFilteredClasses : classesRaw

  const divisionById = new Map(divisionsRaw.map((d) => [d.id, d]))

  // Programs derived dynamically from configured Divisions (preserving student's existing program if legacy)
  const programOptions = divisionsRaw.map((d) => ({
    id: d.id,
    name: d.name,
    code: d.code,
  }))
  if (
    student.program &&
    !programOptions.some((p) => p.name.toLowerCase() === student.program!.toLowerCase())
  ) {
    programOptions.push({ id: `legacy-${student.program}`, name: student.program, code: '' })
  }

  const requestedProgram = String(query.program ?? student.program ?? '').trim()
  const matchedDivision = programOptions.find(
    (p) => p.name.toLowerCase() === requestedProgram.toLowerCase(),
  )

  const programFilteredClasses =
    matchedDivision && !matchedDivision.id.startsWith('legacy-')
      ? effectiveYearClasses.filter(
          (c) => !c.divisionId || c.divisionId === matchedDivision.id,
        )
      : effectiveYearClasses
  const availableClasses = programFilteredClasses.length > 0 ? programFilteredClasses : effectiveYearClasses

  const selectedClassName = String(
    query.class ?? (query.academicYear || query.program ? '' : student.class) ?? '',
  ).trim()
  const selectedClassDoc = availableClasses.find(
    (c) => (c.gradeLabel || c.name).trim().toLowerCase() === selectedClassName.toLowerCase(),
  )

  const sectionOptions = (selectedClassDoc?.sections || []).map((s) => ({
    id: s.id,
    name: s.name,
    classTeacherId: s.classTeacherId,
    classTeacherName: s.classTeacherName,
    capacity: s.capacity,
  }))

  const selectedSectionName = String(
    query.section ?? (query.class ? '' : student.section) ?? sectionOptions[0]?.name ?? '',
  ).trim()
  const selectedSectionObj = sectionOptions.find(
    (s) => s.name.toLowerCase() === selectedSectionName.toLowerCase(),
  )

  const resolvedTeacher = await resolveClassTeacher(scope, {
    academicYear: selectedAcademicYear,
    className: selectedClassName,
    sectionName: selectedSectionName,
  })

  // Subjects configured for selected class / division
  const targetDivisionId = selectedClassDoc?.divisionId || matchedDivision?.id
  const matchedSubjects = subjectsRaw.filter((sub) => {
    if (selectedClassDoc) {
      if (Array.isArray(sub.gradeIds) && sub.gradeIds.length > 0) {
        return sub.gradeIds.includes(selectedClassDoc.id)
      }
      if (targetDivisionId && sub.divisionId) {
        return sub.divisionId === targetDivisionId
      }
      return true
    }
    if (targetDivisionId && sub.divisionId) {
      return sub.divisionId === targetDivisionId
    }
    return false
  })

  const sectionAssignments = assignmentsRaw.filter(
    (a) =>
      (selectedClassDoc && a.classId === selectedClassDoc.id) &&
      (selectedSectionObj ? a.sectionId === selectedSectionObj.id : a.sectionName.toLowerCase() === selectedSectionName.toLowerCase()),
  )
  const assignmentBySubject = new Map(
    sectionAssignments.map((a) => [a.subject.trim().toLowerCase(), a]),
  )

  const mapSubjectItem = (sub: (typeof subjectsRaw)[number], isCore: boolean) => {
    const assign = assignmentBySubject.get(sub.name.trim().toLowerCase())
    return {
      id: sub.id,
      code: sub.code,
      name: sub.name,
      category: isCore ? ('core' as const) : ('elective' as const),
      isMandatory: isCore,
      optionGroup: sub.optionGroup || '',
      syllabus: sub.syllabus || '',
      teacherId: assign?.teacherId,
      teacherName: assign?.teacherName,
    }
  }

  const coreSubjects = matchedSubjects
    .filter((s) => s.requirementType !== 'optional')
    .map((s) => mapSubjectItem(s, true))
  const electiveSubjects = matchedSubjects
    .filter((s) => s.requirementType === 'optional')
    .map((s) => mapSubjectItem(s, false))

  // Check historical marks / attendance counts per existing subject so UI can confirm before removing
  const currentSubjectList = [...new Set([...(student.subjects || []), ...(student.coreSubjects || []), ...(student.electiveSubjects || [])])]
  const [resultsCountRaw, attendanceCount] = await Promise.all([
    currentSubjectList.length > 0
      ? ResultModel.aggregate([
          { $match: { tenantId: student.tenantId, schoolId: student.schoolId, studentId: student.id } },
          { $group: { _id: '$subject', count: { $sum: 1 } } },
        ])
      : Promise.resolve([]),
    AttendanceModel.countDocuments({
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
    }),
  ])

  const resultsBySubject: Record<string, number> = {}
  for (const row of resultsCountRaw as Array<{ _id: string; count: number }>) {
    if (row._id) resultsBySubject[row._id] = row.count
  }

  const [activeEnrollments, history] = await Promise.all([
    StudentSubjectEnrollmentModel.find({
      ...scope,
      studentId: student.id,
      status: 'active',
    })
      .sort({ category: 1, subjectName: 1 })
      .lean(),
    StudentEnrollmentHistoryModel.find({
      ...scope,
      studentId: student.id,
    })
      .sort({ effectiveFrom: -1, createdAt: -1 })
      .lean(),
  ])

  const semesters = [
    ...new Set([
      ...(selectedYearDoc?.terms || []).map((t) => t.name).filter(Boolean),
      ...(student.semester ? [student.semester] : []),
    ]),
  ]
  if (semesters.length === 0) {
    semesters.push('Term 1', 'Term 2', 'Annual')
  }

  const programNames = [...new Set(programOptions.map((p) => p.name).filter(Boolean))]
  const impactedSubjects: Record<string, { marksCount: number; attendanceCount: number }> = {}
  for (const subName of currentSubjectList) {
    const marksCount = resultsBySubject[subName] ?? 0
    if (marksCount > 0 || attendanceCount > 0) {
      impactedSubjects[subName] = { marksCount, attendanceCount }
    }
  }

  return {
    studentId: student.id,
    academicYears: yearsRaw.map((y) => ({
      id: y.id,
      label: y.label,
      status: y.status,
      isCurrent: Boolean(y.isCurrent),
    })),
    programs: programNames,
    semesters,
    classes: availableClasses.map((c) => ({
      id: c.id,
      name: c.gradeLabel || c.name,
      gradeLabel: c.gradeLabel || c.name,
      academicYear: c.academicYear,
      divisionId: c.divisionId,
      divisionName: c.divisionId ? divisionById.get(c.divisionId)?.name : undefined,
      sections: (c.sections || []).map((s) => s.name),
    })),
    sections: sectionOptions,
    selected: {
      academicYear: selectedAcademicYear,
      program: selectedClassDoc?.divisionId
        ? divisionById.get(selectedClassDoc.divisionId)?.name || requestedProgram
        : requestedProgram,
      semester: student.semester || semesters[0] || '',
      className: selectedClassName,
      sectionName: selectedSectionName,
      batch: student.batch || '',
    },
    classTeacher: resolvedTeacher,
    coreSubjects,
    electiveSubjects,
    electiveRules: {
      min: policyDoc?.electiveMinDefault ?? 0,
      max: policyDoc?.electiveMaxDefault ?? Math.max(electiveSubjects.length, 4),
    },
    activeEnrollments: activeEnrollments.map((e) => ({
      id: e.id,
      subjectName: e.subjectName,
      category: e.category,
      status: e.status,
    })),
    impactedSubjects,
    enrollmentHistory: history,
    canConfigureClassTeacher: Boolean(req.user?.role && CORE_OVERRIDE_ROLES.has(req.user.role)),
    canOverrideCore: Boolean(req.user?.role && CORE_OVERRIDE_ROLES.has(req.user.role)),
  }
}

export async function synchronizeAcademicEnrollment(
  req: AuthRequest,
  studentId: string,
  body: Record<string, unknown>,
) {
  if (req.user?.role === 'student' || req.user?.role === 'parent') {
    throw new AppError(403, 'Not allowed to modify academic enrollment')
  }

  const tenantFilter = buildTenantFilter(req)
  const existing = await StudentModel.findOne({ id: studentId, ...tenantFilter }).lean()
  if (!existing) throw new AppError(404, 'Student not found')

  const scope = { tenantId: existing.tenantId, schoolId: existing.schoolId }
  const className = String(body.class ?? existing.class ?? '').trim()
  const sectionName = String(body.section ?? existing.section ?? '').trim()
  const academicYear = String(body.academicYear ?? existing.academicYear ?? '').trim()
  const program = body.program !== undefined ? String(body.program || '').trim() || undefined : existing.program
  const semester = body.semester !== undefined ? String(body.semester || '').trim() || undefined : existing.semester
  const batch = body.batch !== undefined ? String(body.batch || '').trim() || undefined : existing.batch
  const authorizedCoreException =
    Boolean(body.overrideCore || body.authorizedCoreException) &&
    Boolean(req.user?.role && CORE_OVERRIDE_ROLES.has(req.user.role))

  if (!className || !sectionName) {
    throw new AppError(400, 'Allocated class and section are required')
  }

  const [clsCandidates, subjectsRaw, assignmentsRaw, policyDoc] = await Promise.all([
    SchoolClassModel.find({ ...scope, status: 'active' }).lean(),
    SubjectModel.find(scope).lean(),
    ClassSubjectAssignmentModel.find(scope).lean(),
    StudentDataAccessPolicyModel.findOne(scope).lean(),
  ])

  const clsMatches = clsCandidates.filter(
    (c) => (c.gradeLabel || c.name).trim().toLowerCase() === className.toLowerCase(),
  )
  const matchedClass =
    (academicYear
      ? clsMatches.find((c) => normalizeDash(c.academicYear) === normalizeDash(academicYear))
      : undefined) || clsMatches[0]

  const matchedSection = matchedClass?.sections?.find(
    (s) => s.name.trim().toLowerCase() === sectionName.toLowerCase(),
  )

  // If SchoolClass exists and explicitly defines sections, prevent invalid combinations when creating/changing section
  if (matchedClass && matchedClass.sections?.length > 0 && !matchedSection) {
    throw new AppError(
      400,
      `Section "${sectionName}" is not configured for Class "${matchedClass.gradeLabel || matchedClass.name}"`,
    )
  }

  // Always auto-resolve class teacher from Class Setup! Never trust manual override over configured Class Teacher.
  const resolvedTeacher = await resolveClassTeacher(scope, {
    academicYear: academicYear || matchedClass?.academicYear,
    className,
    sectionName,
  })

  const normalizeList = (v: unknown) =>
    Array.isArray(v) ? [...new Set(v.map((x) => String(x || '').trim()).filter(Boolean))] : []

  let coreSubjects =
    body.coreSubjects !== undefined ? normalizeList(body.coreSubjects) : [...(existing.coreSubjects || [])]
  const electiveSubjects =
    body.electiveSubjects !== undefined ? normalizeList(body.electiveSubjects) : [...(existing.electiveSubjects || [])]

  // Curriculum validation if subjects are configured for this class
  const configuredSubjects = matchedClass
    ? subjectsRaw.filter((sub) =>
        Array.isArray(sub.gradeIds) && sub.gradeIds.length > 0
          ? sub.gradeIds.includes(matchedClass.id)
          : matchedClass.divisionId
            ? sub.divisionId === matchedClass.divisionId
            : false,
      )
    : []

  const configuredCoreNames = configuredSubjects
    .filter((s) => s.requirementType !== 'optional')
    .map((s) => s.name)
  const configuredElectiveNames = configuredSubjects
    .filter((s) => s.requirementType === 'optional')
    .map((s) => s.name)

  if (configuredCoreNames.length > 0 && !authorizedCoreException) {
    if (body.coreSubjects !== undefined) {
      const missingCore = configuredCoreNames.filter((reqCore) => !coreSubjects.includes(reqCore))
      if (missingCore.length > 0) {
        throw new AppError(
          400,
          `Compulsory core subject(s) cannot be removed without authorized override: ${missingCore.join(', ')}`,
        )
      }
    } else {
      for (const reqCore of configuredCoreNames) {
        if (!coreSubjects.includes(reqCore)) coreSubjects.push(reqCore)
      }
    }
  }

  const overlap = coreSubjects.filter((s) => electiveSubjects.includes(s))
  if (overlap.length > 0) {
    throw new AppError(400, `Subjects cannot appear under both Core and Elective: ${overlap.join(', ')}`)
  }

  if (configuredElectiveNames.length > 0) {
    const minE = policyDoc?.electiveMinDefault ?? 0
    const maxE = policyDoc?.electiveMaxDefault ?? configuredElectiveNames.length
    if (electiveSubjects.length < minE) {
      throw new AppError(400, `Select at least ${minE} elective subject(s)`)
    }
    if (electiveSubjects.length > maxE) {
      throw new AppError(400, `You can select at most ${maxE} elective subject(s)`)
    }
  }

  const subjects =
    body.subjects !== undefined
      ? normalizeList(body.subjects)
      : [...new Set([...coreSubjects, ...electiveSubjects])]

  const subjectByName = new Map(subjectsRaw.map((s) => [s.name.trim().toLowerCase(), s]))
  const assignmentBySubject = new Map(
    assignmentsRaw
      .filter(
        (a) =>
          (matchedClass && a.classId === matchedClass.id) &&
          (matchedSection ? a.sectionId === matchedSection.id : a.sectionName.toLowerCase() === sectionName.toLowerCase()),
      )
      .map((a) => [a.subject.trim().toLowerCase(), a]),
  )

  const classChanged =
    existing.class.trim().toLowerCase() !== className.toLowerCase() ||
    existing.section.trim().toLowerCase() !== sectionName.toLowerCase()
  const yearChanged =
    Boolean(academicYear) &&
    normalizeDash(existing.academicYear || '') !== '' &&
    normalizeDash(existing.academicYear) !== normalizeDash(academicYear)

  const effectiveYear = academicYear || matchedClass?.academicYear || `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`
  const now = new Date().toISOString()
  const actor = actorLabel(req)
  const studentFullName = `${existing.firstName} ${existing.lastName}`.trim()

  await runWithOptionalTransaction(async (session: ClientSession | undefined) => {
    // 1. Archive/transfer prior enrollment history snapshot if class/section/year changed
    if (classChanged || yearChanged) {
      await StudentEnrollmentHistoryModel.updateMany(
        { ...scope, studentId, status: 'active' },
        {
          $set: {
            status: yearChanged ? 'promoted' : 'transferred',
            effectiveTo: now,
            updatedAt: now,
          },
        },
        session ? { session } : undefined,
      )
    }

    const changeType = yearChanged
      ? 'promotion'
      : classChanged
        ? 'transfer'
        : (await StudentEnrollmentHistoryModel.countDocuments({ ...scope, studentId })) === 0
          ? 'initial'
          : 'update'

    if (changeType === 'initial' || classChanged || yearChanged) {
      await StudentEnrollmentHistoryModel.create(
        [
          withTimestamps({
            id: `seh-${uuidv4().slice(0, 8)}`,
            tenantId: existing.tenantId,
            schoolId: existing.schoolId,
            studentId,
            academicYear,
            program,
            semester,
            classId: matchedClass?.id,
            className,
            sectionId: matchedSection?.id,
            sectionName,
            batch,
            classTeacherId: resolvedTeacher.teacherId,
            classTeacherName: resolvedTeacher.teacherName,
            classTeacherEmployeeId: resolvedTeacher.employeeId,
            coreSubjects,
            electiveSubjects,
            subjects,
            status: 'active' as const,
            effectiveFrom: now,
            changeType: (body.changeType ? String(body.changeType) : changeType) as
              | 'initial'
              | 'update'
              | 'transfer'
              | 'promotion',
            reason: body.reason ? String(body.reason).trim() : undefined,
            changedBy: actor,
          }),
        ],
        session ? { session } : undefined,
      )
    } else {
      await StudentEnrollmentHistoryModel.updateOne(
        { ...scope, studentId, status: 'active' },
        {
          $set: {
            program,
            semester,
            batch,
            classTeacherId: resolvedTeacher.teacherId,
            classTeacherName: resolvedTeacher.teacherName,
            classTeacherEmployeeId: resolvedTeacher.employeeId,
            coreSubjects,
            electiveSubjects,
            subjects,
            updatedAt: now,
          },
        },
        session ? { session } : undefined,
      )
    }

    // 2. End active subject enrollments & archive gradebooks that no longer belong to current active offering
    const currentActiveEnrollments = await StudentSubjectEnrollmentModel.find({
      ...scope,
      studentId,
      status: 'active',
    })
      .session(session ?? null)
      .lean()

    const desiredSet = new Set(subjects.map((s) => s.toLowerCase()))
    for (const activeEnr of currentActiveEnrollments) {
      const sameOffering =
        normalizeDash(activeEnr.academicYear) === normalizeDash(effectiveYear) &&
        activeEnr.className.toLowerCase() === className.toLowerCase() &&
        activeEnr.sectionName.toLowerCase() === sectionName.toLowerCase() &&
        desiredSet.has(activeEnr.subjectName.toLowerCase())

      if (!sameOffering) {
        await StudentSubjectEnrollmentModel.updateOne(
          { id: activeEnr.id },
          {
            $set: {
              status: classChanged || yearChanged ? 'transferred' : 'ended',
              endedAt: now,
              endReason: yearChanged
                ? 'Academic year promotion'
                : classChanged
                  ? 'Class/section transfer'
                  : 'Subject removed from registration',
              endedBy: actor,
              updatedAt: now,
            },
          },
          session ? { session } : undefined,
        )
        await GradebookMembershipModel.updateOne(
          {
            ...scope,
            studentId,
            academicYear: activeEnr.academicYear,
            className: activeEnr.className,
            sectionName: activeEnr.sectionName,
            subjectName: activeEnr.subjectName,
          },
          { $set: { status: 'archived', archivedAt: now, updatedAt: now } },
          session ? { session } : undefined,
        )
      }
    }

    // 3. Upsert active subject enrollments + gradebook memberships for current subjects
    const electiveSet = new Set(electiveSubjects.map((s) => s.toLowerCase()))
    for (const subName of subjects) {
      const subDoc = subjectByName.get(subName.toLowerCase())
      const assignDoc = assignmentBySubject.get(subName.toLowerCase())
      const category = electiveSet.has(subName.toLowerCase()) ? 'elective' : 'core'

      const existingActive = currentActiveEnrollments.find(
        (e) =>
          normalizeDash(e.academicYear) === normalizeDash(effectiveYear) &&
          e.className.toLowerCase() === className.toLowerCase() &&
          e.sectionName.toLowerCase() === sectionName.toLowerCase() &&
          e.subjectName.toLowerCase() === subName.toLowerCase(),
      )

      let enrollmentId = existingActive?.id
      if (!existingActive) {
        enrollmentId = `sse-${uuidv4().slice(0, 8)}`
        await StudentSubjectEnrollmentModel.create(
          [
            withTimestamps({
              id: enrollmentId,
              tenantId: existing.tenantId,
              schoolId: existing.schoolId,
              studentId,
              academicYearId: matchedClass?.academicYearId,
              academicYear: effectiveYear,
              program,
              classId: matchedClass?.id,
              className,
              sectionId: matchedSection?.id,
              sectionName,
              subjectId: subDoc?.id,
              subjectName: subDoc?.name || subName,
              subjectCode: subDoc?.code,
              category,
              status: 'active' as const,
              enrolledAt: now,
              enrolledBy: actor,
            }),
          ],
          session ? { session } : undefined,
        )
      } else if (existingActive.category !== category) {
        await StudentSubjectEnrollmentModel.updateOne(
          { id: existingActive.id },
          { $set: { category, updatedAt: now } },
          session ? { session } : undefined,
        )
      }

      // Prevent duplicate Gradebook membership via composite upsert
      await GradebookMembershipModel.findOneAndUpdate(
        {
          schoolId: existing.schoolId,
          studentId,
          academicYear: effectiveYear,
          className,
          sectionName,
          subjectName: subDoc?.name || subName,
        },
        {
          $set: {
            tenantId: existing.tenantId,
            schoolId: existing.schoolId,
            studentId,
            studentName: studentFullName,
            admissionNumber: existing.admissionNumber,
            rollNumber: existing.rollNumber,
            academicYear: effectiveYear,
            classId: matchedClass?.id,
            className,
            sectionId: matchedSection?.id,
            sectionName,
            subjectId: subDoc?.id,
            subjectName: subDoc?.name || subName,
            subjectCode: subDoc?.code,
            teacherId: assignDoc?.teacherId,
            teacherName: assignDoc?.teacherName,
            category,
            status: 'active',
            enrollmentId,
            archivedAt: undefined,
            updatedAt: now,
          },
          $setOnInsert: {
            id: `gbm-${uuidv4().slice(0, 8)}`,
            joinedAt: now,
            createdAt: now,
          },
        },
        { upsert: true, new: true, session: session ?? undefined },
      )
    }

    // 4. Sync Student single-source cache (classTeacher auto-resolved or cleared if unassigned)
    await StudentModel.updateOne(
      { id: studentId, ...tenantFilter },
      {
        $set: {
          class: className,
          section: sectionName,
          academicYear: academicYear || existing.academicYear,
          program,
          semester,
          batch,
          coreSubjects,
          electiveSubjects,
          subjects,
          classTeacherId: resolvedTeacher.teacherId,
          classTeacherName: resolvedTeacher.teacherName,
          updatedAt: now,
        },
        ...(resolvedTeacher.teacherId
          ? {}
          : { $unset: { classTeacherId: '', classTeacherName: '' } }),
      },
      session ? { session } : undefined,
    )

    // 5. Sync LMS Course enrollments for this student within the school
    await CourseModel.updateMany(
      { ...scope, enrolledStudentIds: studentId },
      { $pull: { enrolledStudentIds: studentId }, $set: { updatedAt: now } },
      session ? { session } : undefined,
    )
    if (subjects.length > 0) {
      await CourseModel.updateMany(
        {
          ...scope,
          class: className,
          $or: [{ section: sectionName }, { section: '' }, { section: { $exists: false } }],
          subject: { $in: subjects },
        },
        { $addToSet: { enrolledStudentIds: studentId }, $set: { updatedAt: now } },
        session ? { session } : undefined,
      )
    }
  })

  await createStudentTimelineEvent({
    tenantId: existing.tenantId,
    schoolId: existing.schoolId,
    studentId,
    type: yearChanged ? 'academic_progress' : 'enrollment',
    title: yearChanged
      ? `Promoted to ${academicYear} · Class ${className}-${sectionName}`
      : classChanged
        ? `Transferred to Class ${className}-${sectionName}`
        : 'Academic enrollment & subjects updated',
    description: [
      `Class ${className}-${sectionName}`,
      resolvedTeacher.teacherName ? `Class Teacher: ${resolvedTeacher.teacherName}` : 'Class Teacher Not Assigned',
      subjects.length ? `Subjects (${subjects.length}): ${subjects.join(', ')}` : null,
    ]
      .filter(Boolean)
      .join(' · '),
    occurredAt: now,
    recordedBy: actor,
    metadata: {
      program,
      academicYear: effectiveYear,
      semester,
      class: className,
      section: sectionName,
      batch,
      coreSubjects,
      electiveSubjects,
      subjects,
      classTeacherId: resolvedTeacher.teacherId,
      classTeacherName: resolvedTeacher.teacherName,
      previousClass: existing.class,
      previousSection: existing.section,
      previousAcademicYear: existing.academicYear,
    },
  })

  await invalidateStudentSyncCaches()
}

export async function getSubjectRoster(req: AuthRequest, query: Record<string, unknown> = {}) {
  const tenantFilter = buildTenantFilter(req)
  const filter: Record<string, unknown> = { ...tenantFilter, status: 'active' }
  if (query.academicYear) filter.academicYear = String(query.academicYear)
  if (query.class) filter.className = String(query.class)
  if (query.section) filter.sectionName = String(query.section)
  if (query.subject) filter.subjectName = String(query.subject)
  if (query.subjectId) filter.subjectId = String(query.subjectId)
  if (query.teacherId) filter.teacherId = String(query.teacherId)

  return GradebookMembershipModel.find(filter).sort({ rollNumber: 1, studentName: 1 }).lean()
}

/**
 * Reconciles existing students' auto-linked Class Teachers, Subject Enrollments, and Gradebook Memberships
 * safely without overwriting historical grades or attendance.
 */
export async function reconcileStudentSynchronization(scope?: {
  tenantId?: string
  schoolId?: string
}) {
  const filter: Record<string, unknown> = { status: 'active' }
  if (scope?.tenantId) filter.tenantId = scope.tenantId
  if (scope?.schoolId) filter.schoolId = scope.schoolId

  const students = await StudentModel.find(filter).lean()
  const classes = await SchoolClassModel.find({ ...(scope?.tenantId ? { tenantId: scope.tenantId } : {}), ...(scope?.schoolId ? { schoolId: scope.schoolId } : {}), status: 'active' }).lean()
  const staffList = await StaffModel.find(scope?.tenantId ? { tenantId: scope.tenantId } : {}).select('id firstName lastName').lean()
  const staffMap = new Map(staffList.map((s) => [s.id, `${s.firstName} ${s.lastName}`.trim()]))

  const ambiguousRecords: Array<{ studentId: string; studentName: string; issue: string }> = []
  let teachersSynced = 0
  let membershipsBackfilled = 0
  const now = new Date().toISOString()

  for (const st of students) {
    const classMatches = classes.filter(
      (c) =>
        c.schoolId === st.schoolId &&
        (c.gradeLabel || c.name).trim().toLowerCase() === String(st.class || '').trim().toLowerCase(),
    )
    const matchedClass =
      (st.academicYear
        ? classMatches.find((c) => normalizeDash(c.academicYear) === normalizeDash(st.academicYear))
        : undefined) || classMatches[0]

    if (!matchedClass) {
      ambiguousRecords.push({
        studentId: st.id,
        studentName: `${st.firstName} ${st.lastName}`.trim(),
        issue: `Class "${st.class}-${st.section}" not found in active Class Setup`,
      })
      continue
    }

    const sec = (matchedClass.sections || []).find(
      (s) => s.name.trim().toLowerCase() === String(st.section || '').trim().toLowerCase(),
    )
    if (!sec) {
      ambiguousRecords.push({
        studentId: st.id,
        studentName: `${st.firstName} ${st.lastName}`.trim(),
        issue: `Section "${st.section}" not found under Class "${matchedClass.gradeLabel || matchedClass.name}"`,
      })
      continue
    }

    const expectedTeacherId = sec.classTeacherId || undefined
    const expectedTeacherName =
      (expectedTeacherId && staffMap.get(expectedTeacherId)) || sec.classTeacherName || undefined

    if (
      (expectedTeacherId && st.classTeacherId !== expectedTeacherId) ||
      (expectedTeacherName && st.classTeacherName !== expectedTeacherName)
    ) {
      await StudentModel.updateOne(
        { id: st.id },
        {
          $set: {
            classTeacherId: expectedTeacherId,
            classTeacherName: expectedTeacherName,
            updatedAt: now,
          },
        },
      )
      teachersSynced += 1
    }

    const subjects = [...new Set([...(st.coreSubjects || []), ...(st.electiveSubjects || []), ...(st.subjects || [])])]
    const effYear = st.academicYear || matchedClass.academicYear || `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`
    const electiveSet = new Set((st.electiveSubjects || []).map((s) => s.toLowerCase()))

    for (const subName of subjects) {
      const category = electiveSet.has(subName.toLowerCase()) ? 'elective' : 'core'
      const existsEnr = await StudentSubjectEnrollmentModel.findOne({
        schoolId: st.schoolId,
        studentId: st.id,
        academicYear: effYear,
        className: st.class,
        sectionName: st.section,
        subjectName: subName,
        status: 'active',
      })
        .select('id')
        .lean()

      let enrollmentId = existsEnr?.id
      if (!existsEnr) {
        enrollmentId = `sse-${uuidv4().slice(0, 8)}`
        await StudentSubjectEnrollmentModel.create(
          withTimestamps({
            id: enrollmentId,
            tenantId: st.tenantId,
            schoolId: st.schoolId,
            studentId: st.id,
            academicYearId: matchedClass.academicYearId,
            academicYear: effYear,
            program: st.program,
            classId: matchedClass.id,
            className: st.class,
            sectionId: sec.id,
            sectionName: st.section,
            subjectName: subName,
            category,
            status: 'active' as const,
            enrolledAt: st.enrollmentDate || now,
            enrolledBy: 'reconciliation',
          }),
        )
      }

      const existsGbm = await GradebookMembershipModel.findOne({
        schoolId: st.schoolId,
        studentId: st.id,
        academicYear: effYear,
        className: st.class,
        sectionName: st.section,
        subjectName: subName,
      })
        .select('id')
        .lean()

      if (!existsGbm) {
        await GradebookMembershipModel.create(
          withTimestamps({
            id: `gbm-${uuidv4().slice(0, 8)}`,
            tenantId: st.tenantId,
            schoolId: st.schoolId,
            studentId: st.id,
            studentName: `${st.firstName} ${st.lastName}`.trim(),
            admissionNumber: st.admissionNumber,
            rollNumber: st.rollNumber,
            academicYear: effYear,
            classId: matchedClass.id,
            className: st.class,
            sectionId: sec.id,
            sectionName: st.section,
            subjectName: subName,
            category,
            status: 'active' as const,
            enrollmentId,
            joinedAt: st.enrollmentDate || now,
          }),
        )
        membershipsBackfilled += 1
      }
    }
  }

  if (teachersSynced > 0 || membershipsBackfilled > 0) {
    logger.info('Student synchronization reconciliation completed', {
      studentsChecked: students.length,
      teachersSynced,
      membershipsBackfilled,
      ambiguousCount: ambiguousRecords.length,
    })
  }

  return {
    studentsChecked: students.length,
    teachersSynced,
    membershipsBackfilled,
    ambiguousRecords,
  }
}

export async function bulkPromoteStudents(
  req: AuthRequest,
  body: Record<string, unknown>,
) {
  if (!req.user?.role || !new Set(['admin', 'super_admin', 'principal', 'hod']).has(req.user.role)) {
    throw new AppError(403, 'Only authorized academic administrators can bulk promote students')
  }

  const tenantFilter = buildTenantFilter(req)
  const sourceClass = String(body.sourceClass || '').trim()
  const sourceSection = String(body.sourceSection || '').trim()
  const sourceAcademicYear = body.sourceAcademicYear ? String(body.sourceAcademicYear).trim() : ''
  const targetClass = String(body.targetClass || '').trim()
  const targetSection = String(body.targetSection || '').trim()
  const targetAcademicYear = String(body.targetAcademicYear || '').trim()
  const targetProgram = body.targetProgram ? String(body.targetProgram).trim() : undefined
  const reason = body.reason ? String(body.reason).trim() : 'Bulk academic promotion'
  const selectedIds = Array.isArray(body.studentIds)
    ? body.studentIds.map((x) => String(x || '').trim()).filter(Boolean)
    : []

  if (!targetClass || !targetSection || !targetAcademicYear) {
    throw new AppError(400, 'Target academic year, class, and section are required')
  }
  if (!sourceClass && selectedIds.length === 0) {
    throw new AppError(400, 'Source class or selected students are required')
  }

  const filter: Record<string, unknown> = { ...tenantFilter, status: 'active' }
  if (selectedIds.length > 0) {
    filter.id = { $in: selectedIds }
  } else {
    filter.class = sourceClass
    if (sourceSection) filter.section = sourceSection
    if (sourceAcademicYear) filter.academicYear = sourceAcademicYear
  }

  const students = await StudentModel.find(filter).lean()
  if (students.length === 0) {
    throw new AppError(404, 'No active students found matching the source criteria')
  }

  const errors: Array<{ studentId: string; name: string; error: string }> = []
  let promotedCount = 0

  for (const st of students) {
    try {
      await synchronizeAcademicEnrollment(req, st.id, {
        class: targetClass,
        section: targetSection,
        academicYear: targetAcademicYear,
        ...(targetProgram ? { program: targetProgram } : {}),
        changeType: 'promotion',
        reason,
      })
      promotedCount++
    } catch (err) {
      errors.push({
        studentId: st.id,
        name: `${st.firstName} ${st.lastName}`.trim(),
        error: err instanceof Error ? err.message : 'Promotion failed',
      })
    }
  }

  await invalidateStudentSyncCaches()
  return {
    totalMatched: students.length,
    promotedCount,
    failedCount: errors.length,
    errors,
    targetClass,
    targetSection,
    targetAcademicYear,
  }
}
