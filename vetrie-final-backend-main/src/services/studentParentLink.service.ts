import { v4 as uuidv4 } from 'uuid'
import type { ClientSession } from 'mongoose'
import type { AuthRequest } from '../middleware/auth.js'
import { AdmissionModel } from '../models/Admission.js'
import { AuditLogModel } from '../models/AuditLog.js'
import { ParentModel } from '../models/Parent.js'
import { StudentModel } from '../models/Student.js'
import {
  StudentParentLinkModel,
  type ParentRelationshipType,
} from '../models/StudentParentLink.js'
import { withTimestamps } from '../models/base.js'
import { logger } from '../config/logger.js'
import { AppError } from '../utils/response.js'

const VALID_RELATIONS = new Set<ParentRelationshipType>(['father', 'mother', 'guardian', 'other'])

export function normalizeRelationship(raw: unknown): ParentRelationshipType {
  const val = String(raw || 'guardian').trim().toLowerCase()
  return VALID_RELATIONS.has(val as ParentRelationshipType)
    ? (val as ParentRelationshipType)
    : 'guardian'
}

export function normalizeDigits(raw: unknown): string {
  return String(raw ?? '').replace(/\D/g, '')
}

export async function recordRelationshipAudit(
  req: AuthRequest | undefined,
  scope: { tenantId: string; schoolId?: string },
  action: string,
  details: string,
): Promise<void> {
  try {
    await AuditLogModel.create(
      withTimestamps({
        id: `aud-${uuidv4().slice(0, 8)}`,
        tenantId: scope.tenantId,
        schoolId: scope.schoolId,
        userId: req?.user?.sub || 'system',
        userName: req?.user?.email || req?.user?.sub || 'System',
        action,
        module: 'student_parent_links',
        details,
      }),
    )
  } catch (err) {
    logger.warn('Failed to write student-parent audit log', err)
  }
}

export async function findDuplicateParents(
  tenantFilter: Record<string, unknown>,
  input: { phone?: string; alternatePhone?: string; email?: string; excludeId?: string },
) {
  const qEmail = String(input.email || '').trim().toLowerCase()
  const qPhones = [normalizeDigits(input.phone), normalizeDigits(input.alternatePhone)].filter(
    (d) => d.length >= 6,
  )

  if (!qEmail && qPhones.length === 0) return []

  const filter: Record<string, unknown> = { ...tenantFilter }
  if (input.excludeId) filter.id = { $ne: input.excludeId }

  const candidates = await ParentModel.find(filter).lean()
  return candidates.filter((p) => {
    const emailMatch = qEmail && String(p.email || '').trim().toLowerCase() === qEmail
    const existingDigits = [normalizeDigits(p.phone), normalizeDigits(p.alternatePhone)].filter(
      (d) => d.length >= 6,
    )
    const phoneMatch = qPhones.some((q) =>
      existingDigits.some((e) => e === q || (e.length >= 10 && q.length >= 10 && e.slice(-10) === q.slice(-10))),
    )
    return Boolean(emailMatch || phoneMatch)
  })
}

export async function syncStudentPrimaryParentCache(
  tenantId: string,
  schoolId: string,
  studentId: string,
  session?: ClientSession,
): Promise<void> {
  const links = await StudentParentLinkModel.find({ tenantId, schoolId, studentId })
    .sort({ isPrimary: -1, linkedAt: 1 })
    .session(session ?? null)
    .lean()

  if (links.length === 0) {
    await StudentModel.updateOne(
      { id: studentId, tenantId, schoolId },
      { $unset: { parentId: '', parentName: '', guardianRelation: '' }, $set: { updatedAt: new Date().toISOString() } },
      { session },
    )
    return
  }

  const primary = links.find((l) => l.isPrimary) ?? links[0]
  if (!primary.isPrimary) {
    await StudentParentLinkModel.updateOne(
      { id: primary.id },
      { $set: { isPrimary: true, updatedAt: new Date().toISOString() } },
      { session },
    )
  }

  const parent = await ParentModel.findOne({ id: primary.parentId, tenantId, schoolId })
    .session(session ?? null)
    .lean()

  if (!parent) return
  const parentName = `${parent.firstName ?? ''} ${parent.lastName ?? ''}`.trim()
  await StudentModel.updateOne(
    { id: studentId, tenantId, schoolId },
    {
      $set: {
        parentId: parent.id,
        parentName,
        guardianName: parentName,
        guardianPhone: parent.phone,
        guardianRelation: primary.relationship,
        updatedAt: new Date().toISOString(),
      },
    },
    { session },
  )
}

