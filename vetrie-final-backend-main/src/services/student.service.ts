import { existsSync } from 'fs'
import path from 'path'
import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { StudentModel, type IStudent } from '../models/Student.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { AcademicYearModel } from '../models/AcademicYear.js'
import { DivisionModel } from '../models/Division.js'
import { StudentTimelineEventModel } from '../models/StudentTimelineEvent.js'
import { StudentSubjectEnrollmentModel } from '../models/StudentSubjectEnrollment.js'
import { GradebookMembershipModel } from '../models/GradebookMembership.js'
import { StudentEnrollmentHistoryModel } from '../models/StudentEnrollmentHistory.js'
import { ParentModel } from '../models/Parent.js'
import { FamilyModel } from '../models/Family.js'
import { AdmissionModel } from '../models/Admission.js'
import { StudentParentLinkModel } from '../models/StudentParentLink.js'
import { TimetableModel } from '../models/Timetable.js'
import { TimetableVersionModel } from '../models/TimetableVersion.js'
import { ensureSchoolDefaultVersion } from './timetableMigration.service.js'
import { CourseModel } from '../models/Course.js'
import { AttendanceModel } from '../models/Attendance.js'
import { ResultModel } from '../models/Result.js'
import { FeePaymentModel } from '../models/FeePayment.js'
import { STUDENT_FINANCIAL_FIELDS, assertNoUnauthorizedFinancialFields } from '../utils/accountsAuth.js'
import { AppError, paginate, parseListQuery, sortItems } from '../utils/response.js'
import {
  filterCollator,
  matchesDateExact,
  matchesIdExact,
  matchesPhone,
  matchesSelectExact,
  matchesTextPartial,
  resolveAllowlistedSearchBy,
} from '../utils/fieldSearch.js'
import { cacheDelPattern } from '../config/redis.js'
import { avatarService, invalidateAvatarCaches } from './avatar.service.js'
import { UPLOADS_ROOT, uploadService } from './upload.service.js'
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
  canAccessDisciplineEvent,
  computeEffectiveStudentPermissions,
  evaluateSectionAccess,
  getOrInitPolicy,
  recordStudentAccessAudit,
  resolveCallerContext,
} from './studentAccessSecurity.service.js'
import {
  invalidateStudentSyncCaches,
  resolveClassTeacher,
  synchronizeAcademicEnrollment,
} from './studentSynchronization.service.js'
import {
  buildRegistrationJourney,
  studentRegistrationService,
} from './studentRegistration.service.js'
import {
  findDuplicateParents,
  getLinkedParentsForStudent,
  normalizeDigits,
  normalizeRelationship,
  recordRelationshipAudit,
  syncParentChildrenCache,
  syncStudentPrimaryParentCache,
  upsertStudentParentLink,
} from './studentParentLink.service.js'
import { ensureFamilyForVerifiedParent } from './family.service.js'
import { isValidEmail as checkValidEmail } from './mail.service.js'
import { withTimestamps } from '../models/base.js'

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

const STUDENT_SEARCH_FIELDS = new Set([
  'all',
  'studentName',
  'admissionNumber',
  'rollNumber',
  'studentCode',
  'class',
  'section',
  'parentName',
  'parentPhone',
  'phone',
  'email',
  'gender',
  'dateOfBirth',
  'enrollmentDate',
  'academicYear',
  'status',
])

