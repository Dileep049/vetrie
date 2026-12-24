import { v4 as uuidv4 } from 'uuid'
import type { ClientSession } from 'mongoose'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter, resolveSchoolScope } from '../middleware/tenantScope.js'
import { AdmissionModel } from '../models/Admission.js'
import { ParentModel } from '../models/Parent.js'
import { StudentModel } from '../models/Student.js'
import { StudentParentLinkModel, type ParentRelationshipType } from '../models/StudentParentLink.js'
import { withTimestamps } from '../models/base.js'
import { cacheDelPattern } from '../config/redis.js'
import { runWithOptionalTransaction } from '../utils/dbTransaction.js'
import { AppError, paginate, parseListQuery, sortItems } from '../utils/response.js'
import {
  matchesIdExact,
  matchesPhone,
  matchesSelectExact,
  matchesTextPartial,
  resolveAllowlistedSearchBy,
} from '../utils/fieldSearch.js'
import { isValidEmail } from './mail.service.js'
import { createStudentTimelineEvent } from './studentTimeline.service.js'
import { assertStudentEmailUnique, ensureStudentUser } from './studentAuth.service.js'
import {
  normalizeDigits,
  normalizeRelationship,
  recordRelationshipAudit,
  syncParentChildrenCache,
  upsertStudentParentLink,
} from './studentParentLink.service.js'
import { resolveClassTeacher, synchronizeAcademicEnrollment } from './studentSynchronization.service.js'
import { ensureFamilyForVerifiedParent } from './family.service.js'

const ENQUIRY_SOURCE_SEARCH_FIELDS = new Set([
  'all',
  'enquiryId',
  'studentName',
  'parentName',
  'phone',
  'email',
  'applyingForClass',
  'preferredAcademicYear',
])

const ADMISSION_SOURCE_SEARCH_FIELDS = new Set([
  'all',
  'applicationNumber',
  'admissionNumber',
  'studentName',
  'parentPhone',
])

const ADMISSION_IMPORT_STATUSES = new Set([
  'application_issued',
  'application_submitted',
  'verification',
  'test_scheduled',
  'test_completed',
  'interview_scheduled',
  'interview_completed',
  'evaluation',
  'offer_sent',
  'fee_pending',
  'waitlisted',
  'approved',
])

function actorLabel(req: AuthRequest): string {
  return req.user?.email || req.user?.sub || 'System'
}

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return { firstName: '', lastName: '' }
  if (parts.length === 1) return { firstName: parts[0], lastName: '' }
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') }
}

export interface ParentLinkPayload {
  parentId?: string
  relationship?: ParentRelationshipType | string
  isPrimary?: boolean
  notes?: string
  newParent?: {
    fullName?: string
    firstName?: string
    lastName?: string
    relationship?: ParentRelationshipType | string
    phone: string
    alternatePhone?: string
    email: string
    occupation?: string
    address?: string
    city?: string
    state?: string
    pincode?: string
    emergencyContact?: string
  }
}

export interface RegistrationJourneyStage {
  key: 'enquiry' | 'application' | 'admission' | 'student' | 'parent'
  title: string
  status: 'completed' | 'skipped' | 'pending' | 'missing'
  date?: string
  referenceId?: string
  responsibleUser?: string
  detail?: string
  linkTarget?: {
    kind: 'enquiry' | 'application' | 'admission' | 'parent'
    id: string
    label: string
  }
}

