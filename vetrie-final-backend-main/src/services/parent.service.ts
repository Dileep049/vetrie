import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { AdmissionModel } from '../models/Admission.js'
import { CampusTourModel } from '../models/CampusTour.js'
import { FamilyModel } from '../models/Family.js'
import { ParentModel } from '../models/Parent.js'
import { ParentVisitModel } from '../models/ParentVisit.js'
import { StudentModel } from '../models/Student.js'
import { StudentParentLinkModel } from '../models/StudentParentLink.js'
import { AppError, paginate, parseListQuery, sortItems } from '../utils/response.js'
import {
  matchesIdExact,
  matchesPhone,
  matchesTextPartial,
  resolveAllowlistedSearchBy,
} from '../utils/fieldSearch.js'
import { cacheDelPattern } from '../config/redis.js'
import { createEntityService } from './base/entity.service.js'
import {
  findDuplicateParents,
  getLinkedStudentsForParent,
  normalizeRelationship,
  recordRelationshipAudit,
  syncParentChildrenCache,
  syncStudentPrimaryParentCache,
  upsertStudentParentLink,
} from './studentParentLink.service.js'
import { ensureFamilyForVerifiedParent } from './family.service.js'

const PARENT_SEARCH_FIELDS = new Set(['all', 'id', 'parentId', 'parentName', 'phone', 'email'])

const base = createEntityService({
  model: ParentModel,
  resource: 'parents',
  searchKeys: ['firstName', 'lastName', 'email', 'phone', 'alternatePhone'],
})

