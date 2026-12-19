import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { StudentModel } from '../models/Student.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { StudentTimelineEventModel } from '../models/StudentTimelineEvent.js'
import { ParentModel } from '../models/Parent.js'
import { AdmissionModel } from '../models/Admission.js'
import { TimetableModel } from '../models/Timetable.js'
import { TimetableVersionModel } from '../models/TimetableVersion.js'
import { ensureSchoolDefaultVersion } from './timetableMigration.service.js'
import { CourseModel } from '../models/Course.js'
import { AttendanceModel } from '../models/Attendance.js'
import { ResultModel } from '../models/Result.js'
import { FeePaymentModel } from '../models/FeePayment.js'
import { AppError, paginate, parseListQuery, sortItems } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { avatarService, invalidateAvatarCaches } from './avatar.service.js'
import { uploadService } from './upload.service.js'
import { createEntityService } from './base/entity.service.js'
import {
  createStudentTimelineEvent,
  normalizeTimelineType,
} from './studentTimeline.service.js'
import {
  assertStudentEmailUnique,
  ensureStudentUser,
  resolveStudentIdForUser,
  studentAuthService,
} from './studentAuth.service.js'
import { isValidEmail } from './mail.service.js'
import {
  canViewEmergencyHealth,
  canViewFullHealth,
  canManageHealth,
} from './studentHealth.service.js'

export { createStudentTimelineEvent } from './studentTimeline.service.js'

const SENSITIVE_ROLES = new Set(['admin', 'principal', 'hr', 'super_admin', 'hod'])
const AVATAR_ADMIN_ROLES = new Set(['admin', 'principal', 'super_admin'])

function canViewSensitive(req: AuthRequest): boolean {
  const role = req.user?.role
  return Boolean(role && SENSITIVE_ROLES.has(role))
}

function actorLabel(req: AuthRequest) {
  return req.user?.email || req.user?.sub || 'System'
}

export function mapAdmissionDocumentsToStudent(
  documentsReceived?: Record<string, unknown>,
): Record<string, { status: string; receivedAt?: string }> | undefined {
  if (!documentsReceived || typeof documentsReceived !== 'object') return undefined

  const mapEntry = (val: unknown) => {
    if (val === true || val === 'received') {
      return { status: 'received', receivedAt: new Date().toISOString() }
    }
    if (val === 'verified') {
      return { status: 'verified', receivedAt: new Date().toISOString() }
    }
    if (val === false || val === 'pending') {
      return { status: 'pending' }
    }
    return undefined
  }

  const mapped: Record<string, { status: string; receivedAt?: string }> = {}
  const keys = [
    'photograph',
    'academicRecords',
    'transferCertificate',
    'identityProof',
    'addressProof',
    'birthCertificate',
  ] as const

  for (const key of keys) {
    const entry = mapEntry(documentsReceived[key])
    if (entry) mapped[key] = entry
  }

  return Object.keys(mapped).length ? mapped : undefined
}

function redactSensitive<T extends Record<string, unknown>>(student: T, allow: boolean): T {
  if (allow) return student
  const next = { ...student }
  delete next.medicalNotes
  delete next.allergies
  delete next.medications
  delete next.specialNeeds
  delete next.biometricRef
  delete next.aadhaarNumber
  delete next.bloodGroup
  delete next.health
  return next
}

async function invalidateCaches() {
  await Promise.all([
    cacheDelPattern('cache:*/school/students*'),
    cacheDelPattern('cache:*/school/stats*'),
  ])
}

function normalizeStudentEmail(data: Record<string, unknown>) {
  const email = String(data.email || '').trim().toLowerCase()
  if (!email || !isValidEmail(email)) {
    throw new AppError(400, 'A valid student email is required')
  }
  return { ...data, email }
}

async function recordStatusTimelineEvent(
  student: { tenantId: string; schoolId: string; id: string; class?: string; section?: string },
  type: 'transfer' | 'withdrawal',
  occurredAt: string,
  recordedBy: string,
) {
  const title = type === 'transfer' ? 'Student transferred' : 'Student withdrawn'
  const description = type === 'transfer'
    ? `Transferred from Class ${student.class || '—'}-${student.section || '—'}`
    : 'Student record marked as withdrawn'

  await createStudentTimelineEvent({
    tenantId: student.tenantId,
    schoolId: student.schoolId,
    studentId: student.id,
    type,
    title,
    description,
    occurredAt,
    recordedBy,
  })
}