export async function syncParentChildrenCache(
  tenantId: string,
  schoolId: string,
  parentId: string,
  session?: ClientSession,
): Promise<void> {
  const links = await StudentParentLinkModel.find({ tenantId, schoolId, parentId })
    .session(session ?? null)
    .lean()
  const studentIds = [...new Set(links.map((l) => l.studentId).filter(Boolean))]
  const students = studentIds.length
    ? await StudentModel.find({ id: { $in: studentIds }, tenantId, schoolId })
        .select('id firstName lastName')
        .session(session ?? null)
        .lean()
    : []
  const byId = new Map(students.map((s) => [s.id, `${s.firstName ?? ''} ${s.lastName ?? ''}`.trim()]))
  const childrenIds = studentIds.filter((id) => byId.has(id))
  const childrenNames = childrenIds.map((id) => byId.get(id) || id)

  await ParentModel.updateOne(
    { id: parentId, tenantId, schoolId },
    {
      $set: {
        childrenIds,
        childrenNames,
        updatedAt: new Date().toISOString(),
      },
    },
    { session },
  )
}

export interface UpsertStudentParentLinkInput {
  tenantId: string
  schoolId: string
  studentId: string
  parentId: string
  relationship: ParentRelationshipType
  isPrimary: boolean
  notes?: string
  linkedBy?: string
}

export async function upsertStudentParentLink(
  input: UpsertStudentParentLinkInput,
  session?: ClientSession,
) {
  const now = new Date().toISOString()
  if (input.isPrimary) {
    await StudentParentLinkModel.updateMany(
      { tenantId: input.tenantId, schoolId: input.schoolId, studentId: input.studentId, isPrimary: true },
      { $set: { isPrimary: false, updatedAt: now } },
      { session },
    )
  }

  const existing = await StudentParentLinkModel.findOne({
    schoolId: input.schoolId,
    studentId: input.studentId,
    parentId: input.parentId,
  })
    .session(session ?? null)
    .lean()

  if (existing) {
    await StudentParentLinkModel.updateOne(
      { id: existing.id },
      {
        $set: {
          relationship: input.relationship,
          isPrimary: input.isPrimary,
          notes: input.notes,
          updatedAt: now,
        },
      },
      { session },
    )
    return existing.id
  }

  const doc = withTimestamps({
    id: `spl-${uuidv4().slice(0, 8)}`,
    tenantId: input.tenantId,
    schoolId: input.schoolId,
    studentId: input.studentId,
    parentId: input.parentId,
    relationship: input.relationship,
    isPrimary: input.isPrimary,
    notes: input.notes,
    linkedBy: input.linkedBy,
    linkedAt: now,
  })
  await StudentParentLinkModel.create([doc], session ? { session } : undefined)
  return doc.id
}