export const parentService = {
  ...base,

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const { page, limit, search, searchBy: rawSearchBy, sortBy, sortOrder, status } = parseListQuery(query)
    const tenantFilter = buildTenantFilter(req)
    if (req.user?.role !== 'super_admin' && !tenantFilter.tenantId) {
      throw new AppError(403, 'Tenant scope required')
    }

    const filter: Record<string, unknown> = { ...tenantFilter }
    if (status) filter.status = status

    let items = (await ParentModel.find(filter).lean()) as unknown as Record<string, unknown>[]

    if (search) {
      const q = search.toLowerCase()
      const searchBy = resolveAllowlistedSearchBy(rawSearchBy ?? query.searchBy, PARENT_SEARCH_FIELDS)
      items = items.filter((p) => {
        const fullName = `${String(p.firstName ?? '')} ${String(p.lastName ?? '')}`.trim()
        switch (searchBy) {
          case 'id':
          case 'parentId':
            return matchesIdExact(p.id, q)
          case 'parentName':
            return matchesTextPartial(fullName, q)
          case 'phone':
            return matchesPhone(p.phone, q) || matchesPhone(p.alternatePhone, q) || matchesPhone(p.emergencyContact, q)
          case 'email':
            return matchesTextPartial(p.email, q)
          default:
            return (
              matchesIdExact(p.id, q) ||
              matchesTextPartial(fullName, q) ||
              matchesPhone(p.phone, q) ||
              matchesPhone(p.alternatePhone, q) ||
              matchesTextPartial(p.email, q) ||
              matchesTextPartial(p.occupation, q)
            )
        }
      })
    }

    const normalizedSort = sortBy === 'name' ? 'firstName' : sortBy
    items = sortItems(items, normalizedSort, sortOrder as 'asc' | 'desc')
    return paginate(items, page, limit)
  },

  async checkDuplicates(req: AuthRequest, query: Record<string, unknown> = {}) {
    const tenantFilter = buildTenantFilter(req)
    const matches = await findDuplicateParents(tenantFilter, {
      phone: typeof query.phone === 'string' ? query.phone : undefined,
      alternatePhone: typeof query.alternatePhone === 'string' ? query.alternatePhone : undefined,
      email: typeof query.email === 'string' ? query.email : undefined,
      excludeId: typeof query.excludeId === 'string' ? query.excludeId : undefined,
    })
    return { matches }
  },

  async create(req: AuthRequest, body: Record<string, unknown>) {
    const created = await base.create(req, body)
    const createdObj = Array.isArray(created) ? created[0] : created
    if (createdObj?.id && createdObj?.schoolId) {
      await ensureFamilyForVerifiedParent(
        { tenantId: String(createdObj.tenantId || ''), schoolId: String(createdObj.schoolId) },
        {
          parentId: String(createdObj.id),
          targetFamilyId: body.targetFamilyId && body.targetFamilyId !== '__separate__'
            ? String(body.targetFamilyId)
            : undefined,
          actor: req.user?.email || req.user?.sub || 'System',
        },
      )
    }
    await cacheDelPattern('cache:*/school/families*')
    return created
  },

  async getProfile(req: AuthRequest, id: string) {
    const tenantFilter = buildTenantFilter(req)
    const parent = await ParentModel.findOne({ id, ...tenantFilter }).lean()
    if (!parent) throw new AppError(404, 'Parent not found')

    if (!parent.familyId && parent.schoolId) {
      await ensureFamilyForVerifiedParent(
        { tenantId: parent.tenantId, schoolId: parent.schoolId },
        { parentId: parent.id, actor: 'Profile Sync' },
      )
    }

    const refreshedParent = (await ParentModel.findOne({ id, ...tenantFilter }).lean()) || parent
    const children = await getLinkedStudentsForParent(tenantFilter, id)

    const family = refreshedParent.familyId
      ? await FamilyModel.findOne({ ...tenantFilter, id: refreshedParent.familyId }).lean()
      : await FamilyModel.findOne({ ...tenantFilter, parentIds: id }).lean()

    const [coParents, familyStudents, familyAdmissions, directVisits, tours] = await Promise.all([
      family?.parentIds?.length
        ? ParentModel.find({ ...tenantFilter, id: { $in: family.parentIds } })
            .select('id firstName lastName relation phone email status')
            .lean()
        : Promise.resolve([]),
      family?.studentIds?.length
        ? StudentModel.find({ ...tenantFilter, id: { $in: family.studentIds } })
            .select('id firstName lastName class section status academicYear admissionNumber studentCode')
            .lean()
        : Promise.resolve([]),
      family?.admissionIds?.length
        ? AdmissionModel.find({ ...tenantFilter, id: { $in: family.admissionIds } })
            .select('id enquiryId applicationNumber applicantFirstName applicantLastName applyingForClass status')
            .lean()
        : AdmissionModel.find({
            ...tenantFilter,
            $or: [
              ...(refreshedParent.email ? [{ parentEmail: refreshedParent.email.toLowerCase() }] : []),
              ...(refreshedParent.phone ? [{ parentPhone: refreshedParent.phone }] : []),
            ],
          })
            .select('id enquiryId applicationNumber applicantFirstName applicantLastName applyingForClass status')
            .limit(20)
            .lean(),
      ParentVisitModel.find({
        ...tenantFilter,
        $or: [
          { parentId: id },
          ...(family?.id ? [{ familyId: family.id }] : []),
        ],
      })
        .sort({ visitDate: -1, createdAt: -1 })
        .limit(50)
        .lean(),
      CampusTourModel.find({
        ...tenantFilter,
        $or: [
          { 'participants.parentId': id },
          ...(family?.id ? [{ 'participants.familyId': family.id }] : []),
        ],
      })
        .sort({ visitDate: -1 })
        .limit(30)
        .lean(),
    ])

    const role = String(req.user?.role || '').toLowerCase()
    const isParentViewer = role === 'parent'

    const studentIdsLinked = new Set(children.map((c) => c.studentId))
    const communicationHistory = children.flatMap((c) => [])
    const linkedStudentDocs = studentIdsLinked.size
      ? await StudentModel.find({ ...tenantFilter, id: { $in: [...studentIdsLinked] } })
          .select('id firstName lastName communicationHistory')
          .lean()
      : []
    for (const s of linkedStudentDocs) {
      for (const entry of s.communicationHistory || []) {
        communicationHistory.push({
          ...entry,
          studentId: s.id,
          studentName: `${s.firstName} ${s.lastName}`.trim(),
        } as never)
      }
    }

    const campusVisits = [
      ...directVisits.map((v) => ({
        id: v.id,
        kind: 'individual' as const,
        title: v.purpose.replace(/_/g, ' '),
        visitDate: v.visitDate,
        visitTime: v.visitTime,
        status: v.status,
        purpose: v.purpose,
        studentName: v.studentName,
        assignedCreName: v.assignedCreName,
        assignedStaffName: v.assignedStaffName,
        meetingLocation: v.meetingLocation,
        notes: isParentViewer ? undefined : (v.additionalNotes || v.feedback),
      })),
      ...tours.flatMap((t) =>
        (t.participants || [])
          .filter((p) => (p as { parentId?: string }).parentId === id || (family?.id && (p as { familyId?: string }).familyId === family.id))
          .map((p) => ({
            id: `${t.id}:${p.admissionId || (p as { participantId?: string }).participantId || 'part'}`,
            tourId: t.id,
            kind: 'tour' as const,
            title: t.title,
            visitDate: t.visitDate,
            visitTime: t.visitTime,
            status: (p as { status?: string }).status || t.status,
            studentName: p.applicantName,
            assignedCreName: (t as { assignedCreName?: string }).assignedCreName || t.guideName,
            meetingLocation: t.meetingPoint,
            notes: isParentViewer ? undefined : (p as { visitNotes?: string }).visitNotes,
          })),
      ),
    ].sort((a, b) => new Date(b.visitDate).getTime() - new Date(a.visitDate).getTime())

    const enrolledKids = familyStudents.filter((s) => s.status === 'active')
    const formerKids = familyStudents.filter((s) => s.status !== 'active')
    const pipelineKids = familyAdmissions.filter((a) => a.status !== 'enrolled')

    return {
      parent: refreshedParent,
      children,
      family: family
        ? {
            id: family.id,
            familyCode: family.familyCode,
            familyName: family.familyName,
            status: family.status,
            parents: coParents,
            totalChildren: (isParentViewer ? children.length : familyStudents.length) + pipelineKids.length,
            currentlyEnrolledChildren: isParentViewer ? children.filter((c) => c.status === 'active').length : enrolledKids.length,
            pipelineChildrenCount: pipelineKids.length,
            formerStudentsCount: isParentViewer ? children.filter((c) => c.status !== 'active').length : formerKids.length,
            pipelineAdmissions: pipelineKids,
            formerStudents: isParentViewer ? [] : formerKids,
          }
        : null,
      campusVisits,
      communicationHistory,
    }
  },

  async linkStudent(req: AuthRequest, parentId: string, body: Record<string, unknown>) {
    if (!req.user || !['super_admin', 'admin', 'principal', 'hr', 'cre', 'crm'].includes(req.user.role)) {
      throw new AppError(403, 'Not allowed to link students to parent')
    }
    const tenantFilter = buildTenantFilter(req)
    const parent = await ParentModel.findOne({ id: parentId, ...tenantFilter }).lean()
    if (!parent) throw new AppError(404, 'Parent not found')

    const studentId = String(body.studentId || '').trim()
    if (!studentId) throw new AppError(400, 'studentId is required')
    const student = await StudentModel.findOne({ id: studentId, ...tenantFilter }).lean()
    if (!student) throw new AppError(404, 'Student not found')

    const relationship = normalizeRelationship(body.relationship || parent.relation)
    const isPrimary = Boolean(body.isPrimary)
    const linkId = await upsertStudentParentLink({
      tenantId: String(parent.tenantId),
      schoolId: String(parent.schoolId),
      studentId,
      parentId,
      relationship,
      isPrimary,
      notes: body.notes ? String(body.notes) : undefined,
      linkedBy: req.user.email || req.user.sub || 'System',
    })

    await syncParentChildrenCache(String(parent.tenantId), String(parent.schoolId), parentId)
    await syncStudentPrimaryParentCache(String(parent.tenantId), String(parent.schoolId), studentId)
    await ensureFamilyForVerifiedParent(
      { tenantId: String(parent.tenantId), schoolId: String(parent.schoolId) },
      { parentId, studentId, actor: req.user.email || req.user.sub || 'System' },
    )

    await recordRelationshipAudit(
      req,
      { tenantId: String(parent.tenantId), schoolId: String(parent.schoolId) },
      'parent_link_student',
      `Linked student ${student.firstName} ${student.lastName} (${studentId}) to parent ${parent.firstName} ${parent.lastName} (${parentId}) via link ${linkId}`,
    )

    await Promise.all([
      cacheDelPattern('cache:*/school/parents*'),
      cacheDelPattern('cache:*/school/students*'),
      cacheDelPattern('cache:*/school/families*'),
    ])
    return this.getProfile(req, parentId)
  },

  async updateChildRelationship(req: AuthRequest, parentId: string, linkId: string, body: Record<string, unknown>) {
    if (!req.user || !['super_admin', 'admin', 'principal', 'hr', 'cre', 'crm'].includes(req.user.role)) {
      throw new AppError(403, 'Not allowed to update parent-child relationship')
    }
    const tenantFilter = buildTenantFilter(req)
    const link = await StudentParentLinkModel.findOne({ id: linkId, parentId, ...tenantFilter })
    if (!link) throw new AppError(404, 'Parent-student relationship link not found')

    const now = new Date().toISOString()
    if (body.relationship !== undefined) {
      link.relationship = normalizeRelationship(body.relationship)
    }
    if (body.isPrimary !== undefined) {
      const nextPrimary = Boolean(body.isPrimary)
      if (nextPrimary) {
        await StudentParentLinkModel.updateMany(
          { tenantId: link.tenantId, schoolId: link.schoolId, studentId: link.studentId, isPrimary: true },
          { $set: { isPrimary: false, updatedAt: now } },
        )
      }
      link.isPrimary = nextPrimary
    }
    link.updatedAt = now
    await link.save()

    await syncParentChildrenCache(link.tenantId, link.schoolId, parentId)
    await syncStudentPrimaryParentCache(link.tenantId, link.schoolId, link.studentId)
    await recordRelationshipAudit(
      req,
      { tenantId: link.tenantId, schoolId: link.schoolId },
      'update_child_relationship',
      `Updated relationship ${link.relationship} for student ${link.studentId} on parent ${parentId}`,
    )

    await Promise.all([
      cacheDelPattern('cache:*/school/parents*'),
      cacheDelPattern('cache:*/school/students*'),
      cacheDelPattern('cache:*/school/families*'),
    ])
    return this.getProfile(req, parentId)
  },

  async unlinkStudent(req: AuthRequest, parentId: string, linkIdOrStudentId: string) {
    if (!req.user || !['super_admin', 'admin', 'principal', 'hr'].includes(req.user.role)) {
      throw new AppError(403, 'Not allowed to unlink students from parent')
    }
    const tenantFilter = buildTenantFilter(req)
    const link = await StudentParentLinkModel.findOne({
      ...tenantFilter,
      parentId,
      $or: [{ id: linkIdOrStudentId }, { studentId: linkIdOrStudentId }],
    }).lean()
    if (!link) throw new AppError(404, 'Parent-student link not found')

    const studentLinksCount = await StudentParentLinkModel.countDocuments({
      tenantId: link.tenantId,
      schoolId: link.schoolId,
      studentId: link.studentId,
    })
    if (studentLinksCount <= 1) {
      throw new AppError(400, 'Cannot unlink the only remaining parent from this student')
    }

    await StudentParentLinkModel.deleteOne({ id: link.id })
    await syncParentChildrenCache(link.tenantId, link.schoolId, parentId)
    await syncStudentPrimaryParentCache(link.tenantId, link.schoolId, link.studentId)
    await recordRelationshipAudit(
      req,
      { tenantId: link.tenantId, schoolId: link.schoolId },
      'parent_unlink_student',
      `Unlinked student ${link.studentId} from parent ${parentId}`,
    )

    await Promise.all([
      cacheDelPattern('cache:*/school/parents*'),
      cacheDelPattern('cache:*/school/students*'),
      cacheDelPattern('cache:*/school/families*'),
    ])
    return this.getProfile(req, parentId)
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const updated = await base.update(req, id, body)
    const updatedObj = Array.isArray(updated) ? updated[0] : updated
    const links = await StudentParentLinkModel.find({ ...tenantFilter, parentId: id }).lean()
    const studentIds = [...new Set(links.map((l) => l.studentId))]
    for (const stId of studentIds) {
      await syncStudentPrimaryParentCache(
        String(updatedObj?.tenantId || tenantFilter.tenantId || ''),
        String(updatedObj?.schoolId || tenantFilter.schoolId || ''),
        stId,
      )
    }
    if (updatedObj?.schoolId) {
      await ensureFamilyForVerifiedParent(
        { tenantId: String(updatedObj.tenantId || tenantFilter.tenantId || ''), schoolId: String(updatedObj.schoolId) },
        { parentId: id, actor: req.user?.email || req.user?.sub || 'System' },
      )
    }
    await Promise.all([
      cacheDelPattern('cache:*/school/parents*'),
      cacheDelPattern('cache:*/school/students*'),
      cacheDelPattern('cache:*/school/families*'),
    ])
    return updated
  },

  async remove(req: AuthRequest, id: string) {
    const tenantFilter = buildTenantFilter(req)
    const parent = await ParentModel.findOne({ id, ...tenantFilter }).lean()
    if (!parent) throw new AppError(404, 'Parent not found')

    const links = await StudentParentLinkModel.find({ ...tenantFilter, parentId: id }).lean()
    const directStudents = await StudentModel.find({ ...tenantFilter, parentId: id }).select('id').lean()
    const linkedCount = new Set([...links.map((l) => l.studentId), ...directStudents.map((s) => s.id)]).size

    if (linkedCount > 0 && req.query.force !== 'true') {
      throw new AppError(
        409,
        `Cannot delete parent while linked to ${linkedCount} student(s). Unlink or reassign students first.`,
        'LINKED_RECORD_EXISTS',
        { linkedCount },
      )
    }

    const affectedStudentIds = [...new Set([...links.map((l) => l.studentId), ...directStudents.map((s) => s.id)])]
    await StudentParentLinkModel.deleteMany({ ...tenantFilter, parentId: id })
    await FamilyModel.updateMany(
      { schoolId: parent.schoolId, parentIds: id },
      { $pull: { parentIds: id }, $set: { updatedAt: new Date().toISOString() } },
    )
    await base.remove(req, id)

    for (const stId of affectedStudentIds) {
      await syncStudentPrimaryParentCache(String(parent.tenantId), String(parent.schoolId), stId)
    }
    await recordRelationshipAudit(
      req,
      { tenantId: String(parent.tenantId), schoolId: String(parent.schoolId) },
      'delete_parent',
      `Deleted parent ${parent.firstName} ${parent.lastName} (${id})`,
    )
    await cacheDelPattern('cache:*/school/*')
  },
}