export function buildRegistrationJourney(
  student: Record<string, unknown>,
  admission: Record<string, unknown> | null,
  parents: Array<Record<string, unknown>>,
): RegistrationJourneyStage[] {
  const regMode = String(student.registrationMode || (admission?.source === 'direct_registration' ? 'direct' : 'admission'))
  const isDirect = regMode === 'direct' || admission?.source === 'direct_registration'
  const enquiryId = (student.enquiryId || admission?.enquiryId) ? String(student.enquiryId || admission?.enquiryId) : undefined
  const applicationNumber = (student.applicationNumber || admission?.applicationNumber)
    ? String(student.applicationNumber || admission?.applicationNumber)
    : undefined
  const primaryParent = parents.find((p) => p.isPrimary) ?? parents[0]

  const stages: RegistrationJourneyStage[] = []

  // 1. Enquiry Created
  if (admission || enquiryId) {
    stages.push({
      key: 'enquiry',
      title: 'Enquiry Created',
      status: 'completed',
      date: admission?.createdAt ? String(admission.createdAt) : String(student.createdAt || ''),
      referenceId: enquiryId || (admission?.id ? String(admission.id) : undefined),
      responsibleUser: admission?.createdBy
        ? String(admission.createdBy)
        : admission?.creAssigned
          ? String(admission.creAssigned)
          : admission?.source === 'direct_registration'
            ? String(student.createdBy || 'Direct Registration')
            : undefined,
      detail: admission?.source
        ? `Source: ${String(admission.source).replace(/_/g, ' ')}`
        : 'Linked to student enquiry record',
      linkTarget: admission?.id
        ? { kind: 'enquiry', id: String(admission.id), label: 'View Enquiry' }
        : undefined,
    })
  } else {
    stages.push({
      key: 'enquiry',
      title: 'Enquiry Created',
      status: 'missing',
      detail: 'Legacy student record without a linked enquiry. Link an existing enquiry or create a direct registration link.',
    })
  }

  // 2. Application Submitted
  if (admission && (applicationNumber || admission.applicationSubmittedAt || admission.applicationIssuedAt)) {
    stages.push({
      key: 'application',
      title: 'Application Submitted',
      status: 'completed',
      date: String(admission.applicationSubmittedAt || admission.applicationIssuedAt || admission.updatedAt || ''),
      referenceId: applicationNumber || String(admission.id),
      responsibleUser: admission.creAssigned ? String(admission.creAssigned) : undefined,
      detail: admission.applicationSubmittedAt ? 'Application form submitted' : 'Application issued',
      linkTarget: { kind: 'application', id: String(admission.id), label: 'View Application' },
    })
  } else if (isDirect) {
    stages.push({
      key: 'application',
      title: 'Application Submitted',
      status: 'skipped',
      detail: 'Skipped (Direct Student Registration)',
    })
  } else {
    stages.push({
      key: 'application',
      title: 'Application Submitted',
      status: admission ? 'skipped' : 'pending',
      detail: admission ? 'Not required / skipped during registration' : 'No application recorded',
    })
  }

  // 3. Admission Approved
  if (
    admission &&
    !isDirect &&
    (admission.offerSentAt || admission.feePaymentStatus === 'paid' || admission.enrollmentNumber || admission.status === 'enrolled')
  ) {
    stages.push({
      key: 'admission',
      title: 'Admission Approved',
      status: 'completed',
      date: String(admission.convertedAt || admission.feePaidDate || admission.offerSentAt || admission.enrollmentDate || ''),
      referenceId: String(admission.enrollmentNumber || admission.id),
      responsibleUser: admission.offerApprovedBy
        ? String(admission.offerApprovedBy)
        : admission.feeConfirmedBy
          ? String(admission.feeConfirmedBy)
          : admission.convertedBy
            ? String(admission.convertedBy)
            : undefined,
      detail: admission.allocatedClass
        ? `Approved for Class ${admission.allocatedClass}${admission.allocatedSection ? `-${admission.allocatedSection}` : ''}`
        : 'Admission approved & converted',
      linkTarget: { kind: 'admission', id: String(admission.id), label: 'View Admission' },
    })
  } else if (isDirect) {
    stages.push({
      key: 'admission',
      title: 'Admission Approved',
      status: 'skipped',
      detail: 'Skipped (Direct Student Registration)',
    })
  } else {
    stages.push({
      key: 'admission',
      title: 'Admission Approved',
      status: 'pending',
      detail: 'No formal admission approval recorded',
    })
  }

  // 4. Student Registered
  stages.push({
    key: 'student',
    title: 'Student Registered',
    status: 'completed',
    date: String(student.enrollmentDate || student.createdAt || ''),
    referenceId: String(student.admissionNumber || student.studentCode || student.id),
    responsibleUser: student.createdBy ? String(student.createdBy) : undefined,
    detail: `Class ${String(student.class || '—')}-${String(student.section || '—')}${student.academicYear ? ` · ${student.academicYear}` : ''}`,
  })

  // 5. Parent Linked
  if (primaryParent) {
    const parentFullName = `${String(primaryParent.firstName ?? '')} ${String(primaryParent.lastName ?? '')}`.trim()
    const extraCount = parents.length > 1 ? ` (+${parents.length - 1} more)` : ''
    stages.push({
      key: 'parent',
      title: 'Parent Linked',
      status: 'completed',
      date: String(primaryParent.linkedAt || student.createdAt || ''),
      referenceId: String(primaryParent.parentId || primaryParent.id),
      responsibleUser: primaryParent.linkedBy ? String(primaryParent.linkedBy) : undefined,
      detail: `${parentFullName} (${String(primaryParent.relationship || 'guardian')})${extraCount}`,
      linkTarget: {
        kind: 'parent',
        id: String(primaryParent.parentId || primaryParent.id),
        label: 'View Parent Profile',
      },
    })
  } else {
    stages.push({
      key: 'parent',
      title: 'Parent Linked',
      status: 'missing',
      detail: 'No parent linked yet. Link a parent or guardian below.',
    })
  }

  return stages
}