export async function getLinkedParentsForStudent(
  tenantFilter: Record<string, unknown>,
  studentId: string,
) {
  const links = await StudentParentLinkModel.find({ ...tenantFilter, studentId })
    .sort({ isPrimary: -1, linkedAt: 1 })
    .lean()

  if (links.length === 0) return []
  const parentIds = [...new Set(links.map((l) => l.parentId))]
  const parents = await ParentModel.find({ ...tenantFilter, id: { $in: parentIds } }).lean()
  const parentMap = new Map(parents.map((p) => [p.id, p]))

  return links
    .map((l) => {
      const p = parentMap.get(l.parentId)
      if (!p) return null
      return {
        linkId: l.id,
        parentId: p.id,
        firstName: p.firstName,
        lastName: p.lastName,
        email: p.email,
        phone: p.phone,
        alternatePhone: p.alternatePhone,
        emergencyContact: p.emergencyContact,
        occupation: p.occupation,
        address: p.address,
        city: p.city,
        state: p.state,
        pincode: p.pincode,
        status: p.status,
        relationship: l.relationship,
        isPrimary: Boolean(l.isPrimary),
        linkedAt: l.linkedAt,
        linkedBy: l.linkedBy,
      }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
}

export async function getLinkedStudentsForParent(
  tenantFilter: Record<string, unknown>,
  parentId: string,
) {
  const parent = await ParentModel.findOne({ id: parentId, ...tenantFilter }).lean()
  if (!parent) throw new AppError(404, 'Parent not found')

  const links = await StudentParentLinkModel.find({ ...tenantFilter, parentId })
    .sort({ isPrimary: -1, linkedAt: 1 })
    .lean()

  const linkedStudentIds = new Set(links.map((l) => l.studentId))
  for (const cid of parent.childrenIds ?? []) {
    if (cid) linkedStudentIds.add(cid)
  }

  const students = linkedStudentIds.size
    ? await StudentModel.find({ ...tenantFilter, id: { $in: [...linkedStudentIds] } }).lean()
    : []
  const linkByStudentId = new Map(links.map((l) => [l.studentId, l]))

  return students.map((st) => {
    const link = linkByStudentId.get(st.id)
    return {
      linkId: link?.id,
      studentId: st.id,
      firstName: st.firstName,
      lastName: st.lastName,
      admissionNumber: st.admissionNumber,
      studentCode: st.studentCode,
      rollNumber: st.rollNumber,
      class: st.class,
      section: st.section,
      academicYear: st.academicYear,
      status: st.status,
      photographUrl: st.photographUrl || st.avatarUrl,
      relationship: link?.relationship || normalizeRelationship(parent.relation),
      isPrimary: link ? Boolean(link.isPrimary) : st.parentId === parentId,
      linkedAt: link?.linkedAt || st.createdAt,
    }
  })
}

/**
 * Idempotent startup migration:
 * - Ensures every existing Student.parentId and Parent.childrenIds relationship has a corresponding
 *   StudentParentLink document without modifying or deleting existing records.
 * - Backfills Student.enquiryId and Student.applicationNumber from linked Admission records when missing.
 */
export async function ensureStudentParentAndEnquiryLinks(): Promise<void> {
  try {
    const [students, parents, existingLinks, admissions] = await Promise.all([
      StudentModel.find({}).select('id tenantId schoolId parentId admissionId enquiryId applicationNumber guardianRelation').lean(),
      ParentModel.find({}).select('id tenantId schoolId relation childrenIds').lean(),
      StudentParentLinkModel.find({}).select('schoolId studentId parentId isPrimary').lean(),
      AdmissionModel.find({ enrolledStudentId: { $exists: true, $ne: null } })
        .select('id enquiryId applicationNumber enrolledStudentId')
        .lean(),
    ])

    const linkSet = new Set(existingLinks.map((l) => `${l.schoolId}|${l.studentId}|${l.parentId}`))
    const studentHasPrimary = new Set(
      existingLinks.filter((l) => l.isPrimary).map((l) => `${l.schoolId}|${l.studentId}`),
    )
    const parentById = new Map(parents.map((p) => [p.id, p]))
    const toInsert: Array<Record<string, unknown>> = []
    const now = new Date().toISOString()

    for (const st of students) {
      if (!st.parentId) continue
      const key = `${st.schoolId}|${st.id}|${st.parentId}`
      if (linkSet.has(key)) continue
      const p = parentById.get(st.parentId)
      if (!p) continue
      const spKey = `${st.schoolId}|${st.id}`
      const isPrimary = !studentHasPrimary.has(spKey)
      if (isPrimary) studentHasPrimary.add(spKey)
      linkSet.add(key)
      const entry: Record<string, unknown> = {
        id: `spl-${uuidv4().slice(0, 8)}`,
        tenantId: st.tenantId,
        schoolId: st.schoolId,
        studentId: st.id,
        parentId: p.id,
        relationship: normalizeRelationship(st.guardianRelation || p.relation),
        isPrimary,
        linkedBy: 'migration',
        linkedAt: now,
      }
      toInsert.push(withTimestamps(entry))
    }

    const studentById = new Map(students.map((s) => [s.id, s]))
    for (const p of parents) {
      for (const cid of p.childrenIds ?? []) {
        const key = `${p.schoolId}|${cid}|${p.id}`
        if (linkSet.has(key)) continue
        const st = studentById.get(cid)
        if (!st) continue
        const spKey = `${p.schoolId}|${cid}`
        const isPrimary = !studentHasPrimary.has(spKey)
        if (isPrimary) studentHasPrimary.add(spKey)
        linkSet.add(key)
        const entry: Record<string, unknown> = {
          id: `spl-${uuidv4().slice(0, 8)}`,
          tenantId: p.tenantId,
          schoolId: p.schoolId,
          studentId: cid,
          parentId: p.id,
          relationship: normalizeRelationship(p.relation),
          isPrimary,
          linkedBy: 'migration',
          linkedAt: now,
        }
        toInsert.push(withTimestamps(entry))
      }
    }

    if (toInsert.length > 0) {
      await StudentParentLinkModel.insertMany(toInsert, { ordered: false }).catch(() => undefined)
      logger.info(`Migrated ${toInsert.length} student-parent link record(s)`)
    }

    const admissionByStudent = new Map<string, (typeof admissions)[number]>()
    const admissionById = new Map(admissions.map((a) => [a.id, a]))
    for (const a of admissions) {
      if (a.enrolledStudentId) admissionByStudent.set(a.enrolledStudentId, a)
    }

    const bulkStudentUpdates = []
    for (const st of students) {
      if (st.enquiryId && st.applicationNumber) continue
      const adm =
        (st.admissionId ? admissionById.get(st.admissionId) : undefined) ||
        admissionByStudent.get(st.id)
      if (!adm) continue
      const patch: Record<string, unknown> = {}
      if (!st.admissionId && adm.id) patch.admissionId = adm.id
      if (!st.enquiryId && adm.enquiryId) patch.enquiryId = adm.enquiryId
      if (!st.applicationNumber && adm.applicationNumber) patch.applicationNumber = adm.applicationNumber
      if (Object.keys(patch).length > 0) {
        bulkStudentUpdates.push({
          updateOne: { filter: { id: st.id }, update: { $set: patch } },
        })
      }
    }
    if (bulkStudentUpdates.length > 0) {
      await StudentModel.bulkWrite(bulkStudentUpdates)
      logger.info(`Backfilled enquiry/application links for ${bulkStudentUpdates.length} student(s)`)
    }
  } catch (err) {
    logger.warn('Student-parent/enquiry migration warning (non-fatal)', err)
  }
}