const base = createEntityService({
  model: StudentModel,
  resource: 'students',
  searchKeys: ['firstName', 'lastName', 'rollNumber', 'email', 'admissionNumber', 'studentCode'],
  beforeCreate: (data) => ({
    ...normalizeStudentEmail(data),
    studentCode: data.studentCode || data.admissionNumber || undefined,
    status: data.status || 'active',
  }),
  beforeUpdate: (data, req) => {
    if (canViewSensitive(req)) return data
    const next = { ...data }
    delete next.medicalNotes
    delete next.allergies
    delete next.medications
    delete next.specialNeeds
    delete next.biometricRef
    delete next.aadhaarNumber
    return next
  },
})

export const studentService = {
  ...base,

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const { page, limit, search, sortBy, sortOrder, status, extra } = parseListQuery(query)
    const tenantFilter = buildTenantFilter(req)
    if (req.user?.role !== 'super_admin' && !tenantFilter.tenantId) {
      throw new AppError(403, 'Tenant scope required')
    }

    const filter: Record<string, unknown> = { ...tenantFilter }
    if (status) filter.status = status
    if (extra.class) filter.class = extra.class
    if (extra.section) filter.section = extra.section
    if (extra.gender) filter.gender = extra.gender

    let items = (await StudentModel.find(filter).lean()) as unknown as Record<string, unknown>[]

    if (extra.enrollmentDate) {
      const targetDate = extra.enrollmentDate.slice(0, 10)
      items = items.filter((st) => String(st.enrollmentDate ?? '').slice(0, 10) === targetDate)
    }

    if (search) {
      const q = search.toLowerCase()
      const searchBy = typeof query.searchBy === 'string' ? query.searchBy : 'all'
      items = items.filter((st) => {
        const fullName = `${String(st.firstName ?? '')} ${String(st.lastName ?? '')}`.trim().toLowerCase()
        const matches = (val: unknown) => val != null && String(val).toLowerCase().includes(q)
        switch (searchBy) {
          case 'studentName':
            return fullName.includes(q)
          case 'studentCode':
            return matches(st.studentCode)
          case 'admissionNumber':
            return matches(st.admissionNumber)
          case 'rollNumber':
            return matches(st.rollNumber)
          case 'class':
            return matches(st.class)
          case 'section':
            return matches(st.section)
          case 'parentName':
            return matches(st.parentName) || matches(st.guardianName)
          case 'phone':
            return matches(st.phone) || matches(st.guardianPhone)
          case 'email':
            return matches(st.email)
          case 'gender':
            return String(st.gender ?? '').toLowerCase() === q
          case 'enrollmentDate':
            return String(st.enrollmentDate ?? '').slice(0, 10) === q
          case 'status':
            return matches(st.status)
          default:
            return (
              fullName.includes(q) ||
              matches(st.studentCode) ||
              matches(st.admissionNumber) ||
              matches(st.rollNumber) ||
              matches(st.class) ||
              matches(st.section) ||
              matches(st.parentName) ||
              matches(st.guardianName) ||
              matches(st.phone) ||
              matches(st.guardianPhone) ||
              matches(st.email) ||
              matches(st.gender) ||
              String(st.enrollmentDate ?? '').slice(0, 10).includes(q) ||
              matches(st.status)
            )
        }
      })
    }

    items = sortItems(items, sortBy, sortOrder as 'asc' | 'desc')
    const paged = paginate(items, page, limit)
    const enriched = await avatarService.enrichStudentsWithAvatarUrl(paged.data)
    return { ...paged, data: enriched }
  },

  async getFilterOptions(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const [students, schoolClasses] = await Promise.all([
      StudentModel.find(tenantFilter).select('class section status gender').lean(),
      SchoolClassModel.find(tenantFilter).select('name gradeLabel sections').lean(),
    ])

    const classSet = new Set<string>()
    const sectionSet = new Set<string>()
    const statusSet = new Set<string>()
    const genderSet = new Set<string>()
    const classSectionsMap = new Map<string, Set<string>>()

    const addClassSection = (clsRaw: string, secRaw?: string) => {
      const cls = clsRaw.trim()
      if (!cls) return
      classSet.add(cls)
      if (!classSectionsMap.has(cls)) classSectionsMap.set(cls, new Set())
      const sec = (secRaw ?? '').trim()
      if (sec) {
        sectionSet.add(sec)
        classSectionsMap.get(cls)!.add(sec)
      }
    }

    for (const c of schoolClasses) {
      const label = (c.gradeLabel || c.name || '').trim()
      if (!label) continue
      if (Array.isArray(c.sections) && c.sections.length > 0) {
        for (const s of c.sections) addClassSection(label, s.name)
      } else {
        addClassSection(label)
      }
    }

    for (const st of students) {
      addClassSection(st.class || '', st.section || '')
      if (st.status) statusSet.add(st.status)
      if (st.gender) genderSet.add(st.gender)
    }

    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
    const classes = [...classSet].sort(collator.compare)
    const sections = [...sectionSet].sort(collator.compare)
    const classSections: Record<string, string[]> = {}
    for (const [k, set] of classSectionsMap.entries()) {
      classSections[k] = [...set].sort(collator.compare)
    }

    return {
      classes,
      sections,
      classSections,
      statuses: [...statusSet].sort(),
      genders: [...genderSet].sort(),
    }
  },

  async getById(req: AuthRequest, id: string): ReturnType<typeof base.getById> {
    const doc = await base.getById(req, id)
    return (await avatarService.enrichStudentWithAvatarUrl(
      doc as unknown as Record<string, unknown>,
    )) as unknown as Awaited<ReturnType<typeof base.getById>>
  },

  async create(req: AuthRequest, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const normalized: Record<string, unknown> = { ...normalizeStudentEmail(body) }
    if (normalized.avatarUrl && !normalized.photographUrl) {
      normalized.photographUrl = normalized.avatarUrl
    } else if (normalized.photographUrl && !normalized.avatarUrl) {
      normalized.avatarUrl = normalized.photographUrl
    }
    await assertStudentEmailUnique(
      String(tenantFilter.tenantId || body.tenantId),
      String(tenantFilter.schoolId || body.schoolId),
      String(normalized.email),
    )

    const created = await base.create(req, normalized)
    const student = created as {
      id: string
      tenantId: string
      schoolId: string
      class?: string
      section?: string
      enrollmentDate?: string
      admissionId?: string
      email?: string
      firstName: string
      lastName: string
    }

    await ensureStudentUser(student)

    if (!student.admissionId) {
      await createStudentTimelineEvent({
        tenantId: student.tenantId,
        schoolId: student.schoolId,
        studentId: student.id,
        type: 'enrollment',
        title: 'Student enrolled',
        description: `Class ${student.class || '—'}-${student.section || '—'}`,
        occurredAt: student.enrollmentDate || new Date().toISOString(),
        recordedBy: actorLabel(req),
      })
    }

    await invalidateCaches()
    return created
  },

  async update(
    req: AuthRequest,
    id: string,
    body: Record<string, unknown>,
  ): ReturnType<typeof base.update> {
    const tenantFilter = buildTenantFilter(req)
    const existing = await StudentModel.findOne({ id, ...tenantFilter }).lean()
    if (!existing) throw new AppError(404, 'Student not found')

    const nextBody: Record<string, unknown> =
      body.email !== undefined ? normalizeStudentEmail({ ...body }) : { ...body }

    const role = req.user?.role || ''
    const hasUploadedImage = nextBody.imageBase64 !== undefined || nextBody.data !== undefined
    if (nextBody.avatarUrl !== undefined || hasUploadedImage) {
      if (!AVATAR_ADMIN_ROLES.has(role)) {
        throw new AppError(403, 'Only admin, super_admin, or principal can update student avatar')
      }
    }

    if (hasUploadedImage) {
      const { url } = await uploadService.saveStudentPhoto(req, nextBody)
      nextBody.avatarUrl = url
      nextBody.photographUrl = url
      delete nextBody.imageBase64
      delete nextBody.data
    }

    const avatarFieldProvided =
      nextBody.avatarUrl !== undefined || nextBody.photographUrl !== undefined
    let removingAvatar = false
    let nextAvatarUrl: string | null = null

    if (avatarFieldProvided) {
      const candidate = nextBody.avatarUrl !== undefined ? nextBody.avatarUrl : nextBody.photographUrl
      if (candidate === null || candidate === '') {
        removingAvatar = true
        delete nextBody.avatarUrl
        delete nextBody.photographUrl
      } else if (typeof candidate === 'string' && candidate.trim()) {
        nextAvatarUrl = candidate.trim()
        nextBody.avatarUrl = nextAvatarUrl
        nextBody.photographUrl = nextAvatarUrl
      }
    }

    if (nextBody.email) {
      await assertStudentEmailUnique(
        String(existing.tenantId),
        String(existing.schoolId),
        String(nextBody.email),
        id,
      )
    }

    const updated = await base.update(req, id, nextBody)
    if (removingAvatar) {
      await StudentModel.updateOne(
        { id, ...tenantFilter },
        { $unset: { avatarUrl: '', photographUrl: '' } },
      )
    }

    const student = updated as typeof existing & {
      email?: string
      firstName: string
      lastName: string
      avatarUrl?: string
      photographUrl?: string
    }
    if (student.email) {
      await ensureStudentUser({
        id: student.id,
        tenantId: student.tenantId,
        schoolId: student.schoolId,
        email: student.email,
        firstName: student.firstName,
        lastName: student.lastName,
      })
    }

    if (removingAvatar) {
      const oldUrl = existing.avatarUrl || existing.photographUrl
      if (oldUrl) await uploadService.removeUploadFileByUrl(oldUrl)
      await avatarService.syncStudentAvatarToUser(existing as unknown as Record<string, unknown>, null)
    } else if (nextAvatarUrl) {
      const oldUrl = existing.avatarUrl || existing.photographUrl
      if (oldUrl && oldUrl !== nextAvatarUrl) {
        await uploadService.removeUploadFileByUrl(oldUrl)
      }
      await avatarService.syncStudentAvatarToUser(student as unknown as Record<string, unknown>, nextAvatarUrl)
    } else {
      await invalidateAvatarCaches()
    }

    const nextStatus = String(student.status || existing.status)
    const prevStatus = String(existing.status || '')

    if (nextStatus !== prevStatus) {
      const occurredAt = new Date().toISOString()
      const recordedBy = actorLabel(req)

      if (nextStatus === 'withdrawn') {
        await StudentModel.updateOne(
          { id, ...tenantFilter },
          { $set: { withdrawalDate: occurredAt.slice(0, 10), updatedAt: occurredAt } },
        )
        await recordStatusTimelineEvent(existing, 'withdrawal', occurredAt, recordedBy)
      }

      if (nextStatus === 'transferred') {
        await StudentModel.updateOne(
          { id, ...tenantFilter },
          { $set: { transferDate: occurredAt.slice(0, 10), updatedAt: occurredAt } },
        )
        await recordStatusTimelineEvent(existing, 'transfer', occurredAt, recordedBy)
      }

      if (nextStatus === 'dropped_out') {
        await StudentModel.updateOne(
          { id, ...tenantFilter },
          { $set: { dropoutDate: occurredAt.slice(0, 10), updatedAt: occurredAt } },
        )
      }

      if (nextStatus === 'graduated') {
        await StudentModel.updateOne(
          { id, ...tenantFilter },
          { $set: { graduationDate: occurredAt.slice(0, 10), updatedAt: occurredAt } },
        )
      }
    }

    await invalidateCaches()
    const latest = await StudentModel.findOne({ id, ...tenantFilter }).lean()
    return (await avatarService.enrichStudentWithAvatarUrl(
      (latest || updated) as unknown as Record<string, unknown>,
    )) as unknown as Awaited<ReturnType<typeof base.update>>
  },

  /**
   * Academic enrollment workflow: assign program/semester/subjects/electives/batch/section.
   * Updates the Student record so attendance (class+section roster) and results (studentId)
   * stay linked without a separate enrollment collection.
   */
  async enrollAcademics(req: AuthRequest, id: string, body: Record<string, unknown>) {
    if (req.user?.role === 'student') {
      throw new AppError(403, 'Students cannot change academic enrollment')
    }

    const tenantFilter = buildTenantFilter(req)
    const existing = await StudentModel.findOne({ id, ...tenantFilter }).lean()
    if (!existing) throw new AppError(404, 'Student not found')

    const className = String(body.class || existing.class || '').trim()
    const section = String(body.section || existing.section || '').trim()
    if (!className || !section) {
      throw new AppError(400, 'Class and section are required for academic enrollment')
    }

    const normalizeList = (value: unknown): string[] => {
      if (!Array.isArray(value)) return []
      return [...new Set(value.map((item) => String(item || '').trim()).filter(Boolean))]
    }

    const coreSubjects = body.coreSubjects !== undefined
      ? normalizeList(body.coreSubjects)
      : (existing.coreSubjects || [])
    const electiveSubjects = body.electiveSubjects !== undefined
      ? normalizeList(body.electiveSubjects)
      : (existing.electiveSubjects || [])
    const overlap = coreSubjects.filter((subject) => electiveSubjects.includes(subject))
    if (overlap.length) {
      throw new AppError(400, `Subjects cannot be both core and elective: ${overlap.join(', ')}`)
    }

    const subjects = body.subjects !== undefined
      ? normalizeList(body.subjects)
      : [...new Set([...coreSubjects, ...electiveSubjects])]

    const $set: Record<string, unknown> = {
      class: className,
      section,
      updatedAt: new Date().toISOString(),
    }

    if (body.program !== undefined) $set.program = String(body.program || '').trim() || undefined
    if (body.academicYear !== undefined) $set.academicYear = String(body.academicYear || '').trim() || undefined
    if (body.semester !== undefined) $set.semester = String(body.semester || '').trim() || undefined
    if (body.batch !== undefined) $set.batch = String(body.batch || '').trim() || undefined
    if (body.classTeacherId !== undefined) $set.classTeacherId = String(body.classTeacherId || '').trim() || undefined
    if (body.classTeacherName !== undefined) $set.classTeacherName = String(body.classTeacherName || '').trim() || undefined

    $set.coreSubjects = coreSubjects
    $set.electiveSubjects = electiveSubjects
    $set.subjects = subjects

    await StudentModel.updateOne({ id, ...tenantFilter }, { $set })

    const classChanged = className !== existing.class || section !== existing.section
    const descriptionParts = [
      `Program ${String($set.program || existing.program || '—')}`,
      `Class ${className}-${section}`,
      body.batch !== undefined ? `Batch ${String(body.batch || '—')}` : existing.batch ? `Batch ${existing.batch}` : null,
      body.semester !== undefined ? `Semester ${String(body.semester || '—')}` : existing.semester ? `Semester ${existing.semester}` : null,
      subjects.length ? `Subjects: ${subjects.join(', ')}` : null,
      electiveSubjects.length ? `Electives: ${electiveSubjects.join(', ')}` : null,
    ].filter(Boolean)

    await createStudentTimelineEvent({
      tenantId: existing.tenantId,
      schoolId: existing.schoolId,
      studentId: id,
      type: 'enrollment',
      title: classChanged ? 'Academic reallocation' : 'Academic enrollment updated',
      description: descriptionParts.join(' · '),
      occurredAt: new Date().toISOString(),
      recordedBy: actorLabel(req),
      metadata: {
        program: $set.program ?? existing.program,
        academicYear: $set.academicYear ?? existing.academicYear,
        semester: $set.semester ?? existing.semester,
        class: className,
        section,
        batch: $set.batch ?? existing.batch,
        coreSubjects,
        electiveSubjects,
        subjects,
        previousClass: existing.class,
        previousSection: existing.section,
      },
    })

    await invalidateCaches()
    return this.getProfile(req, id)
  },

  async getMyProfile(req: AuthRequest) {
    if (!req.user) throw new AppError(401, 'Authentication required')
    const studentId = await resolveStudentIdForUser(req.user)
    if (!studentId) throw new AppError(404, 'Student profile not linked to this account')
    return this.getProfile(req, studentId)
  },

  async getProfile(req: AuthRequest, id: string) {
    await studentAuthService.assertStudentProfileAccess(req, id)
    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({ id, ...tenantFilter }).lean()
    if (!student) throw new AppError(404, 'Student not found')

    const allowSensitive = canViewSensitive(req)
    const allowEmergencyHealth = canViewEmergencyHealth(req)
    let safeStudent = redactSensitive(student as unknown as Record<string, unknown>, allowSensitive)
    safeStudent = await avatarService.enrichStudentWithAvatarUrl(safeStudent)
    if (!allowSensitive && allowEmergencyHealth) {
      safeStudent = {
        ...safeStudent,
        bloodGroup: student.bloodGroup,
      }
    }

    if (student.schoolId) {
      await ensureSchoolDefaultVersion(student.tenantId || '', student.schoolId)
    }
    const activeVersions = await TimetableVersionModel.find({
      ...tenantFilter,
      status: { $in: ['active', 'published'] },
    })
      .select('id')
      .lean()
    const activeVersionIds = activeVersions.map((v) => v.id)

    const [parent, admission, timetable, courses, recentAttendance, results, feePayments, timeline] =
      await Promise.all([
        student.parentId
          ? ParentModel.findOne({ id: student.parentId, ...tenantFilter }).lean()
          : Promise.resolve(null),
        student.admissionId
          ? AdmissionModel.findOne({ id: student.admissionId, ...tenantFilter }).lean()
          : AdmissionModel.findOne({ enrolledStudentId: id, ...tenantFilter }).lean(),
        activeVersionIds.length > 0
          ? TimetableModel.find({
              ...tenantFilter,
              timetableVersionId: { $in: activeVersionIds },
              class: student.class,
              section: student.section,
            })
              .sort({ dayOfWeek: 1, period: 1 })
              .lean()
          : Promise.resolve([]),
        CourseModel.find({
          ...tenantFilter,
          class: student.class,
          section: student.section,
          status: { $ne: 'archived' },
        })
          .limit(20)
          .lean(),
        AttendanceModel.find({ studentId: id, ...tenantFilter })
          .sort({ date: -1 })
          .limit(15)
          .lean(),
        ResultModel.find({ studentId: id, status: 'published', ...tenantFilter })
          .sort({ createdAt: -1 })
          .limit(10)
          .lean(),
        FeePaymentModel.find({ studentId: id, ...tenantFilter }).sort({ createdAt: -1 }).limit(10).lean(),
        StudentTimelineEventModel.find({ studentId: id, ...tenantFilter })
          .sort({ occurredAt: -1 })
          .limit(100)
          .lean(),
      ])

    const facultyMap = new Map<string, { id: string; name: string; subjects: string[] }>()
    for (const slot of timetable) {
      if (!slot.teacherId && !slot.teacherName) continue
      const key = String(slot.teacherId || slot.teacherName)
      const existingFaculty = facultyMap.get(key) || {
        id: String(slot.teacherId || key),
        name: String(slot.teacherName || 'Teacher'),
        subjects: [] as string[],
      }
      if (slot.subject && !existingFaculty.subjects.includes(slot.subject)) {
        existingFaculty.subjects.push(slot.subject)
      }
      facultyMap.set(key, existingFaculty)
    }
    for (const course of courses) {
      if (!course.teacherId && !course.teacherName) continue
      const key = String(course.teacherId || course.teacherName)
      const existingFaculty = facultyMap.get(key) || {
        id: String(course.teacherId || key),
        name: String(course.teacherName || 'Teacher'),
        subjects: [] as string[],
      }
      if (course.subject && !existingFaculty.subjects.includes(course.subject)) {
        existingFaculty.subjects.push(course.subject)
      }
      facultyMap.set(key, existingFaculty)
    }

    const derivedSubjects = [
      ...new Set([
        ...(student.subjects || []),
        ...(student.coreSubjects || []),
        ...(student.electiveSubjects || []),
        ...timetable.map((t) => t.subject).filter(Boolean),
        ...courses.map((c) => c.subject).filter(Boolean),
      ]),
    ] as string[]

    return {
      student: safeStudent,
      canViewSensitive: allowSensitive,
      canViewEmergencyHealth: allowEmergencyHealth,
      canViewFullHealth: canViewFullHealth(req),
      canManageHealth: canManageHealth(req),
      parent: parent
        ? {
            id: parent.id,
            firstName: parent.firstName,
            lastName: parent.lastName,
            email: parent.email,
            phone: parent.phone,
            relation: parent.relation,
            occupation: parent.occupation,
          }
        : null,
      admission: admission
        ? {
            id: admission.id,
            enquiryNumber: (admission as { enquiryNumber?: string }).enquiryNumber,
            applyingForClass: admission.applyingForClass,
            preferredAcademicYear: (admission as { preferredAcademicYear?: string }).preferredAcademicYear,
            allocatedBatch: (admission as { allocatedBatch?: string }).allocatedBatch,
            enrollmentNumber: (admission as { enrollmentNumber?: string }).enrollmentNumber,
            status: admission.status,
          }
        : null,
      academics: {
        class: student.class,
        section: student.section,
        batch: student.batch || (admission as { allocatedBatch?: string } | null)?.allocatedBatch,
        program: student.program,
        academicYear: student.academicYear
          || (admission as { preferredAcademicYear?: string } | null)?.preferredAcademicYear,
        semester: student.semester,
        subjects: derivedSubjects,
        coreSubjects: student.coreSubjects || [],
        electiveSubjects: student.electiveSubjects || [],
        classTeacherId: student.classTeacherId,
        classTeacherName: student.classTeacherName,
        faculty: [...facultyMap.values()],
        timetable,
        courses: courses.map((c) => ({
          id: c.id,
          title: c.title,
          subject: c.subject,
          teacherName: c.teacherName,
          status: c.status,
        })),
      },
      recentAttendance,
      results: results.map((r) => ({
        id: r.id,
        examName: r.examTitle,
        subject: r.subject,
        marksObtained: r.marksObtained,
        maxMarks: r.maxMarks,
        grade: r.grade,
        createdAt: r.createdAt,
      })),
      feePayments: feePayments.map((f) => ({
        id: f.id,
        amount: f.paidAmount ?? f.amountPaid ?? f.totalAmount,
        status: f.status,
        paidOn: f.paidAt,
        createdAt: f.createdAt,
      })),
      admissionContactLog: Array.isArray((admission as { contactLog?: unknown[] } | null)?.contactLog)
        ? ((admission as { contactLog: Record<string, unknown>[] }).contactLog)
        : undefined,
      timeline,
    }
  },

  async updateDocuments(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    if (req.user?.role === 'student') {
      throw new AppError(403, 'Students cannot update documents')
    }
    await studentAuthService.assertStudentProfileAccess(req, studentId)
    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({ id: studentId, ...tenantFilter })
    if (!student) throw new AppError(404, 'Student not found')

    const allowedKeys = new Set([
      'photograph',
      'academicRecords',
      'transferCertificate',
      'identityProof',
      'addressProof',
      'birthCertificate',
    ])
    const allowedStatuses = new Set(['pending', 'received', 'verified'])
    const current = (student.documents || {}) as Record<string, { status?: string; url?: string; receivedAt?: string }>
    const next = { ...current }

    for (const [key, raw] of Object.entries(body)) {
      if (!allowedKeys.has(key) || !raw || typeof raw !== 'object') continue
      const entry = raw as Record<string, unknown>
      const status = String(entry.status || current[key]?.status || 'pending')
      if (!allowedStatuses.has(status)) {
        throw new AppError(400, `Invalid status for ${key}`)
      }
      const receivedAt = status !== 'pending'
        ? String(entry.receivedAt || current[key]?.receivedAt || new Date().toISOString())
        : undefined
      next[key] = {
        status,
        url: entry.url !== undefined ? String(entry.url || '') || undefined : current[key]?.url,
        receivedAt,
      }
    }

    student.documents = next
    student.updatedAt = new Date().toISOString()
    await student.save()
    await invalidateCaches()
    return this.getProfile(req, studentId)
  },

  async applyUploadedDocument(
    req: AuthRequest,
    studentId: string,
    documentType: string,
    url: string,
  ) {
    if (req.user?.role === 'student') {
      throw new AppError(403, 'Students cannot upload documents')
    }
    await studentAuthService.assertStudentProfileAccess(req, studentId)
    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({ id: studentId, ...tenantFilter })
    if (!student) throw new AppError(404, 'Student not found')

    const current = (student.documents || {}) as Record<string, { status?: string; url?: string; receivedAt?: string }>
    current[documentType] = {
      status: 'received',
      url,
      receivedAt: new Date().toISOString(),
    }
    student.documents = current
    student.updatedAt = new Date().toISOString()
    await student.save()
    await invalidateCaches()
    return { url, documentType }
  },

  async addTimelineEvent(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    if (req.user?.role === 'student') {
      throw new AppError(403, 'Students cannot add timeline events')
    }
    await studentAuthService.assertStudentProfileAccess(req, studentId)
    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({ id: studentId, ...tenantFilter }).lean()
    if (!student) throw new AppError(404, 'Student not found')

    const type = normalizeTimelineType(body.type)
    const title = String(body.title || '').trim()
    if (!title) throw new AppError(400, 'Timeline event title is required')

    let metadata = body.metadata && typeof body.metadata === 'object'
      ? (body.metadata as Record<string, unknown>)
      : undefined

    if (type === 'discipline') {
      if (!metadata) throw new AppError(400, 'Discipline incidents require metadata')
      const severity = String(metadata.severity || '')
      if (!['low', 'medium', 'high'].includes(severity)) {
        throw new AppError(400, 'Discipline severity must be low, medium, or high')
      }
      const category = String(metadata.category || '').trim()
      if (!category) throw new AppError(400, 'Discipline category is required')
      metadata = {
        severity,
        category,
        actionTaken: metadata.actionTaken ? String(metadata.actionTaken) : undefined,
        followUpDate: metadata.followUpDate ? String(metadata.followUpDate) : undefined,
      }
    }

    const event = await createStudentTimelineEvent({
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId,
      type,
      title,
      description: body.description ? String(body.description) : undefined,
      occurredAt: String(body.occurredAt || new Date().toISOString()),
      recordedBy: String(body.recordedBy || actorLabel(req)),
      metadata,
    })

    if (type === 'withdrawal') {
      await StudentModel.updateOne(
        { id: studentId, ...tenantFilter },
        { $set: { status: 'withdrawn', withdrawalDate: event.occurredAt.slice(0, 10), updatedAt: new Date().toISOString() } },
      )
    }
    if (type === 'transfer') {
      await StudentModel.updateOne(
        { id: studentId, ...tenantFilter },
        { $set: { status: 'transferred', transferDate: event.occurredAt.slice(0, 10), updatedAt: new Date().toISOString() } },
      )
    }
    if (type === 'dropout') {
      await StudentModel.updateOne(
        { id: studentId, ...tenantFilter },
        { $set: { status: 'dropped_out', dropoutDate: event.occurredAt.slice(0, 10), updatedAt: new Date().toISOString() } },
      )
    }
    if (type === 'graduation') {
      await StudentModel.updateOne(
        { id: studentId, ...tenantFilter },
        { $set: { status: 'graduated', graduationDate: event.occurredAt.slice(0, 10), updatedAt: new Date().toISOString() } },
      )
    }

    await invalidateCaches()
    return event
  },

  async recordCommunication(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    if (req.user?.role === 'student') {
      throw new AppError(403, 'Students cannot log communication')
    }
    await studentAuthService.assertStudentProfileAccess(req, studentId)
    const tenantFilter = buildTenantFilter(req)
    const doc = await StudentModel.findOne({ id: studentId, ...tenantFilter })
    if (!doc) throw new AppError(404, 'Student not found')

    const summary = String(body.summary || '').trim()
    if (!summary) throw new AppError(400, 'Communication summary is required')
    const channelRaw = String(body.channel || 'other')
    const channel = (['phone', 'email', 'sms', 'in_person', 'other'].includes(channelRaw)
      ? channelRaw
      : 'other') as 'phone' | 'email' | 'sms' | 'in_person' | 'other'

    const entry = {
      id: `com-${uuidv4().slice(0, 8)}`,
      date: String(body.date || new Date().toISOString()),
      channel,
      summary,
      recordedBy: String(body.recordedBy || actorLabel(req)),
    }

    const history = Array.isArray(doc.communicationHistory) ? [...doc.communicationHistory] : []
    history.unshift(entry)
    doc.communicationHistory = history.slice(0, 100)
    doc.updatedAt = new Date().toISOString()
    await doc.save()

    await this.addTimelineEvent(req, studentId, {
      type: 'communication',
      title: `Communication (${channel})`,
      description: summary,
      occurredAt: entry.date,
      recordedBy: entry.recordedBy,
    })

    await invalidateCaches()
    return redactSensitive(doc.toObject() as unknown as Record<string, unknown>, canViewSensitive(req))
  },
}