export const studentService = {
  ...base,

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const { page, limit, search, searchBy: rawSearchBy, sortBy, sortOrder, status, extra } = parseListQuery(query)
    const tenantFilter = buildTenantFilter(req)
    if (req.user?.role !== 'super_admin' && !tenantFilter.tenantId) {
      throw new AppError(403, 'Tenant scope required')
    }

    const filter: Record<string, unknown> = { ...tenantFilter }
    if (status) filter.status = status
    if (extra.class) filter.class = extra.class
    if (extra.section) filter.section = extra.section
    if (extra.gender) filter.gender = extra.gender
    if (extra.academicYear) filter.academicYear = extra.academicYear

    let items = (await StudentModel.find(filter).lean()) as unknown as Record<string, unknown>[]

    if (extra.enrollmentDate) {
      const targetDate = extra.enrollmentDate.slice(0, 10)
      items = items.filter((st) => matchesDateExact(st.enrollmentDate, targetDate))
    }
    if (extra.dateOfBirth) {
      const targetDob = extra.dateOfBirth.slice(0, 10)
      items = items.filter((st) => matchesDateExact(st.dateOfBirth, targetDob))
    }

    if (search) {
      const q = search.toLowerCase()
      const searchBy = resolveAllowlistedSearchBy(rawSearchBy ?? query.searchBy, STUDENT_SEARCH_FIELDS)

      const parentMap = new Map<string, { fullName: string; phone?: string }>()
      const childParentMap = new Map<string, { fullName: string; phone?: string }>()
      if (searchBy === 'all' || searchBy === 'parentName' || searchBy === 'parentPhone' || searchBy === 'phone') {
        const parents = await ParentModel.find(tenantFilter)
          .select('id firstName lastName phone childrenIds')
          .lean()
        for (const p of parents) {
          const entry = {
            fullName: `${p.firstName ?? ''} ${p.lastName ?? ''}`.trim(),
            phone: p.phone,
          }
          if (p.id) parentMap.set(p.id, entry)
          for (const cid of p.childrenIds ?? []) {
            if (!childParentMap.has(cid)) childParentMap.set(cid, entry)
          }
        }
      }

      items = items.filter((st) => {
        const fullName = `${String(st.firstName ?? '')} ${String(st.lastName ?? '')}`.trim()
        const linkedParent =
          (typeof st.parentId === 'string' && parentMap.get(st.parentId)) ||
          (typeof st.id === 'string' && childParentMap.get(st.id)) ||
          undefined
        const emergencyPhones = Array.isArray(st.emergencyContacts)
          ? (st.emergencyContacts as Array<{ phone?: string }>).map((c) => c?.phone)
          : []

        switch (searchBy) {
          case 'studentName':
            return matchesTextPartial(fullName, q)
          case 'studentCode':
            return matchesIdExact(st.studentCode, q) || matchesIdExact(st.admissionNumber, q)
          case 'admissionNumber':
            return matchesIdExact(st.admissionNumber, q) || matchesIdExact(st.studentCode, q)
          case 'rollNumber':
            return matchesIdExact(st.rollNumber, q)
          case 'class':
            return matchesSelectExact(st.class, q)
          case 'section':
            return matchesSelectExact(st.section, q)
          case 'parentName':
            return (
              matchesTextPartial(st.parentName, q) ||
              matchesTextPartial(st.guardianName, q) ||
              matchesTextPartial(linkedParent?.fullName, q)
            )
          case 'parentPhone':
          case 'phone':
            return (
              matchesPhone(st.phone, q) ||
              matchesPhone(st.guardianPhone, q) ||
              matchesPhone(linkedParent?.phone, q) ||
              emergencyPhones.some((ep) => matchesPhone(ep, q))
            )
          case 'email':
            return matchesTextPartial(st.email, q)
          case 'gender':
            return matchesSelectExact(st.gender, q)
          case 'dateOfBirth':
            return matchesDateExact(st.dateOfBirth, q)
          case 'enrollmentDate':
            return matchesDateExact(st.enrollmentDate, q)
          case 'academicYear':
            return matchesSelectExact(st.academicYear, q)
          case 'status':
            return matchesSelectExact(st.status, q)
          default:
            return (
              matchesTextPartial(fullName, q) ||
              matchesTextPartial(st.studentCode, q) ||
              matchesTextPartial(st.admissionNumber, q) ||
              matchesTextPartial(st.rollNumber, q) ||
              matchesTextPartial(st.class, q) ||
              matchesTextPartial(st.section, q) ||
              matchesTextPartial(st.parentName, q) ||
              matchesTextPartial(st.guardianName, q) ||
              matchesTextPartial(linkedParent?.fullName, q) ||
              matchesPhone(st.phone, q) ||
              matchesPhone(st.guardianPhone, q) ||
              matchesPhone(linkedParent?.phone, q) ||
              matchesTextPartial(st.email, q) ||
              matchesTextPartial(st.gender, q) ||
              matchesTextPartial(st.academicYear, q) ||
              String(st.dateOfBirth ?? '').slice(0, 10).includes(q) ||
              String(st.enrollmentDate ?? '').slice(0, 10).includes(q) ||
              matchesTextPartial(st.status, q)
            )
        }
      })
    }

    items = sortItems(items, sortBy, sortOrder as 'asc' | 'desc')

    // Apply centralized Student Data Access policy scoping (classes/sections/subjects/children/own profile)
    const callerCtx = await resolveCallerContext(req)
    const targetPolicy = callerCtx.schoolId
      ? await getOrInitPolicy(callerCtx.tenantId, callerCtx.schoolId)
      : undefined

    const isExportRequest = query.export === true || String(query.export || '').toLowerCase() === 'true'
    if (isExportRequest) {
      const exportEval = await evaluateSectionAccess(req, {
        section: 'personal',
        action: 'export',
        policy: targetPolicy,
        ctx: callerCtx,
      })
      if (!exportEval.allowed) {
        await recordStudentAccessAudit(req, {
          tenantId: callerCtx.tenantId,
          schoolId: callerCtx.schoolId,
          module: 'student_directory',
          profileSection: 'personal',
          action: 'permission_denied',
          granted: false,
          reason: exportEval.reason || 'Role denied exporting student directory',
        })
        throw new AppError(403, exportEval.reason || 'You do not have permission to export student data')
      }
      await recordStudentAccessAudit(req, {
        tenantId: callerCtx.tenantId,
        schoolId: callerCtx.schoolId,
        module: 'student_directory',
        profileSection: 'personal',
        action: 'export',
        granted: true,
        metadata: { count: items.length },
      })
    }
    const scopedItems: Record<string, unknown>[] = []
    for (const st of items) {
      const evalView = await evaluateSectionAccess(req, {
        section: 'personal',
        action: 'view',
        student: st as unknown as Pick<IStudent, 'id' | 'tenantId' | 'schoolId' | 'class' | 'section' | 'academicYear' | 'subjects'>,
        policy: targetPolicy,
        ctx: callerCtx,
      })
      if (!evalView.allowed) continue
      const evalHealth = await evaluateSectionAccess(req, {
        section: 'health',
        action: 'view',
        student: st as unknown as Pick<IStudent, 'id' | 'tenantId' | 'schoolId' | 'class' | 'section' | 'academicYear' | 'subjects'>,
        policy: targetPolicy,
        ctx: callerCtx,
      })
      const evalDocs = await evaluateSectionAccess(req, {
        section: 'documents',
        action: 'view',
        student: st as unknown as Pick<IStudent, 'id' | 'tenantId' | 'schoolId' | 'class' | 'section' | 'academicYear' | 'subjects'>,
        policy: targetPolicy,
        ctx: callerCtx,
      })
      let cleanSt = redactSensitive(st, evalHealth.allowed)
      if (!evalDocs.allowed) {
        const clone = { ...cleanSt }
        delete clone.documents
        cleanSt = clone
      }
      scopedItems.push(cleanSt)
    }

    const paged = paginate(scopedItems, page, limit)
    const enriched = await avatarService.enrichStudentsWithAvatarUrl(paged.data)
    return { ...paged, data: enriched }
  },

  async getFilterOptions(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const [students, schoolClasses, years, divisions] = await Promise.all([
      StudentModel.find(tenantFilter).select('class section status gender academicYear').lean(),
      SchoolClassModel.find(tenantFilter).select('name gradeLabel sections').lean(),
      AcademicYearModel.find(tenantFilter).select('label').lean(),
      DivisionModel.find(tenantFilter).select('name').lean(),
    ])

    const classSet = new Set<string>()
    const sectionSet = new Set<string>()
    const statusSet = new Set<string>()
    const genderSet = new Set<string>()
    const yearSet = new Set<string>()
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

    for (const d of divisions) {
      if (d.name?.trim()) sectionSet.add(d.name.trim())
    }

    for (const y of years) {
      if (y.label?.trim()) yearSet.add(y.label.trim())
    }

    for (const st of students) {
      addClassSection(st.class || '', st.section || '')
      if (st.status) statusSet.add(st.status)
      if (st.gender) genderSet.add(st.gender)
      if (st.academicYear?.trim()) yearSet.add(st.academicYear.trim())
    }

    const classes = [...classSet].sort(filterCollator.compare)
    const sections = [...sectionSet].sort(filterCollator.compare)
    const classSections: Record<string, string[]> = {}
    for (const [k, set] of classSectionsMap.entries()) {
      classSections[k] = [...set].sort(filterCollator.compare)
    }

    return {
      classes,
      sections,
      classSections,
      academicYears: [...yearSet].sort(filterCollator.compare),
      statuses: [...statusSet].sort(),
      genders: [...genderSet].sort(),
    }
  },

  async getById(req: AuthRequest, id: string): ReturnType<typeof base.getById> {
    await studentAuthService.assertStudentProfileAccess(req, id)
    const doc = await base.getById(req, id)
    const evalView = await evaluateSectionAccess(req, {
      section: 'personal',
      action: 'view',
      student: doc as unknown as Pick<IStudent, 'id' | 'tenantId' | 'schoolId' | 'class' | 'section' | 'academicYear' | 'subjects'>,
    })
    if (!evalView.allowed) {
      throw new AppError(403, evalView.reason || 'Access denied to this student record')
    }
    const evalHealth = await evaluateSectionAccess(req, {
      section: 'health',
      action: 'view',
      student: doc as unknown as Pick<IStudent, 'id' | 'tenantId' | 'schoolId' | 'class' | 'section' | 'academicYear' | 'subjects'>,
    })
    const safeDoc = redactSensitive(doc as unknown as Record<string, unknown>, evalHealth.allowed)
    return (await avatarService.enrichStudentWithAvatarUrl(
      safeDoc,
    )) as unknown as Awaited<ReturnType<typeof base.getById>>
  },

  async listRegistrationEnquiries(req: AuthRequest, query: Record<string, unknown> = {}) {
    return studentRegistrationService.listEligibleEnquiries(req, query)
  },

  async listRegistrationAdmissions(req: AuthRequest, query: Record<string, unknown> = {}) {
    return studentRegistrationService.listEligibleAdmissions(req, query)
  },

  async checkRegistrationMatches(req: AuthRequest, body: Record<string, unknown>) {
    return studentRegistrationService.checkRegistrationMatches(req, body)
  },

  async create(req: AuthRequest, body: Record<string, unknown>) {
    return studentRegistrationService.registerStudent(req, body)
  },

  async update(
    req: AuthRequest,
    id: string,
    body: Record<string, unknown>,
  ): ReturnType<typeof base.update> {
    const tenantFilter = buildTenantFilter(req)
    const existing = await StudentModel.findOne({ id, ...tenantFilter }).lean()
    if (!existing) throw new AppError(404, 'Student not found')

    const editEval = await evaluateSectionAccess(req, {
      section: 'personal',
      action: 'edit',
      student: existing as IStudent,
    })
    if (!editEval.allowed) {
      await recordStudentAccessAudit(req, {
        tenantId: existing.tenantId,
        schoolId: existing.schoolId,
        studentId: existing.id,
        module: 'student_profile',
        profileSection: 'personal',
        action: 'permission_denied',
        granted: false,
        reason: editEval.reason,
      })
      throw new AppError(403, editEval.reason || 'You do not have permission to edit this student')
    }

    const nextBody: Record<string, unknown> =
      body.email !== undefined ? normalizeStudentEmail({ ...body }) : { ...body }

    await assertNoUnauthorizedFinancialFields(
      req,
      nextBody,
      STUDENT_FINANCIAL_FIELDS,
      existing as unknown as Record<string, unknown>,
    )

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

    if (body.parents !== undefined && Array.isArray(body.parents)) {
      const incomingRaw = body.parents as Array<{
        parentId?: string
        relationship?: string
        isPrimary?: boolean
        notes?: string
        newParent?: {
          firstName?: string
          lastName?: string
          fullName?: string
          phone?: string
          alternatePhone?: string
          email?: string
          occupation?: string
          address?: string
          city?: string
          state?: string
          pincode?: string
          emergencyContact?: string
        }
      }>

      const resolvedIncoming: Array<{
        parentId: string
        relationship?: string
        isPrimary?: boolean
        notes?: string
      }> = []

      for (const item of incomingRaw) {
        if (item.parentId) {
          resolvedIncoming.push({
            parentId: String(item.parentId),
            relationship: item.relationship,
            isPrimary: item.isPrimary,
            notes: item.notes,
          })
          continue
        }
        if (item.newParent && item.newParent.phone) {
          const email = String(item.newParent.email || '').trim().toLowerCase()
          const phoneDigits = normalizeDigits(item.newParent.phone)
          let matched = email
            ? await ParentModel.findOne({
                tenantId: existing.tenantId,
                schoolId: existing.schoolId,
                email,
              }).lean()
            : null
          if (!matched && phoneDigits.length >= 7) {
            const allParents = await ParentModel.find({
              tenantId: existing.tenantId,
              schoolId: existing.schoolId,
            }).lean()
            matched = allParents.find((p) => normalizeDigits(p.phone) === phoneDigits) ?? null
          }

          if (matched) {
            resolvedIncoming.push({
              parentId: matched.id,
              relationship: item.relationship,
              isPrimary: item.isPrimary,
              notes: item.notes,
            })
          } else {
            const nameParts = String(item.newParent.fullName || '').trim().split(/\s+/).filter(Boolean)
            const pFirst = String(item.newParent.firstName || nameParts[0] || 'Parent').trim()
            const pLast = String(item.newParent.lastName || nameParts.slice(1).join(' ') || '').trim()
            const newPid = `par-${uuidv4().slice(0, 8)}`
            const nowIso = new Date().toISOString()
            await ParentModel.create(
              withTimestamps({
                id: newPid,
                tenantId: existing.tenantId,
                schoolId: existing.schoolId,
                firstName: pFirst,
                lastName: pLast,
                relation: normalizeRelationship(item.relationship),
                phone: String(item.newParent.phone).trim(),
                alternatePhone: item.newParent.alternatePhone ? String(item.newParent.alternatePhone).trim() : undefined,
                email: email || `${phoneDigits || newPid}@parent.local`,
                occupation: item.newParent.occupation,
                address: item.newParent.address,
                city: item.newParent.city,
                state: item.newParent.state,
                pincode: item.newParent.pincode,
                emergencyContact: item.newParent.emergencyContact || String(item.newParent.phone).trim(),
                status: 'active',
                childrenIds: [],
                childrenNames: [],
                createdAt: nowIso,
                updatedAt: nowIso,
              }),
            )
            resolvedIncoming.push({
              parentId: newPid,
              relationship: item.relationship,
              isPrimary: item.isPrimary,
              notes: item.notes,
            })
          }
        }
      }

      const validIds = resolvedIncoming.map((p) => p.parentId)
      if (validIds.length === 0) {
        throw new AppError(400, 'At least one parent or guardian must remain linked to the student')
      }
      const existingLinks = await StudentParentLinkModel.find({
        tenantId: existing.tenantId,
        schoolId: existing.schoolId,
        studentId: id,
      }).lean()
      const prevParentIds = new Set(existingLinks.map((l) => l.parentId))

      const toRemove = existingLinks.filter((l) => !validIds.includes(l.parentId))
      if (toRemove.length > 0) {
        await StudentParentLinkModel.deleteMany({ id: { $in: toRemove.map((l) => l.id) } })
      }
      const hasPrimary = resolvedIncoming.some((p) => p.isPrimary)
      let firstDone = false
      for (const item of resolvedIncoming) {
        const isPrimary = hasPrimary ? Boolean(item.isPrimary) : !firstDone
        firstDone = true
        await upsertStudentParentLink({
          tenantId: String(existing.tenantId),
          schoolId: String(existing.schoolId),
          studentId: id,
          parentId: item.parentId,
          relationship: normalizeRelationship(item.relationship),
          isPrimary,
          notes: item.notes,
          linkedBy: actorLabel(req),
        })
      }
      const allAffected = new Set([...prevParentIds, ...validIds])
      for (const pid of allAffected) {
        await syncParentChildrenCache(String(existing.tenantId), String(existing.schoolId), pid)
      }
      await syncStudentPrimaryParentCache(String(existing.tenantId), String(existing.schoolId), id)
    }

    // Keep class teacher synchronized from Class Setup whenever class/section/academicYear changes
    const classOrSectionChanged =
      (body.class !== undefined && String(body.class).trim() !== String(existing.class || '').trim()) ||
      (body.section !== undefined && String(body.section).trim() !== String(existing.section || '').trim()) ||
      (body.academicYear !== undefined && String(body.academicYear).trim() !== String(existing.academicYear || '').trim())

    if (classOrSectionChanged) {
      const targetClass = String(body.class ?? existing.class ?? '').trim()
      const targetSection = String(body.section ?? existing.section ?? '').trim()
      const targetYear = String(body.academicYear ?? existing.academicYear ?? '').trim() || undefined
      const resolvedTeacher = await resolveClassTeacher(
        { tenantId: existing.tenantId, schoolId: existing.schoolId },
        { academicYear: targetYear, className: targetClass, sectionName: targetSection },
      )
      await StudentModel.updateOne(
        { id, ...tenantFilter },
        {
          $set: {
            classTeacherId: resolvedTeacher.teacherId || undefined,
            classTeacherName: resolvedTeacher.teacherName || undefined,
            updatedAt: new Date().toISOString(),
          },
        },
      )
      await invalidateStudentSyncCaches()
    }

    await recordStudentAccessAudit(req, {
      tenantId: existing.tenantId,
      schoolId: existing.schoolId,
      studentId: existing.id,
      module: 'student_profile',
      profileSection: 'personal',
      action: 'edit',
      granted: true,
    })

    await invalidateCaches()
    await cacheDelPattern('cache:*/school/parents*')
    const latest = await StudentModel.findOne({ id, ...tenantFilter }).lean()
    return (await avatarService.enrichStudentWithAvatarUrl(
      (latest || updated) as unknown as Record<string, unknown>,
    )) as unknown as Awaited<ReturnType<typeof base.update>>
  },

  async remove(req: AuthRequest, id: string) {
    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({ id, ...tenantFilter }).lean()
    if (!student) throw new AppError(404, 'Student not found')

    const deleteEval = await evaluateSectionAccess(req, {
      section: 'personal',
      action: 'delete',
      student: student as IStudent,
    })
    if (!deleteEval.allowed) {
      await recordStudentAccessAudit(req, {
        tenantId: student.tenantId,
        schoolId: student.schoolId,
        studentId: student.id,
        module: 'student_profile',
        profileSection: 'personal',
        action: 'permission_denied',
        granted: false,
        reason: deleteEval.reason,
      })
      throw new AppError(403, deleteEval.reason || 'You do not have permission to delete this student')
    }

    const links = await StudentParentLinkModel.find({ ...tenantFilter, studentId: id }).lean()
    const linkedParentIds = [...new Set([...links.map((l) => l.parentId), ...(student.parentId ? [student.parentId] : [])])]
    if (linkedParentIds.length > 0 && req.query.force !== 'true') {
      throw new AppError(
        409,
        `This student is linked to ${linkedParentIds.length} parent/guardian record(s). Unlink or confirm removal to safely clean up links.`,
        'LINKED_RECORD_EXISTS',
        { linkedCount: linkedParentIds.length },
      )
    }

    await StudentParentLinkModel.deleteMany({ ...tenantFilter, studentId: id })
    await AdmissionModel.updateMany(
      { ...tenantFilter, enrolledStudentId: id },
      { $unset: { enrolledStudentId: '', convertedAt: '', convertedBy: '' } },
    )
    await base.remove(req, id)

    for (const pid of linkedParentIds) {
      await syncParentChildrenCache(String(student.tenantId), String(student.schoolId), pid)
    }
    await recordRelationshipAudit(
      req,
      { tenantId: String(student.tenantId), schoolId: String(student.schoolId) },
      'delete_student',
      `Deleted student ${student.firstName} ${student.lastName} (${id})`,
    )
    await Promise.all([
      invalidateCaches(),
      cacheDelPattern('cache:*/school/parents*'),
      cacheDelPattern('cache:*/school/admissions*'),
    ])
  },

  async linkParent(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    if (req.user?.role === 'student') throw new AppError(403, 'Students cannot modify parent links')
    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({ id: studentId, ...tenantFilter }).lean()
    if (!student) throw new AppError(404, 'Student not found')

    let parentId = typeof body.parentId === 'string' ? body.parentId.trim() : ''
    const relationship = normalizeRelationship(body.relationship || (body.newParent as Record<string, unknown> | undefined)?.relationship)
    const isPrimary = Boolean(body.isPrimary)

    if (!parentId && body.newParent && typeof body.newParent === 'object') {
      const np = body.newParent as Record<string, unknown>
      const fullName = String(np.fullName || '').trim()
      const parts = fullName.split(/\s+/).filter(Boolean)
      const firstName = String(np.firstName || parts[0] || '').trim()
      const lastName = String(np.lastName || parts.slice(1).join(' ') || 'Guardian').trim()
      const email = String(np.email || '').trim().toLowerCase()
      const phone = String(np.phone || '').trim()
      if (!firstName || !phone || !checkValidEmail(email)) {
        throw new AppError(400, 'Parent full name, valid email, and mobile number are required')
      }
      if (!body.ignoreDuplicates) {
        const dups = await findDuplicateParents(
          { tenantId: student.tenantId, schoolId: student.schoolId },
          { phone, alternatePhone: np.alternatePhone ? String(np.alternatePhone) : undefined, email },
        )
        if (dups.length > 0) {
          throw new AppError(409, 'Possible duplicate parent found', 'DUPLICATE_PARENT', { matches: dups })
        }
      }
      const createdParent = withTimestamps({
        id: `par-${uuidv4().slice(0, 8)}`,
        tenantId: student.tenantId,
        schoolId: student.schoolId,
        firstName,
        lastName,
        email,
        phone,
        alternatePhone: np.alternatePhone ? String(np.alternatePhone).trim() : undefined,
        emergencyContact: np.emergencyContact ? String(np.emergencyContact).trim() : undefined,
        relation: relationship,
        occupation: np.occupation ? String(np.occupation).trim() : undefined,
        childrenIds: [],
        childrenNames: [],
        address: String(np.address || student.address || 'Not provided').trim(),
        city: String(np.city || student.city || 'Bangalore').trim(),
        state: String(np.state || student.state || 'Karnataka').trim(),
        pincode: String(np.pincode || student.pincode || '560001').trim(),
        status: 'active',
      })
      await ParentModel.create(createdParent)
      parentId = createdParent.id
    }

    if (!parentId) throw new AppError(400, 'Parent selection or new parent details are required')
    const parent = await ParentModel.findOne({ id: parentId, tenantId: student.tenantId, schoolId: student.schoolId }).lean()
    if (!parent) throw new AppError(404, 'Parent not found')

    await upsertStudentParentLink({
      tenantId: String(student.tenantId),
      schoolId: String(student.schoolId),
      studentId,
      parentId,
      relationship,
      isPrimary,
      notes: body.notes ? String(body.notes) : undefined,
      linkedBy: actorLabel(req),
    })
    await syncParentChildrenCache(String(student.tenantId), String(student.schoolId), parentId)
    await syncStudentPrimaryParentCache(String(student.tenantId), String(student.schoolId), studentId)
    await ensureFamilyForVerifiedParent(
      { tenantId: String(student.tenantId), schoolId: String(student.schoolId) },
      {
        parentId,
        studentId,
        targetFamilyId: body.targetFamilyId && body.targetFamilyId !== '__separate__' ? String(body.targetFamilyId) : undefined,
        actor: actorLabel(req),
      },
    )

    await recordRelationshipAudit(
      req,
      { tenantId: String(student.tenantId), schoolId: String(student.schoolId) },
      'link_parent',
      `Linked parent ${parent.firstName} ${parent.lastName} (${parentId}) as ${relationship} to student ${studentId}`,
    )

    await Promise.all([
      invalidateCaches(),
      cacheDelPattern('cache:*/school/parents*'),
      cacheDelPattern('cache:*/school/families*'),
    ])
    return this.getProfile(req, studentId)
  },

  async updateParentLink(req: AuthRequest, studentId: string, linkId: string, body: Record<string, unknown>) {
    if (req.user?.role === 'student') throw new AppError(403, 'Students cannot modify parent links')
    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({ id: studentId, ...tenantFilter }).lean()
    if (!student) throw new AppError(404, 'Student not found')

    const link = await StudentParentLinkModel.findOne({ id: linkId, studentId, ...tenantFilter }).lean()
    if (!link) throw new AppError(404, 'Student-parent link not found')

    const nextParentId = typeof body.parentId === 'string' && body.parentId.trim() ? body.parentId.trim() : link.parentId
    const nextRelationship = body.relationship ? normalizeRelationship(body.relationship) : link.relationship
    const nextPrimary = body.isPrimary !== undefined ? Boolean(body.isPrimary) : link.isPrimary
    const now = new Date().toISOString()

    if (nextPrimary) {
      await StudentParentLinkModel.updateMany(
        { tenantId: student.tenantId, schoolId: student.schoolId, studentId, isPrimary: true },
        { $set: { isPrimary: false, updatedAt: now } },
      )
    }

    await StudentParentLinkModel.updateOne(
      { id: linkId },
      {
        $set: {
          parentId: nextParentId,
          relationship: nextRelationship,
          isPrimary: nextPrimary,
          updatedAt: now,
        },
      },
    )

    await syncParentChildrenCache(String(student.tenantId), String(student.schoolId), link.parentId)
    if (nextParentId !== link.parentId) {
      await syncParentChildrenCache(String(student.tenantId), String(student.schoolId), nextParentId)
    }
    await syncStudentPrimaryParentCache(String(student.tenantId), String(student.schoolId), studentId)

    await recordRelationshipAudit(
      req,
      { tenantId: String(student.tenantId), schoolId: String(student.schoolId) },
      nextParentId !== link.parentId ? 'reassign_parent' : 'update_parent_link',
      `Updated link ${linkId} on student ${studentId} (parent ${nextParentId}, relation ${nextRelationship})`,
    )
    await Promise.all([invalidateCaches(), cacheDelPattern('cache:*/school/parents*')])
    return this.getProfile(req, studentId)
  },

  async unlinkParent(req: AuthRequest, studentId: string, linkId: string) {
    if (req.user?.role === 'student') throw new AppError(403, 'Students cannot modify parent links')
    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({ id: studentId, ...tenantFilter }).lean()
    if (!student) throw new AppError(404, 'Student not found')

    const links = await StudentParentLinkModel.find({ studentId, tenantId: student.tenantId, schoolId: student.schoolId }).lean()
    const target = links.find((l) => l.id === linkId)
    if (!target) throw new AppError(404, 'Student-parent link not found')

    if (links.length <= 1) {
      throw new AppError(400, 'A student must have at least one linked parent or guardian. Add or reassign another parent first.')
    }

    await StudentParentLinkModel.deleteOne({ id: linkId })
    await syncParentChildrenCache(String(student.tenantId), String(student.schoolId), target.parentId)
    await syncStudentPrimaryParentCache(String(student.tenantId), String(student.schoolId), studentId)

    await recordRelationshipAudit(
      req,
      { tenantId: String(student.tenantId), schoolId: String(student.schoolId) },
      'unlink_parent',
      `Unlinked parent ${target.parentId} from student ${studentId}`,
    )
    await Promise.all([invalidateCaches(), cacheDelPattern('cache:*/school/parents*')])
    return this.getProfile(req, studentId)
  },

  async linkEnquiry(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    if (req.user?.role === 'student') throw new AppError(403, 'Students cannot modify enquiry links')
    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({ id: studentId, ...tenantFilter }).lean()
    if (!student) throw new AppError(404, 'Student not found')

    const admissionId = String(body.admissionId || '').trim()
    if (!admissionId) throw new AppError(400, 'Enquiry record is required')
    const adm = await AdmissionModel.findOne({ id: admissionId, tenantId: student.tenantId, schoolId: student.schoolId }).lean()
    if (!adm) throw new AppError(404, 'Enquiry not found')
    if (adm.enrolledStudentId && adm.enrolledStudentId !== studentId) {
      throw new AppError(409, 'This enquiry is already linked to another student')
    }

    const now = new Date().toISOString()
    const actor = actorLabel(req)
    await StudentModel.updateOne(
      { id: studentId },
      {
        $set: {
          admissionId: adm.id,
          enquiryId: adm.enquiryId,
          applicationNumber: adm.applicationNumber || student.applicationNumber,
          updatedAt: now,
        },
      },
    )
    await AdmissionModel.updateOne(
      { id: adm.id },
      {
        $set: {
          status: 'enrolled',
          enrolledStudentId: studentId,
          enrolledParentId: student.parentId || adm.enrolledParentId,
          enrollmentNumber: adm.enrollmentNumber || student.admissionNumber,
          convertedAt: adm.convertedAt || now,
          convertedBy: adm.convertedBy || actor,
          updatedAt: now,
        },
      },
    )
    await recordRelationshipAudit(
      req,
      { tenantId: String(student.tenantId), schoolId: String(student.schoolId) },
      'link_enquiry',
      `Linked enquiry ${adm.enquiryId} (${adm.id}) to legacy student ${studentId}`,
    )
    await Promise.all([invalidateCaches(), cacheDelPattern('cache:*/school/admissions*')])
    return this.getProfile(req, studentId)
  },

  /**
   * Centralized academic enrollment workflow: validates curriculum rules, syncs Class Teacher
   * automatically from Class Setup, updates subject enrollments & gradebook memberships atomically,
   * and preserves historical marks/attendance.
   */
  async enrollAcademics(req: AuthRequest, id: string, body: Record<string, unknown>) {
    if (req.user?.role === 'student' || req.user?.role === 'parent') {
      throw new AppError(403, 'Students and parents cannot modify academic enrollment')
    }

    const tenantFilter = buildTenantFilter(req)
    const existing = await StudentModel.findOne({ id, ...tenantFilter }).lean()
    if (!existing) throw new AppError(404, 'Student not found')

    const acEdit = await evaluateSectionAccess(req, {
      section: 'academic_enrollment',
      action: 'edit',
      student: existing as IStudent,
    })
    if (!acEdit.allowed) {
      await recordStudentAccessAudit(req, {
        tenantId: existing.tenantId,
        schoolId: existing.schoolId,
        studentId: existing.id,
        module: 'student_academics',
        profileSection: 'academic_enrollment',
        action: 'permission_denied',
        granted: false,
        reason: acEdit.reason,
      })
      throw new AppError(403, acEdit.reason || 'You do not have permission to manage academic enrollment')
    }

    await synchronizeAcademicEnrollment(req, id, body)
    await recordStudentAccessAudit(req, {
      tenantId: existing.tenantId,
      schoolId: existing.schoolId,
      studentId: existing.id,
      module: 'student_academics',
      profileSection: 'academic_enrollment',
      action: 'edit',
      granted: true,
    })
    await invalidateCaches()
    await invalidateStudentSyncCaches()
    return this.getProfile(req, id)
  },

  async getEnrollmentHistory(req: AuthRequest, id: string) {
    await studentAuthService.assertStudentProfileAccess(req, id)
    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({ id, ...tenantFilter }).lean()
    if (!student) throw new AppError(404, 'Student not found')
    const acView = await evaluateSectionAccess(req, {
      section: 'academic_enrollment',
      action: 'view',
      student: student as IStudent,
    })
    if (!acView.allowed) {
      throw new AppError(403, acView.reason || 'You do not have permission to view academic enrollment history')
    }
    return StudentEnrollmentHistoryModel.find({ studentId: id, ...tenantFilter })
      .sort({ createdAt: -1 })
      .lean()
  },

  async getProtectedDocumentFile(req: AuthRequest, studentId: string, docKey: string) {
    await studentAuthService.assertStudentProfileAccess(req, studentId)
    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({ id: studentId, ...tenantFilter }).lean()
    if (!student) throw new AppError(404, 'Student not found')

    const confidentialDocKeys = new Set(['identityProof', 'transferCertificate', 'birthCertificate', 'addressProof'])
    const requiredSection = confidentialDocKeys.has(docKey) ? 'confidential_documents' : 'documents'

    const docsEval = await evaluateSectionAccess(req, {
      section: requiredSection,
      action: 'download',
      student: student as IStudent,
    })
    if (!docsEval.allowed) {
      await recordStudentAccessAudit(req, {
        tenantId: student.tenantId,
        schoolId: student.schoolId,
        studentId: student.id,
        module: 'student_documents',
        profileSection: requiredSection,
        recordCategory: docKey,
        action: 'permission_denied',
        granted: false,
        reason: docsEval.reason,
      })
      throw new AppError(403, docsEval.reason || 'You do not have permission to download student documents')
    }

    const docsMap = (student.documents || {}) as Record<string, { status?: string; url?: string }>
    const entry = docsMap[docKey]
    if (!entry?.url) throw new AppError(404, 'Document file not found')

    const relativeUrl = String(entry.url).replace(/^\/+/, '').replace(/^uploads\//, '')
    const resolvedPath = path.resolve(UPLOADS_ROOT, relativeUrl)
    const safeRoot = path.resolve(UPLOADS_ROOT)
    if (!resolvedPath.startsWith(safeRoot + path.sep) && resolvedPath !== safeRoot) {
      throw new AppError(403, 'Invalid document path')
    }
    if (!existsSync(resolvedPath)) {
      throw new AppError(404, 'Stored document file is missing on server')
    }

    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_documents',
      profileSection: 'documents',
      recordCategory: docKey,
      action: 'download',
      granted: true,
    })

    return {
      filePath: resolvedPath,
      filename: path.basename(resolvedPath),
    }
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

    const callerCtx = await resolveCallerContext(req, student)
    const policy = student.schoolId ? await getOrInitPolicy(student.tenantId, student.schoolId) : undefined
    const permissions = await computeEffectiveStudentPermissions(req, student as IStudent, callerCtx)

    const canViewBasic = Boolean(permissions.sections.personal?.actions.view)
    if (!canViewBasic && req.user?.role !== 'super_admin') {
      await recordStudentAccessAudit(req, {
        tenantId: student.tenantId,
        schoolId: student.schoolId,
        studentId: student.id,
        module: 'student_profile',
        profileSection: 'personal',
        action: 'permission_denied',
        granted: false,
        reason: 'Role or user policy denies viewing this student profile',
      })
      throw new AppError(403, 'You do not have permission to view this student profile')
    }

    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_profile',
      profileSection: 'personal',
      action: 'view',
      granted: true,
    })

    const canViewHealth = Boolean(permissions.sections.health?.actions.view)
    const canViewFullHealthPerm = Boolean(canViewHealth && permissions.healthFieldPermissions?.medicalHistory)
    const canViewEmergencyHealthPerm = Boolean(canViewHealth || permissions.healthFieldPermissions?.emergencyMedical)
    const canManageHealthPerm = Boolean(permissions.sections.health?.actions.edit || permissions.healthFieldPermissions?.canEdit)
    const canViewContact = Boolean(permissions.sections.emergency_contacts?.actions.view || permissions.sections.personal?.actions.view)
    const canViewDocs = Boolean(permissions.sections.documents?.actions.view)
    const canViewParents = Boolean(permissions.sections.parent_guardian?.actions.view)
    const canViewAcademics = Boolean(permissions.sections.academic_enrollment?.actions.view || permissions.sections.academic_tracking?.actions.view)
    const canViewAttendance = Boolean(permissions.sections.attendance?.actions.view)
    const canViewResults = Boolean(permissions.sections.exam_results?.actions.view)
    const canViewFinance = Boolean(permissions.sections.finance?.actions.view)
    const canViewComm = Boolean(permissions.sections.communication?.actions.view)
    const canViewAdmissions = Boolean(permissions.sections.personal?.actions.view)

    let safeStudent = redactSensitive(student as unknown as Record<string, unknown>, canViewFullHealthPerm)
    safeStudent = await avatarService.enrichStudentWithAvatarUrl(safeStudent)
    if (!canViewFullHealthPerm && canViewEmergencyHealthPerm && permissions.healthFieldPermissions) {
      if (permissions.healthFieldPermissions.bloodGroup) safeStudent.bloodGroup = student.bloodGroup
      if (permissions.healthFieldPermissions.allergies) safeStudent.allergies = student.allergies
    }
    if (!canViewContact) {
      delete safeStudent.phone
      delete safeStudent.email
      delete safeStudent.address
      delete safeStudent.city
      delete safeStudent.state
      delete safeStudent.pincode
      delete safeStudent.guardianPhone
      delete safeStudent.guardianEmail
      delete safeStudent.emergencyContacts
      delete safeStudent.communicationHistory
    }
    if (!canViewDocs) {
      delete safeStudent.documents
    } else if (safeStudent.documents && typeof safeStudent.documents === 'object') {
      const enrichedDocs: Record<string, unknown> = {}
      for (const [k, entry] of Object.entries(safeStudent.documents as Record<string, { status?: string; url?: string; receivedAt?: string }>)) {
        enrichedDocs[k] = {
          ...entry,
          protectedDownloadUrl: entry?.url ? `/school/students/${id}/documents/${k}/download` : undefined,
        }
      }
      safeStudent.documents = enrichedDocs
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

    const [
      parent,
      linkedParents,
      admission,
      timetable,
      courses,
      recentAttendance,
      results,
      feePayments,
      timelineRaw,
      subjectEnrollments,
      gradebookMemberships,
    ] = await Promise.all([
      canViewParents && student.parentId
        ? ParentModel.findOne({ id: student.parentId, ...tenantFilter }).lean()
        : Promise.resolve(null),
      canViewParents
        ? getLinkedParentsForStudent({ tenantId: student.tenantId, schoolId: student.schoolId }, id)
        : Promise.resolve([]),
      student.admissionId
        ? AdmissionModel.findOne({ id: student.admissionId, ...tenantFilter }).lean()
        : AdmissionModel.findOne({ enrolledStudentId: id, ...tenantFilter }).lean(),
      canViewAcademics && activeVersionIds.length > 0
        ? TimetableModel.find({
            ...tenantFilter,
            timetableVersionId: { $in: activeVersionIds },
            class: student.class,
            section: student.section,
          })
            .sort({ dayOfWeek: 1, period: 1 })
            .lean()
        : Promise.resolve([]),
      canViewAcademics
        ? CourseModel.find({
            ...tenantFilter,
            class: student.class,
            section: student.section,
            status: { $ne: 'archived' },
          })
            .limit(20)
            .lean()
        : Promise.resolve([]),
      canViewAttendance
        ? AttendanceModel.find({ studentId: id, ...tenantFilter }).sort({ date: -1 }).limit(15).lean()
        : Promise.resolve([]),
      canViewResults
        ? ResultModel.find({ studentId: id, status: 'published', ...tenantFilter }).sort({ createdAt: -1 }).limit(10).lean()
        : Promise.resolve([]),
      canViewFinance
        ? FeePaymentModel.find({ studentId: id, ...tenantFilter }).sort({ createdAt: -1 }).limit(10).lean()
        : Promise.resolve([]),
      StudentTimelineEventModel.find({ studentId: id, ...tenantFilter }).sort({ occurredAt: -1 }).limit(100).lean(),
      canViewAcademics
        ? StudentSubjectEnrollmentModel.find({ studentId: id, status: 'active', ...tenantFilter }).lean()
        : Promise.resolve([]),
      canViewAcademics
        ? GradebookMembershipModel.find({ studentId: id, status: 'active', ...tenantFilter }).lean()
        : Promise.resolve([]),
    ])

    const resolvedYear = student.academicYear
      || (admission as { preferredAcademicYear?: string } | null)?.preferredAcademicYear
    const liveClassTeacher = await resolveClassTeacher(
      { tenantId: student.tenantId, schoolId: student.schoolId },
      {
        academicYear: resolvedYear,
        className: student.class,
        sectionName: student.section,
      },
    )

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

    const activeEnrolledSubjectNames = subjectEnrollments.map((s) => s.subjectName).filter(Boolean)
    const activeCoreSubjects = subjectEnrollments.filter((s) => s.category === 'core').map((s) => s.subjectName)
    const activeElectiveSubjects = subjectEnrollments.filter((s) => s.category === 'elective').map((s) => s.subjectName)

    const derivedSubjects = canViewAcademics
      ? ([
          ...new Set([
            ...(activeEnrolledSubjectNames.length > 0 ? activeEnrolledSubjectNames : student.subjects || []),
            ...timetable.map((t) => t.subject).filter(Boolean),
            ...courses.map((c) => c.subject).filter(Boolean),
          ]),
        ] as string[])
      : []

    const filteredTimeline: Record<string, unknown>[] = []
    for (const ev of timelineRaw) {
      const rec = ev as unknown as Record<string, unknown>
      if (ev.type === 'discipline') {
        if (!policy || (await canAccessDisciplineEvent(req, policy, callerCtx, student as IStudent, rec, 'view'))) {
          filteredTimeline.push(rec)
        }
        continue
      }
      if (ev.type === 'communication' && !canViewComm) continue
      if (ev.type === 'enrollment' && !canViewAcademics) continue
      if (ev.type === 'admission' && !canViewAdmissions) continue
      filteredTimeline.push(rec)
    }

    const combinedParents = canViewParents
      ? linkedParents.length > 0
        ? linkedParents
        : parent
          ? [{
              linkId: undefined,
              parentId: parent.id,
              firstName: parent.firstName,
              lastName: parent.lastName,
              email: parent.email,
              phone: parent.phone,
              alternatePhone: parent.alternatePhone,
              emergencyContact: parent.emergencyContact,
              occupation: parent.occupation,
              address: parent.address,
              city: parent.city,
              state: parent.state,
              pincode: parent.pincode,
              status: parent.status,
              relationship: student.guardianRelation || parent.relation || 'guardian',
              isPrimary: true,
              linkedAt: student.createdAt,
              linkedBy: undefined,
            }]
          : []
      : []

    const registrationJourney = canViewAdmissions
      ? buildRegistrationJourney(
          safeStudent,
          admission as unknown as Record<string, unknown> | null,
          combinedParents as unknown as Array<Record<string, unknown>>,
        )
      : []

    let familySummary: Record<string, unknown> | null = null
    if (canViewParents) {
      const famDoc = student.familyId
        ? await FamilyModel.findOne({ ...tenantFilter, id: student.familyId }).lean()
        : await FamilyModel.findOne({ ...tenantFilter, studentIds: id }).lean()
      if (famDoc) {
        let siblingIds = (famDoc.studentIds || []).filter((sid) => sid !== id)
        // Strict access control: a parent viewer only sees sibling profiles they are explicitly linked to
        if (callerCtx.userRole === 'parent') {
          siblingIds = siblingIds.filter((sid) => callerCtx.linkedChildIds.includes(sid))
        }
        const siblingDocs = siblingIds.length
          ? await StudentModel.find({ ...tenantFilter, id: { $in: siblingIds } })
              .select('id studentCode admissionNumber firstName lastName class section academicYear status avatarUrl photographUrl')
              .lean()
          : []
        familySummary = {
          familyId: famDoc.id,
          familyCode: famDoc.familyCode,
          familyName: famDoc.familyName,
          siblingsCount: siblingDocs.length,
          siblings: siblingDocs,
        }
      }
    }

    return {
      student: safeStudent,
      sectionPermissions: permissions.sections,
      healthFieldPermissions: permissions.healthFieldPermissions,
      disciplineCategories: permissions.disciplineCategories,
      canViewSensitive: canViewFullHealthPerm,
      canViewEmergencyHealth: canViewEmergencyHealthPerm,
      canViewFullHealth: canViewFullHealthPerm,
      canManageHealth: canManageHealthPerm,
      parent: canViewParents && parent
        ? {
            id: parent.id,
            firstName: parent.firstName,
            lastName: parent.lastName,
            email: parent.email,
            phone: parent.phone,
            alternatePhone: parent.alternatePhone,
            emergencyContact: parent.emergencyContact,
            relation: parent.relation,
            occupation: parent.occupation,
          }
        : null,
      parents: combinedParents,
      family: familySummary,
      registrationJourney,
      admission: canViewAdmissions && admission
        ? {
            id: admission.id,
            enquiryId: admission.enquiryId,
            enquiryNumber: (admission as { enquiryNumber?: string }).enquiryNumber || admission.enquiryId,
            applicationNumber: admission.applicationNumber,
            applyingForClass: admission.applyingForClass,
            preferredAcademicYear: (admission as { preferredAcademicYear?: string }).preferredAcademicYear,
            allocatedBatch: (admission as { allocatedBatch?: string }).allocatedBatch,
            enrollmentNumber: (admission as { enrollmentNumber?: string }).enrollmentNumber,
            source: admission.source,
            status: admission.status,
          }
        : null,
      academics: canViewAcademics
        ? {
            class: student.class,
            section: student.section,
            batch: student.batch || (admission as { allocatedBatch?: string } | null)?.allocatedBatch,
            program: student.program,
            academicYear: resolvedYear,
            semester: student.semester,
            subjects: derivedSubjects,
            coreSubjects: activeCoreSubjects.length ? activeCoreSubjects : (student.coreSubjects || []),
            electiveSubjects: activeElectiveSubjects.length ? activeElectiveSubjects : (student.electiveSubjects || []),
            classTeacherId: liveClassTeacher.teacherId,
            classTeacherName: liveClassTeacher.teacherName,
            classTeacherEmployeeId: liveClassTeacher.employeeId,
            classTeacherAvatarUrl: liveClassTeacher.avatarUrl,
            classTeacherConfigured: liveClassTeacher.configured,
            subjectEnrollments,
            gradebookMemberships,
            faculty: [...facultyMap.values()],
            timetable,
            courses: courses.map((c) => ({
              id: c.id,
              title: c.title,
              subject: c.subject,
              teacherName: c.teacherName,
              status: c.status,
            })),
          }
        : null,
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
      admissionContactLog: canViewAdmissions && Array.isArray((admission as { contactLog?: unknown[] } | null)?.contactLog)
        ? ((admission as { contactLog: Record<string, unknown>[] }).contactLog)
        : undefined,
      timeline: filteredTimeline,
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

    const confidentialDocKeys = new Set(['identityProof', 'transferCertificate', 'birthCertificate', 'addressProof'])
    const touchesConfidential = Object.keys(body).some((k) => confidentialDocKeys.has(k))
    const requiredSection = touchesConfidential ? 'confidential_documents' : 'documents'
    const docsEval = await evaluateSectionAccess(req, {
      section: requiredSection,
      action: 'edit',
      student: student.toObject() as IStudent,
    })
    if (!docsEval.allowed) {
      await recordStudentAccessAudit(req, {
        tenantId: student.tenantId,
        schoolId: student.schoolId,
        studentId: student.id,
        module: 'student_documents',
        profileSection: requiredSection,
        action: 'permission_denied',
        granted: false,
        reason: docsEval.reason,
      })
      throw new AppError(403, docsEval.reason || 'You do not have permission to update student documents')
    }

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

  async assertCanUploadDocument(req: AuthRequest, studentId: string, documentType: string) {
    if (req.user?.role === 'student') {
      throw new AppError(403, 'Students cannot upload documents')
    }
    await studentAuthService.assertStudentProfileAccess(req, studentId)
    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({ id: studentId, ...tenantFilter })
    if (!student) throw new AppError(404, 'Student not found')

    const confidentialDocKeys = new Set(['identityProof', 'transferCertificate', 'birthCertificate', 'addressProof'])
    const requiredSection = confidentialDocKeys.has(documentType) ? 'confidential_documents' : 'documents'
    const docsEval = await evaluateSectionAccess(req, {
      section: requiredSection,
      action: 'create',
      student: student.toObject() as IStudent,
    })
    if (!docsEval.allowed) {
      await recordStudentAccessAudit(req, {
        tenantId: student.tenantId,
        schoolId: student.schoolId,
        studentId: student.id,
        module: 'student_documents',
        profileSection: requiredSection,
        recordCategory: documentType,
        action: 'permission_denied',
        granted: false,
        reason: docsEval.reason,
      })
      throw new AppError(403, docsEval.reason || 'You do not have permission to upload student documents')
    }
    return student
  },

  async applyUploadedDocument(
    req: AuthRequest,
    studentId: string,
    documentType: string,
    url: string,
  ) {
    const student = await this.assertCanUploadDocument(req, studentId, documentType)

    const current = (student.documents || {}) as Record<string, { status?: string; url?: string; receivedAt?: string }>
    current[documentType] = {
      status: 'received',
      url,
      receivedAt: new Date().toISOString(),
    }
    student.documents = current
    student.updatedAt = new Date().toISOString()
    await student.save()
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_documents',
      profileSection: 'documents',
      recordCategory: documentType,
      action: 'edit',
      granted: true,
    })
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
      const discEval = await evaluateSectionAccess(req, {
        section: 'discipline',
        action: 'create',
        student: student as IStudent,
      })
      if (!discEval.allowed) {
        await recordStudentAccessAudit(req, {
          tenantId: student.tenantId,
          schoolId: student.schoolId,
          studentId: student.id,
          module: 'student_discipline',
          profileSection: 'discipline',
          action: 'permission_denied',
          granted: false,
          reason: discEval.reason,
        })
        throw new AppError(403, discEval.reason || 'You do not have permission to record discipline incidents')
      }
      const severity = String(metadata.severity || '')
      if (!['low', 'medium', 'high'].includes(severity)) {
        throw new AppError(400, 'Discipline severity must be low, medium, or high')
      }
      const category = String(metadata.category || body.category || '').trim()
      if (!category) throw new AppError(400, 'Discipline category is required')
      const confidentiality = String(body.confidentiality || metadata.confidentiality || 'standard') as
        | 'standard'
        | 'restricted'
        | 'highly_confidential'
      metadata = {
        severity,
        category,
        confidentiality,
        publishedToParent: Boolean(body.publishedToParent ?? metadata.publishedToParent),
        publishedToStudent: Boolean(body.publishedToStudent ?? metadata.publishedToStudent),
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
      recordedByUserId: req.user?.sub,
      category: type === 'discipline' ? String(metadata?.category || 'Other') : undefined,
      confidentiality: type === 'discipline'
        ? ((metadata?.confidentiality as 'standard' | 'restricted' | 'highly_confidential') || 'standard')
        : 'standard',
      publishedToParent: type === 'discipline' ? Boolean(metadata?.publishedToParent) : undefined,
      publishedToStudent: type === 'discipline' ? Boolean(metadata?.publishedToStudent) : undefined,
      allowedRoleSlugs: Array.isArray(body.allowedRoleSlugs) ? body.allowedRoleSlugs.map(String) : undefined,
      allowedUserIds: Array.isArray(body.allowedUserIds) ? body.allowedUserIds.map(String) : undefined,
      metadata,
    })

    if (type === 'discipline') {
      await recordStudentAccessAudit(req, {
        tenantId: student.tenantId,
        schoolId: student.schoolId,
        studentId: student.id,
        module: 'student_discipline',
        profileSection: 'discipline',
        recordCategory: String(metadata?.category || ''),
        action: 'create',
        granted: true,
      })
    }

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

  async addDisciplineIncident(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    const metadata = {
      ...(body.metadata && typeof body.metadata === 'object' ? (body.metadata as Record<string, unknown>) : {}),
      severity: body.severity || (body.metadata as Record<string, unknown> | undefined)?.severity || 'low',
      category: body.category || (body.metadata as Record<string, unknown> | undefined)?.category || 'General Conduct',
      confidentiality: body.confidentiality || 'standard',
      publishedToParent: body.publishedToParent ?? false,
      publishedToStudent: body.publishedToStudent ?? false,
      actionTaken: body.actionTaken ?? (body.metadata as Record<string, unknown> | undefined)?.actionTaken,
      followUpDate: body.followUpDate ?? (body.metadata as Record<string, unknown> | undefined)?.followUpDate,
    }
    return this.addTimelineEvent(req, studentId, {
      ...body,
      type: 'discipline',
      metadata,
    })
  },

  async updateDisciplineIncident(
    req: AuthRequest,
    studentId: string,
    eventId: string,
    body: Record<string, unknown>,
  ) {
    await studentAuthService.assertStudentProfileAccess(req, studentId)
    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({ id: studentId, ...tenantFilter }).lean()
    if (!student) throw new AppError(404, 'Student not found')
    const event = await StudentTimelineEventModel.findOne({ id: eventId, studentId, type: 'discipline', ...tenantFilter })
    if (!event) throw new AppError(404, 'Discipline incident not found')

    const ctx = await resolveCallerContext(req, student)
    const policy = await getOrInitPolicy(student.tenantId, student.schoolId)
    const allowed = await canAccessDisciplineEvent(
      req,
      policy,
      ctx,
      student as IStudent,
      event.toObject() as unknown as Record<string, unknown>,
      'edit',
    )
    if (!allowed) {
      await recordStudentAccessAudit(req, {
        tenantId: student.tenantId,
        schoolId: student.schoolId,
        studentId: student.id,
        module: 'student_discipline',
        profileSection: 'discipline',
        recordCategory: event.category,
        action: 'permission_denied',
        granted: false,
        reason: 'Denied editing discipline incident',
      })
      throw new AppError(403, 'You do not have permission to edit this discipline incident')
    }

    if (body.title !== undefined) event.title = String(body.title).trim()
    if (body.description !== undefined) event.description = String(body.description || '') || undefined
    if (body.category !== undefined) event.category = String(body.category).trim()
    if (body.confidentiality !== undefined) {
      event.confidentiality = String(body.confidentiality) as 'standard' | 'restricted' | 'highly_confidential'
    }
    if (body.publishedToParent !== undefined) event.publishedToParent = Boolean(body.publishedToParent)
    if (body.publishedToStudent !== undefined) event.publishedToStudent = Boolean(body.publishedToStudent)
    if (Array.isArray(body.allowedRoleSlugs)) event.allowedRoleSlugs = body.allowedRoleSlugs.map(String)
    if (Array.isArray(body.allowedUserIds)) event.allowedUserIds = body.allowedUserIds.map(String)

    const currentMeta = (event.metadata || {}) as Record<string, unknown>
    event.metadata = {
      ...currentMeta,
      ...(body.severity !== undefined ? { severity: String(body.severity) } : {}),
      ...(body.category !== undefined ? { category: String(body.category).trim() } : {}),
      ...(body.confidentiality !== undefined ? { confidentiality: String(body.confidentiality) } : {}),
      ...(body.publishedToParent !== undefined ? { publishedToParent: Boolean(body.publishedToParent) } : {}),
      ...(body.publishedToStudent !== undefined ? { publishedToStudent: Boolean(body.publishedToStudent) } : {}),
      ...(body.actionTaken !== undefined ? { actionTaken: body.actionTaken ? String(body.actionTaken) : undefined } : {}),
      ...(body.followUpDate !== undefined ? { followUpDate: body.followUpDate ? String(body.followUpDate) : undefined } : {}),
    }

    await event.save()
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_discipline',
      profileSection: 'discipline',
      recordCategory: event.category,
      action: 'edit',
      granted: true,
    })
    await invalidateCaches()
    return event.toObject()
  },

  async deleteDisciplineIncident(req: AuthRequest, studentId: string, eventId: string) {
    await studentAuthService.assertStudentProfileAccess(req, studentId)
    const tenantFilter = buildTenantFilter(req)
    const student = await StudentModel.findOne({ id: studentId, ...tenantFilter }).lean()
    if (!student) throw new AppError(404, 'Student not found')
    const event = await StudentTimelineEventModel.findOne({ id: eventId, studentId, type: 'discipline', ...tenantFilter }).lean()
    if (!event) throw new AppError(404, 'Discipline incident not found')

    const ctx = await resolveCallerContext(req, student)
    const policy = await getOrInitPolicy(student.tenantId, student.schoolId)
    const allowed = await canAccessDisciplineEvent(
      req,
      policy,
      ctx,
      student as IStudent,
      event as unknown as Record<string, unknown>,
      'delete',
    )
    if (!allowed) {
      await recordStudentAccessAudit(req, {
        tenantId: student.tenantId,
        schoolId: student.schoolId,
        studentId: student.id,
        module: 'student_discipline',
        profileSection: 'discipline',
        recordCategory: event.category,
        action: 'permission_denied',
        granted: false,
        reason: 'Denied deleting discipline incident',
      })
      throw new AppError(403, 'You do not have permission to delete this discipline incident')
    }

    await StudentTimelineEventModel.deleteOne({ id: eventId, studentId, ...tenantFilter })
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_discipline',
      profileSection: 'discipline',
      recordCategory: event.category,
      action: 'delete',
      granted: true,
    })
    await invalidateCaches()
  },

  async recordCommunication(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    if (req.user?.role === 'student') {
      throw new AppError(403, 'Students cannot log communication')
    }
    await studentAuthService.assertStudentProfileAccess(req, studentId)
    const tenantFilter = buildTenantFilter(req)
    const doc = await StudentModel.findOne({ id: studentId, ...tenantFilter })
    if (!doc) throw new AppError(404, 'Student not found')

    const commEval = await evaluateSectionAccess(req, {
      section: 'communication',
      action: 'create',
      student: doc.toObject() as IStudent,
    })
    if (!commEval.allowed) {
      await recordStudentAccessAudit(req, {
        tenantId: doc.tenantId,
        schoolId: doc.schoolId,
        studentId: doc.id,
        module: 'student_communication',
        profileSection: 'communication',
        action: 'permission_denied',
        granted: false,
        reason: commEval.reason,
      })
      throw new AppError(403, commEval.reason || 'You do not have permission to log student communication')
    }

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