export const studentRegistrationService = {
  async listEligibleEnquiries(req: AuthRequest, query: Record<string, unknown> = {}) {
    const tenantFilter = buildTenantFilter(req)
    const { page, limit, search, searchBy: rawSearchBy, sortBy, sortOrder } = parseListQuery(query)

    const filter: Record<string, unknown> = {
      ...tenantFilter,
      status: { $nin: ['enrolled', 'rejected', 'closed'] },
      $or: [
        { enrolledStudentId: { $exists: false } },
        { enrolledStudentId: null },
        { enrolledStudentId: '' },
      ],
    }

    let items = (await AdmissionModel.find(filter).lean()) as unknown as Record<string, unknown>[]
    if (search) {
      const q = search.toLowerCase()
      const searchBy = resolveAllowlistedSearchBy(rawSearchBy ?? query.searchBy, ENQUIRY_SOURCE_SEARCH_FIELDS)
      items = items.filter((adm) => {
        const stuName = `${String(adm.applicantFirstName ?? '')} ${String(adm.applicantLastName ?? '')}`.trim()
        const parents = (adm.parents ?? {}) as Record<string, unknown>
        switch (searchBy) {
          case 'enquiryId':
            return matchesIdExact(adm.enquiryId, q) || matchesIdExact(adm.id, q)
          case 'studentName':
            return matchesTextPartial(stuName, q)
          case 'parentName':
            return matchesTextPartial(adm.parentName, q) || matchesTextPartial(parents.parent1Name, q)
          case 'phone':
            return matchesPhone(adm.parentPhone, q) || matchesPhone(parents.parent1Mobile, q)
          case 'email':
            return matchesTextPartial(adm.parentEmail, q) || matchesTextPartial(parents.parent1Email, q)
          case 'applyingForClass':
            return matchesSelectExact(adm.applyingForClass, q)
          case 'preferredAcademicYear':
            return matchesSelectExact(adm.preferredAcademicYear, q)
          default:
            return (
              matchesTextPartial(adm.enquiryId, q) ||
              matchesTextPartial(stuName, q) ||
              matchesTextPartial(adm.parentName, q) ||
              matchesPhone(adm.parentPhone, q) ||
              matchesTextPartial(adm.parentEmail, q) ||
              matchesTextPartial(adm.applyingForClass, q) ||
              matchesTextPartial(adm.preferredAcademicYear, q)
            )
        }
      })
    }

    const sorted = sortItems(items, sortBy || 'createdAt', sortOrder)
    return paginate(sorted, page, limit)
  },

  async listEligibleAdmissions(req: AuthRequest, query: Record<string, unknown> = {}) {
    const tenantFilter = buildTenantFilter(req)
    const { page, limit, search, searchBy: rawSearchBy, sortBy, sortOrder } = parseListQuery(query)

    const filter: Record<string, unknown> = {
      ...tenantFilter,
      status: { $in: [...ADMISSION_IMPORT_STATUSES] },
      $or: [
        { enrolledStudentId: { $exists: false } },
        { enrolledStudentId: null },
        { enrolledStudentId: '' },
      ],
    }

    let items = (await AdmissionModel.find(filter).lean()) as unknown as Record<string, unknown>[]
    if (search) {
      const q = search.toLowerCase()
      const searchBy = resolveAllowlistedSearchBy(rawSearchBy ?? query.searchBy, ADMISSION_SOURCE_SEARCH_FIELDS)
      items = items.filter((adm) => {
        const stuName = `${String(adm.applicantFirstName ?? '')} ${String(adm.applicantLastName ?? '')}`.trim()
        const parents = (adm.parents ?? {}) as Record<string, unknown>
        switch (searchBy) {
          case 'applicationNumber':
            return matchesIdExact(adm.applicationNumber, q)
          case 'admissionNumber':
            return matchesIdExact(adm.enrollmentNumber, q) || matchesIdExact(adm.enquiryId, q)
          case 'studentName':
            return matchesTextPartial(stuName, q)
          case 'parentPhone':
            return matchesPhone(adm.parentPhone, q) || matchesPhone(parents.parent1Mobile, q)
          default:
            return (
              matchesTextPartial(adm.applicationNumber, q) ||
              matchesTextPartial(adm.enrollmentNumber, q) ||
              matchesTextPartial(adm.enquiryId, q) ||
              matchesTextPartial(stuName, q) ||
              matchesPhone(adm.parentPhone, q)
            )
        }
      })
    }

    const sorted = sortItems(items, sortBy === 'createdAt' ? 'updatedAt' : sortBy, sortOrder)
    return paginate(sorted, page, limit)
  },

  async checkRegistrationMatches(req: AuthRequest, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const firstName = String(body.firstName || '').trim().toLowerCase()
    const lastName = String(body.lastName || '').trim().toLowerCase()
    const fullName = `${firstName} ${lastName}`.trim()
    const dob = String(body.dateOfBirth || '').trim().slice(0, 10)
    const email = String(body.email || '').trim().toLowerCase()
    const admissionNumber = String(body.admissionNumber || '').trim().toLowerCase()
    const parentName = String(body.parentName || '').trim().toLowerCase()
    const parentPhoneDigits = normalizeDigits(body.parentPhone)
    const parentEmail = String(body.parentEmail || '').trim().toLowerCase()

    const [students, admissions, parents] = await Promise.all([
      StudentModel.find(tenantFilter).lean(),
      AdmissionModel.find({
        ...tenantFilter,
        status: { $nin: ['enrolled', 'rejected', 'closed'] },
        $or: [{ enrolledStudentId: { $exists: false } }, { enrolledStudentId: null }, { enrolledStudentId: '' }],
      }).lean(),
      ParentModel.find(tenantFilter).lean(),
    ])

    const studentMatches = students.filter((st) => {
      const stName = `${String(st.firstName || '').trim()} ${String(st.lastName || '').trim()}`.trim().toLowerCase()
      const stDob = String(st.dateOfBirth || '').slice(0, 10)
      const sameAdm = admissionNumber && String(st.admissionNumber || '').trim().toLowerCase() === admissionNumber
      const sameEmail = email && String(st.email || '').trim().toLowerCase() === email
      const samePerson = Boolean(fullName && dob && stName === fullName && stDob === dob)
      return Boolean(sameAdm || sameEmail || samePerson)
    })

    const enquiryMatches = admissions
      .map((adm) => {
        const admName = `${String(adm.applicantFirstName || '').trim()} ${String(adm.applicantLastName || '').trim()}`.trim().toLowerCase()
        const admDob = String(adm.dateOfBirth || '').slice(0, 10)
        const admEmail = String(adm.parentEmail || '').trim().toLowerCase()
        const admParentName = String(adm.parentName || '').trim().toLowerCase()
        const admPhone = normalizeDigits(adm.parentPhone)

        const nameMatch = Boolean(fullName && admName === fullName)
        const dobMatch = Boolean(dob && admDob && admDob === dob)
        const emailMatch = Boolean((parentEmail && admEmail === parentEmail) || (email && admEmail === email))
        const parentNameMatch = Boolean(parentName && admParentName && (admParentName.includes(parentName) || parentName.includes(admParentName)))
        const phoneMatch = Boolean(
          parentPhoneDigits.length >= 6 &&
            admPhone.length >= 6 &&
            (admPhone === parentPhoneDigits || admPhone.slice(-10) === parentPhoneDigits.slice(-10)),
        )

        const matchedReasons: string[] = []
        if (nameMatch) matchedReasons.push('Student Name')
        if (dobMatch) matchedReasons.push('Date of Birth')
        if (emailMatch) matchedReasons.push('Email')
        if (parentNameMatch) matchedReasons.push('Parent Name')
        if (phoneMatch) matchedReasons.push('Mobile Number')

        if (matchedReasons.length === 0) return null
        const strongMatch = Boolean(
          (nameMatch && dobMatch) ||
            (nameMatch && (phoneMatch || emailMatch)) ||
            (parentNameMatch && phoneMatch) ||
            emailMatch,
        )
        return {
          ...adm,
          matchStrength: strongMatch ? ('strong' as const) : ('phone_only' as const),
          matchedReasons,
        }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)

    const parentMatches = parents.filter((p) => {
      const pEmail = String(p.email || '').trim().toLowerCase()
      const pPhones = [normalizeDigits(p.phone), normalizeDigits(p.alternatePhone)].filter((d) => d.length >= 6)
      const phoneHit =
        parentPhoneDigits.length >= 6 &&
        pPhones.some((d) => d === parentPhoneDigits || d.slice(-10) === parentPhoneDigits.slice(-10))
      const emailHit = Boolean(parentEmail && pEmail === parentEmail)
      return phoneHit || emailHit
    })

    return {
      studentMatches,
      enquiryMatches,
      parentMatches,
    }
  },

  async registerStudent(req: AuthRequest, body: Record<string, unknown>) {
    const scope = resolveSchoolScope(req)
    const tenantId = String(scope.tenantId || body.tenantId || '').trim()
    const schoolId = String(scope.schoolId || body.schoolId || '').trim()
    if (!tenantId || !schoolId) throw new AppError(400, 'Tenant and school scope are required')
    const tenantFilter = { tenantId, schoolId }

    const email = String(body.email || '').trim().toLowerCase()
    if (!email || !isValidEmail(email)) {
      throw new AppError(400, 'A valid student email is required')
    }
    const firstName = String(body.firstName || '').trim()
    const lastName = String(body.lastName || '').trim()
    const admissionNumber = String(body.admissionNumber || '').trim()
    const rollNumber = String(body.rollNumber || '').trim()
    if (!firstName || !lastName || !admissionNumber || !rollNumber) {
      throw new AppError(400, 'First name, last name, admission number, and roll number are required')
    }

    // Parse parent links (supports multi-parent array OR single legacy parentId)
    const rawParents = Array.isArray(body.parents) ? (body.parents as ParentLinkPayload[]) : []
    const parentEntries: ParentLinkPayload[] = rawParents.length > 0
      ? rawParents
      : typeof body.parentId === 'string' && body.parentId.trim()
        ? [{ parentId: body.parentId.trim(), relationship: normalizeRelationship(body.guardianRelation), isPrimary: true }]
        : []

    if (parentEntries.length === 0) {
      throw new AppError(400, 'At least one parent or guardian must be linked before registering a student')
    }

    // Ensure at least one primary parent
    if (!parentEntries.some((p) => p.isPrimary)) {
      parentEntries[0] = { ...parentEntries[0], isPrimary: true }
    }

    // Duplicate student checks
    await assertStudentEmailUnique(tenantId, schoolId, email)
    const dupByAdmOrDob = await StudentModel.findOne({
      ...tenantFilter,
      $or: [
        { admissionNumber },
        ...(body.dateOfBirth
          ? [{
              firstName: new RegExp(`^${firstName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
              lastName: new RegExp(`^${lastName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
              dateOfBirth: new RegExp(`^${String(body.dateOfBirth).slice(0, 10)}`),
            }]
          : []),
      ],
    })
      .select('id firstName lastName admissionNumber class section')
      .lean()

    if (dupByAdmOrDob) {
      throw new AppError(
        409,
        `Duplicate student detected: ${dupByAdmOrDob.firstName} ${dupByAdmOrDob.lastName} (${dupByAdmOrDob.admissionNumber}) already exists in Class ${dupByAdmOrDob.class}-${dupByAdmOrDob.section}.`,
        'DUPLICATE_STUDENT',
        { existingStudentId: dupByAdmOrDob.id },
      )
    }

    const regSource = (body.registrationSource ?? {}) as {
      mode?: 'enquiry' | 'admission' | 'direct'
      admissionId?: string
      linkedEnquiryId?: string
    }
    const mode: 'enquiry' | 'admission' | 'direct' =
      regSource.mode === 'enquiry' || regSource.mode === 'admission' ? regSource.mode : 'direct'
    const sourceRecordId = regSource.admissionId || regSource.linkedEnquiryId || (typeof body.admissionId === 'string' ? body.admissionId : undefined)

    const now = new Date().toISOString()
    const actor = actorLabel(req)
    const studentId = `stu-${uuidv4().slice(0, 8)}`
    const createdParentIds: string[] = []
    let createdEnquiryId: string | null = null
    let createdStudent = false

    const rollbackStandalone = async () => {
      if (createdStudent) {
        await StudentParentLinkModel.deleteMany({ studentId }).catch(() => undefined)
        await StudentModel.deleteOne({ id: studentId }).catch(() => undefined)
      }
      if (createdEnquiryId) {
        await AdmissionModel.deleteOne({ id: createdEnquiryId }).catch(() => undefined)
      }
      for (const pId of createdParentIds) {
        await ParentModel.deleteOne({ id: pId }).catch(() => undefined)
      }
    }

    const result = await runWithOptionalTransaction(async (session: ClientSession | undefined) => {
      // 1. Resolve or create parents
      const resolvedParents: Array<{
        parent: Record<string, unknown>
        relationship: ParentRelationshipType
        isPrimary: boolean
        notes?: string
      }> = []

      for (const entry of parentEntries) {
        const relationship = normalizeRelationship(entry.relationship || entry.newParent?.relationship)
        if (entry.parentId) {
          const existingParent = await ParentModel.findOne({ id: entry.parentId, ...tenantFilter })
            .session(session ?? null)
            .lean()
          if (!existingParent) {
            throw new AppError(404, `Selected parent (${entry.parentId}) was not found`)
          }
          resolvedParents.push({
            parent: existingParent as unknown as Record<string, unknown>,
            relationship,
            isPrimary: Boolean(entry.isPrimary),
            notes: entry.notes,
          })
        } else if (entry.newParent) {
          const np = entry.newParent
          const nameParts =
            np.firstName && np.lastName !== undefined
              ? { firstName: String(np.firstName).trim(), lastName: String(np.lastName).trim() }
              : splitFullName(String(np.fullName || ''))
          if (!nameParts.firstName) {
            throw new AppError(400, 'Parent full name is required')
          }
          const npEmail = String(np.email || '').trim().toLowerCase()
          const npPhone = String(np.phone || '').trim()
          if (!npEmail || !isValidEmail(npEmail)) {
            throw new AppError(400, 'Valid parent email address is required')
          }
          if (!npPhone || npPhone.length < 7) {
            throw new AppError(400, 'Valid parent mobile number is required')
          }

          const newParentDoc = withTimestamps({
            id: `par-${uuidv4().slice(0, 8)}`,
            tenantId,
            schoolId,
            firstName: nameParts.firstName,
            lastName: nameParts.lastName || 'Guardian',
            email: npEmail,
            phone: npPhone,
            alternatePhone: np.alternatePhone ? String(np.alternatePhone).trim() : undefined,
            emergencyContact: np.emergencyContact ? String(np.emergencyContact).trim() : undefined,
            relation: relationship,
            occupation: np.occupation ? String(np.occupation).trim() : undefined,
            childrenIds: [],
            childrenNames: [],
            address: String(np.address || body.address || '').trim() || 'Not provided',
            city: String(np.city || body.city || 'Bangalore').trim(),
            state: String(np.state || body.state || 'Karnataka').trim(),
            pincode: String(np.pincode || body.pincode || '560001').trim(),
            status: 'active' as const,
          })
          await ParentModel.create([newParentDoc], session ? { session } : undefined)
          createdParentIds.push(newParentDoc.id)
          resolvedParents.push({
            parent: newParentDoc as unknown as Record<string, unknown>,
            relationship,
            isPrimary: Boolean(entry.isPrimary),
            notes: entry.notes,
          })
        }
      }

      if (resolvedParents.length === 0) {
        throw new AppError(400, 'At least one valid parent or guardian is required')
      }

      const primaryEntry = resolvedParents.find((r) => r.isPrimary) ?? resolvedParents[0]
      const primaryParent = primaryEntry.parent
      const primaryParentName = `${String(primaryParent.firstName ?? '')} ${String(primaryParent.lastName ?? '')}`.trim()

      // 2. Resolve or create linked Enquiry / Admission
      let linkedAdmission = sourceRecordId
        ? await AdmissionModel.findOne({
            ...tenantFilter,
            $or: [{ id: sourceRecordId }, { enquiryId: sourceRecordId }],
          })
            .session(session ?? null)
            .lean()
        : null

      if (sourceRecordId && !linkedAdmission) {
        throw new AppError(404, 'Selected enquiry or admission record was not found')
      }
      if (linkedAdmission && (linkedAdmission.enrolledStudentId || linkedAdmission.status === 'enrolled')) {
        throw new AppError(409, 'This enquiry / admission has already been converted to a student record')
      }

      const year = new Date().getFullYear()
      let enquiryId = linkedAdmission?.enquiryId
      let applicationNumber = linkedAdmission?.applicationNumber
      let admissionId = linkedAdmission?.id
      let inheritedDocuments = linkedAdmission?.documentsReceived

      if (!linkedAdmission) {
        // Direct registration without existing enquiry -> create a genuine direct enquiry record (no fake approvals)
        const directEnqId = `adm-${uuidv4().slice(0, 8)}`
        const directEnqNumber = `ENQ-${year}-${uuidv4().slice(0, 5).toUpperCase()}`
        const directEnqDoc = withTimestamps({
          id: directEnqId,
          tenantId,
          schoolId,
          enquiryId: directEnqNumber,
          applicantFirstName: firstName,
          applicantLastName: lastName,
          dateOfBirth: body.dateOfBirth ? String(body.dateOfBirth) : '',
          gender: (body.gender ? String(body.gender) : 'other') as 'male' | 'female' | 'other',
          applyingForClass: String(body.class || '1'),
          preferredAcademicYear: body.academicYear ? String(body.academicYear) : undefined,
          parentName: primaryParentName,
          parentEmail: String(primaryParent.email || email),
          parentPhone: String(primaryParent.phone || body.phone || ''),
          status: 'enrolled',
          source: 'direct_registration',
          enrollmentNumber: admissionNumber,
          enrollmentDate: String(body.enrollmentDate || now),
          allocatedClass: String(body.class || '1'),
          allocatedSection: String(body.section || 'A'),
          enrolledStudentId: studentId,
          enrolledParentId: String(primaryParent.id),
          convertedAt: now,
          convertedBy: actor,
          registrationMode: 'direct' as const,
          createdBy: actor,
          notes: 'Auto-created from Direct Student Registration',
        })
        await AdmissionModel.create([directEnqDoc], session ? { session } : undefined)
        createdEnquiryId = directEnqId
        enquiryId = directEnqNumber
        admissionId = directEnqId
      }

      // 3. Create Student
      const cleanStudentData: Record<string, unknown> = { ...body }
      delete cleanStudentData.parents
      delete cleanStudentData.registrationSource
      delete cleanStudentData.id
      delete cleanStudentData._id

      const allocatedClass = String(cleanStudentData.class || linkedAdmission?.applyingForClass || '').trim()
      const allocatedSection = String(cleanStudentData.section || 'A').trim()
      const allocatedYear = String(cleanStudentData.academicYear || linkedAdmission?.preferredAcademicYear || '').trim()
      const resolvedTeacher = allocatedClass
        ? await resolveClassTeacher(
            { tenantId, schoolId },
            { academicYear: allocatedYear, className: allocatedClass, sectionName: allocatedSection },
          )
        : { configured: false, teacherId: undefined, teacherName: undefined }

      const studentDoc = withTimestamps({
        ...cleanStudentData,
        id: studentId,
        tenantId,
        schoolId,
        firstName,
        lastName,
        email,
        class: allocatedClass || cleanStudentData.class,
        section: allocatedSection || cleanStudentData.section,
        academicYear: allocatedYear || cleanStudentData.academicYear,
        classTeacherId: cleanStudentData.classTeacherId || resolvedTeacher.teacherId,
        classTeacherName: cleanStudentData.classTeacherName || resolvedTeacher.teacherName,
        admissionNumber,
        studentCode: String(body.studentCode || admissionNumber),
        rollNumber,
        status: String(body.status || 'active'),
        enrollmentDate: body.enrollmentDate ? String(body.enrollmentDate) : now,
        parentId: String(primaryParent.id),
        parentName: primaryParentName,
        guardianName: body.guardianName ? String(body.guardianName) : primaryParentName,
        guardianPhone: body.guardianPhone ? String(body.guardianPhone) : String(primaryParent.phone || ''),
        guardianRelation: primaryEntry.relationship,
        country: cleanStudentData.country || linkedAdmission?.country,
        countryCode: cleanStudentData.countryCode || linkedAdmission?.countryCode,
        stateCode: cleanStudentData.stateCode || linkedAdmission?.stateCode,
        cityId: cleanStudentData.cityId || linkedAdmission?.cityId,
        academicHistory: cleanStudentData.academicHistory ?? linkedAdmission?.academicHistory,
        admissionId,
        enquiryId,
        applicationNumber,
        registrationMode: mode,
        createdBy: actor,
        documents: cleanStudentData.documents ?? inheritedDocuments,
      })

      await StudentModel.create([studentDoc], session ? { session } : undefined)
      createdStudent = true

      // 4. Create StudentParentLink records + update Parent.childrenIds/childrenNames
      for (const item of resolvedParents) {
        await upsertStudentParentLink(
          {
            tenantId,
            schoolId,
            studentId,
            parentId: String(item.parent.id),
            relationship: item.relationship,
            isPrimary: item.isPrimary,
            notes: item.notes,
            linkedBy: actor,
          },
          session,
        )
        await syncParentChildrenCache(tenantId, schoolId, String(item.parent.id), session)
      }

      if (body.targetFamilyId !== '__separate__') {
        const fam = await ensureFamilyForVerifiedParent(
          { tenantId, schoolId },
          {
            parentId: String(primaryParent.id),
            studentId,
            admissionId,
            targetFamilyId: body.targetFamilyId ? String(body.targetFamilyId) : undefined,
            actor,
            session,
          },
        )
        for (const extraParent of resolvedParents.slice(1)) {
          await ensureFamilyForVerifiedParent(
            { tenantId, schoolId },
            {
              parentId: String(extraParent.parent.id),
              studentId,
              admissionId,
              targetFamilyId: fam?.id,
              actor,
              session,
            },
          )
        }
      }

      // 5. Mark linked enquiry/admission as converted AFTER successful registration
      if (linkedAdmission) {
        await AdmissionModel.updateOne(
          { id: linkedAdmission.id },
          {
            $set: {
              status: 'enrolled',
              enrolledStudentId: studentId,
              enrolledParentId: String(primaryParent.id),
              enrollmentNumber: linkedAdmission.enrollmentNumber || admissionNumber,
              enrollmentDate: linkedAdmission.enrollmentDate || String(body.enrollmentDate || now),
              allocatedClass: String(body.class || linkedAdmission.applyingForClass),
              allocatedSection: String(body.section || 'A'),
              convertedAt: now,
              convertedBy: actor,
              registrationMode: mode,
              updatedAt: now,
            },
          },
          { session },
        )
      }

      return {
        student: studentDoc,
        enquiryId,
        admissionId,
        applicationNumber,
        resolvedParents,
      }
    }, rollbackStandalone)

    // Side effects outside DB transaction (timeline, audit logs, student portal user, cache)
    await ensureStudentUser({
      id: studentId,
      tenantId,
      schoolId,
      email,
      firstName,
      lastName,
    })

    await createStudentTimelineEvent({
      tenantId,
      schoolId,
      studentId,
      type: 'admission',
      title: mode === 'direct' && !sourceRecordId ? 'Direct enquiry created' : mode === 'admission' ? 'Imported from admission' : 'Linked existing enquiry',
      description: `Reference ${result.enquiryId || result.admissionId}${result.applicationNumber ? ` · App ${result.applicationNumber}` : ''}`,
      occurredAt: now,
      recordedBy: actor,
      metadata: { admissionId: result.admissionId, enquiryId: result.enquiryId, mode },
    })

    await createStudentTimelineEvent({
      tenantId,
      schoolId,
      studentId,
      type: 'enrollment',
      title: 'Student registered',
      description: `Class ${String(body.class || '—')}-${String(body.section || '—')} · ${admissionNumber}`,
      occurredAt: String(body.enrollmentDate || now),
      recordedBy: actor,
    })

    if (body.class && body.section) {
      try {
        await synchronizeAcademicEnrollment(req, studentId, {
          class: body.class,
          section: body.section,
          academicYear: body.academicYear,
          coreSubjects: body.coreSubjects,
          electiveSubjects: body.electiveSubjects,
          subjects: body.subjects,
          changeType: 'initial',
        })
      } catch {
        // Allow registration even if class subjects are not yet configured in Setup
      }
    }

    await recordRelationshipAudit(
      req,
      { tenantId, schoolId },
      'register_student',
      `Registered student ${firstName} ${lastName} (${admissionNumber}) via ${mode} with ${result.resolvedParents.length} linked parent(s)`,
    )

    await Promise.all([
      cacheDelPattern('cache:*/school/students*'),
      cacheDelPattern('cache:*/school/parents*'),
      cacheDelPattern('cache:*/school/admissions*'),
      cacheDelPattern('cache:*/school/stats*'),
    ])

    return result.student
  },
}
