import { v4 as uuidv4 } from 'uuid'
import type { ClientSession } from 'mongoose'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter, resolveSchoolScope } from '../middleware/tenantScope.js'
import { AdmissionModel } from '../models/Admission.js'
import { AuditLogModel } from '../models/AuditLog.js'
import { FamilyModel, type IFamily } from '../models/Family.js'
import { ParentModel } from '../models/Parent.js'
import { ParentVisitModel } from '../models/ParentVisit.js'
import { StudentModel } from '../models/Student.js'
import { StudentParentLinkModel } from '../models/StudentParentLink.js'
import { withTimestamps } from '../models/base.js'
import { cacheDelPattern } from '../config/redis.js'
import { AppError, paginate, parseListQuery, sortItems } from '../utils/response.js'
import { normalizeDigits, normalizeRelationship, syncParentChildrenCache, syncStudentPrimaryParentCache, upsertStudentParentLink } from './studentParentLink.service.js'
import { logger } from '../config/logger.js'

const FAMILY_MANAGE_ROLES = new Set(['super_admin', 'admin', 'principal', 'cre', 'crm', 'admission_officer', 'hr'])
const FAMILY_ADMIN_ROLES = new Set(['super_admin', 'admin', 'principal'])

function actorLabel(req?: AuthRequest): string {
  return req?.user?.email || req?.user?.sub || 'System'
}

export function normalizePersonName(name: unknown): string {
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

function splitFirstLast(firstName?: string, lastName?: string, fullName?: string) {
  const f = String(firstName || '').trim()
  const l = String(lastName || '').trim()
  if (f && l) return { first: normalizePersonName(f), last: normalizePersonName(l), full: normalizePersonName(`${f} ${l}`) }
  const combined = normalizePersonName(fullName || f)
  const parts = combined.split(' ').filter(Boolean)
  if (parts.length <= 1) return { first: parts[0] || '', last: '', full: combined }
  return { first: parts[0], last: parts.slice(1).join(' '), full: combined }
}

export function maskPhone(phone?: string): string {
  const digits = normalizeDigits(phone)
  if (!digits) return '—'
  if (digits.length <= 4) return '****'
  return `${'*'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`
}

export function maskEmail(email?: string): string {
  const raw = String(email || '').trim()
  if (!raw || !raw.includes('@')) return '—'
  const [local, domain] = raw.split('@')
  const head = local.slice(0, 2)
  return `${head}***@${domain}`
}

async function invalidateFamilyCaches() {
  await Promise.all([
    cacheDelPattern('cache:*/school/families*'),
    cacheDelPattern('cache:*/school/parents*'),
    cacheDelPattern('cache:*/school/students*'),
    cacheDelPattern('cache:*/school/admissions*'),
    cacheDelPattern('cache:*/school/stats*'),
  ])
}

async function writeFamilyAudit(
  req: AuthRequest | undefined,
  scope: { tenantId: string; schoolId: string },
  action: string,
  details: string,
) {
  try {
    await AuditLogModel.create(
      withTimestamps({
        id: `aud-${uuidv4().slice(0, 8)}`,
        tenantId: scope.tenantId,
        schoolId: scope.schoolId,
        userId: req?.user?.sub || 'system',
        userName: actorLabel(req),
        action,
        module: 'family_management',
        details,
      }),
    )
  } catch (err) {
    logger.warn('Failed to write family audit log', err)
  }
}

export async function generateNextFamilyCode(schoolId: string): Promise<string> {
  const year = new Date().getFullYear()
  const prefix = `FAM-${year}-`
  const existing = await FamilyModel.find({
    schoolId,
    familyCode: { $regex: `^${prefix}` },
  })
    .select('familyCode')
    .lean()

  let maxNum = 0
  for (const row of existing) {
    const suffix = Number(String(row.familyCode).slice(prefix.length))
    if (Number.isFinite(suffix) && suffix > maxNum) maxNum = suffix
  }
  return `${prefix}${String(maxNum + 1).padStart(4, '0')}`
}

function buildHistoryItem(action: string, actor: string, detail: string) {
  return {
    id: `fh-${uuidv4().slice(0, 8)}`,
    action,
    actor,
    detail,
    timestamp: new Date().toISOString(),
  }
}

export async function ensureFamilyForVerifiedParent(
  scope: { tenantId: string; schoolId: string },
  params: {
    parentId: string
    studentId?: string
    admissionId?: string
    targetFamilyId?: string
    actor?: string
    session?: ClientSession
  },
): Promise<IFamily | null> {
  const parent = await ParentModel.findOne({ id: params.parentId, schoolId: scope.schoolId })
    .session(params.session ?? null)
    .lean()
  if (!parent) return null

  let familyDoc = null
  if (params.targetFamilyId) {
    familyDoc = await FamilyModel.findOne({
      schoolId: scope.schoolId,
      $or: [{ id: params.targetFamilyId }, { familyCode: params.targetFamilyId }],
    }).session(params.session ?? null)
  }
  if (!familyDoc && parent.familyId) {
    familyDoc = await FamilyModel.findOne({
      id: parent.familyId,
      schoolId: scope.schoolId,
    }).session(params.session ?? null)
  }
  if (!familyDoc) {
    familyDoc = await FamilyModel.findOne({
      schoolId: scope.schoolId,
      parentIds: parent.id,
    }).session(params.session ?? null)
  }
  if (!familyDoc && params.studentId) {
    familyDoc = await FamilyModel.findOne({
      schoolId: scope.schoolId,
      studentIds: params.studentId,
    }).session(params.session ?? null)
  }

  const now = new Date().toISOString()
  const actor = params.actor || 'System'
  const links = await StudentParentLinkModel.find({
    schoolId: scope.schoolId,
    parentId: parent.id,
  })
    .session(params.session ?? null)
    .lean()
  const linkedStudentIds = [...new Set([...(parent.childrenIds || []), ...links.map((l) => l.studentId)])]
  if (params.studentId && !linkedStudentIds.includes(params.studentId)) {
    linkedStudentIds.push(params.studentId)
  }

  const studentDocs = linkedStudentIds.length
    ? await StudentModel.find({ schoolId: scope.schoolId, id: { $in: linkedStudentIds } })
        .select('id academicYear status admissionId campus')
        .session(params.session ?? null)
        .lean()
    : []

  const admIds = [...new Set([
    ...(params.admissionId ? [params.admissionId] : []),
    ...studentDocs.map((s) => s.admissionId).filter((v): v is string => Boolean(v)),
  ])]
  const acadYears = [...new Set(studentDocs.map((s) => s.academicYear).filter((v): v is string => Boolean(v)))]
  const campus = studentDocs.find((s) => s.campus)?.campus

  if (!familyDoc) {
    const familyCode = await generateNextFamilyCode(scope.schoolId)
    const familyName = `${parent.lastName || parent.firstName} Family`.trim()
    const created = withTimestamps({
      id: `fam-${uuidv4().slice(0, 8)}`,
      tenantId: scope.tenantId,
      schoolId: scope.schoolId,
      familyCode,
      familyName,
      primaryParentId: parent.id,
      parentIds: [parent.id],
      studentIds: linkedStudentIds,
      admissionIds: admIds,
      status: linkedStudentIds.length > 0 ? ('active' as const) : ('pipeline' as const),
      academicYears: acadYears,
      campus,
      pendingMatchReviews: [],
      history: [buildHistoryItem('created', actor, `Confirmed family ${familyCode} around parent ${parent.firstName} ${parent.lastName}`)],
    })
    await FamilyModel.create([created], params.session ? { session: params.session } : undefined)
    familyDoc = await FamilyModel.findOne({ id: created.id }).session(params.session ?? null)
  } else {
    const nextParentIds = [...new Set([...(familyDoc.parentIds || []), parent.id])]
    const nextStudentIds = [...new Set([...(familyDoc.studentIds || []), ...linkedStudentIds])]
    const nextAdmIds = [...new Set([...(familyDoc.admissionIds || []), ...admIds])]
    const nextYears = [...new Set([...(familyDoc.academicYears || []), ...acadYears])]
    familyDoc.parentIds = nextParentIds
    familyDoc.studentIds = nextStudentIds
    familyDoc.admissionIds = nextAdmIds
    familyDoc.academicYears = nextYears
    if (campus && !familyDoc.campus) familyDoc.campus = campus
    if (!familyDoc.primaryParentId) familyDoc.primaryParentId = parent.id
    familyDoc.status = nextStudentIds.length > 0 ? 'active' : 'pipeline'
    familyDoc.updatedAt = now
    await familyDoc.save({ session: params.session })
  }

  if (familyDoc) {
    await ParentModel.updateMany(
      { schoolId: scope.schoolId, id: { $in: familyDoc.parentIds } },
      { $set: { familyId: familyDoc.id, updatedAt: now } },
      { session: params.session },
    )
    if (familyDoc.studentIds.length > 0) {
      await StudentModel.updateMany(
        { schoolId: scope.schoolId, id: { $in: familyDoc.studentIds } },
        { $set: { familyId: familyDoc.id, updatedAt: now } },
        { session: params.session },
      )
    }
    if (familyDoc.admissionIds.length > 0) {
      await AdmissionModel.updateMany(
        { schoolId: scope.schoolId, id: { $in: familyDoc.admissionIds } },
        { $set: { familyId: familyDoc.id, updatedAt: now } },
        { session: params.session },
      )
    }
  }

  return familyDoc ? familyDoc.toObject() : null
}

export async function detectPossibleFamilyMatches(
  tenantFilter: Record<string, unknown>,
  input: {
    parentId?: string
    parentFirstName?: string
    parentLastName?: string
    parentFullName?: string
    phone?: string
    alternatePhone?: string
    email?: string
    excludeParentId?: string
  },
) {
  // 1. Exact verified Parent ID -> automatic sibling match
  if (input.parentId) {
    const parent = await ParentModel.findOne({ ...tenantFilter, id: String(input.parentId) }).lean()
    if (parent) {
      let family: IFamily | null = (parent.familyId
        ? await FamilyModel.findOne({ ...tenantFilter, id: parent.familyId }).lean()
        : await FamilyModel.findOne({ ...tenantFilter, parentIds: parent.id }).lean()) as IFamily | null
      if (!family && parent.schoolId) {
        family = await ensureFamilyForVerifiedParent(
          { tenantId: parent.tenantId, schoolId: parent.schoolId },
          { parentId: parent.id, actor: 'Auto Sibling Detection' },
        )
      }
      if (family) {
        const children = family.studentIds.length
          ? await StudentModel.find({ ...tenantFilter, id: { $in: family.studentIds } })
              .select('id firstName lastName class section status admissionNumber studentCode')
              .lean()
          : []
        return {
          exactFamily: {
            familyId: family.id,
            familyCode: family.familyCode,
            familyName: family.familyName,
            parentId: parent.id,
            parentName: `${parent.firstName} ${parent.lastName}`.trim(),
            children,
          },
          possibleMatches: [],
        }
      }
    }
  }

  // 2. Compare verified contact details + normalized first name & surname across Parents & Admissions
  const nameInfo = splitFirstLast(input.parentFirstName, input.parentLastName, input.parentFullName)
  const qEmail = String(input.email || '').trim().toLowerCase()
  const qDigits = [normalizeDigits(input.phone), normalizeDigits(input.alternatePhone)].filter(
    (d) => d.length >= 6,
  )

  if (!nameInfo.full && !qEmail && qDigits.length === 0) {
    return { exactFamily: null, possibleMatches: [] }
  }

  const parentFilter: Record<string, unknown> = { ...tenantFilter }
  if (input.excludeParentId) parentFilter.id = { $ne: input.excludeParentId }
  const parents = await ParentModel.find(parentFilter).lean()

  const studentIdsAll = [...new Set(parents.flatMap((p) => p.childrenIds || []))]
  const studentsRaw = studentIdsAll.length
    ? await StudentModel.find({ ...tenantFilter, id: { $in: studentIdsAll } })
        .select('id firstName lastName class section status admissionNumber studentCode guardianRelation')
        .lean()
    : []
  const studentMap = new Map(studentsRaw.map((s) => [s.id, s]))

  const links = studentIdsAll.length
    ? await StudentParentLinkModel.find({ ...tenantFilter, studentId: { $in: studentIdsAll } }).lean()
    : []
  const linkRelMap = new Map(links.map((l) => [`${l.studentId}:${l.parentId}`, l.relationship]))

  const familyIdsAll = [...new Set(parents.map((p) => p.familyId).filter((v): v is string => Boolean(v)))]
  const familiesRaw = familyIdsAll.length
    ? await FamilyModel.find({ ...tenantFilter, id: { $in: familyIdsAll } }).lean()
    : []
  const familyMap = new Map(familiesRaw.map((f) => [f.id, f]))

  const possibleMatches: Array<{
    familyId?: string
    familyCode?: string
    matchingParentId: string
    matchingParentName: string
    maskedPhone: string
    maskedEmail: string
    matchType: 'verified_contact' | 'same_name'
    matchReason: string
    children: Array<{
      studentId: string
      name: string
      class: string
      section: string
      status: string
      relationship: string
    }>
  }> = []

  for (const p of parents) {
    const pName = splitFirstLast(p.firstName, p.lastName)
    const emailMatch = Boolean(qEmail && String(p.email || '').trim().toLowerCase() === qEmail)
    const pDigits = [normalizeDigits(p.phone), normalizeDigits(p.alternatePhone)].filter(
      (d) => d.length >= 6,
    )
    const phoneMatch = qDigits.some((q) =>
      pDigits.some((e) => e === q || (e.length >= 10 && q.length >= 10 && e.slice(-10) === q.slice(-10))),
    )
    const exactFullNameMatch =
      Boolean(nameInfo.first && nameInfo.last) &&
      pName.first === nameInfo.first &&
      pName.last === nameInfo.last

    if (!emailMatch && !phoneMatch && !exactFullNameMatch) continue

    const reasons: string[] = []
    if (phoneMatch) reasons.push('Verified mobile number match')
    if (emailMatch) reasons.push('Email address match')
    if (exactFullNameMatch) reasons.push('Parent first name & surname match')

    const fam = p.familyId ? familyMap.get(p.familyId) : undefined
    const childIds = [...new Set([...(p.childrenIds || []), ...(fam?.studentIds || [])])]
    const children = childIds
      .map((cid) => studentMap.get(cid))
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
      .map((s) => ({
        studentId: s.id,
        name: `${s.firstName} ${s.lastName}`.trim(),
        class: s.class,
        section: s.section,
        status: s.status,
        relationship: linkRelMap.get(`${s.id}:${p.id}`) || s.guardianRelation || p.relation || 'guardian',
      }))

    possibleMatches.push({
      familyId: fam?.id,
      familyCode: fam?.familyCode,
      matchingParentId: p.id,
      matchingParentName: `${p.firstName} ${p.lastName}`.trim(),
      maskedPhone: maskPhone(p.phone),
      maskedEmail: maskEmail(p.email),
      matchType: phoneMatch || emailMatch ? 'verified_contact' : 'same_name',
      matchReason: reasons.join(' · '),
      children,
    })
  }

  return {
    exactFamily: null,
    possibleMatches,
    pipelineSiblings: await (async () => {
      const admCandidates = await AdmissionModel.find({
        ...tenantFilter,
        status: { $nin: ['rejected', 'withdrawn', 'closed', 'enrolled'] },
      })
        .select('id enquiryId applicantFirstName applicantLastName applyingForClass parentName parentPhone parentEmail status familyId')
        .sort({ createdAt: -1 })
        .limit(200)
        .lean()
      return admCandidates
        .filter((a) => {
          const aEmail = String(a.parentEmail || '').trim().toLowerCase()
          const aDigits = normalizeDigits(a.parentPhone)
          const aName = splitFirstLast(undefined, undefined, a.parentName)
          const matchEmail = Boolean(qEmail && aEmail === qEmail)
          const matchPhone = qDigits.some(
            (q) => aDigits && (aDigits === q || (aDigits.length >= 10 && q.length >= 10 && aDigits.slice(-10) === q.slice(-10))),
          )
          const matchName = Boolean(nameInfo.first && nameInfo.last && aName.first === nameInfo.first && aName.last === nameInfo.last)
          return matchEmail || matchPhone || matchName
        })
        .map((a) => ({
          admissionId: a.id,
          enquiryId: a.enquiryId,
          applicantName: `${a.applicantFirstName} ${a.applicantLastName}`.trim(),
          applyingForClass: a.applyingForClass,
          parentName: a.parentName,
          status: a.status,
          familyId: a.familyId,
        }))
    })(),
  }
}

export const familyService = {
  async detectMatches(req: AuthRequest, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    return detectPossibleFamilyMatches(tenantFilter, {
      parentId: body.parentId ? String(body.parentId) : undefined,
      parentFirstName: body.parentFirstName ? String(body.parentFirstName) : undefined,
      parentLastName: body.parentLastName ? String(body.parentLastName) : undefined,
      parentFullName: body.parentFullName ? String(body.parentFullName) : (body.parentName ? String(body.parentName) : undefined),
      phone: body.phone ? String(body.phone) : undefined,
      alternatePhone: body.alternatePhone ? String(body.alternatePhone) : undefined,
      email: body.email ? String(body.email) : undefined,
      excludeParentId: body.excludeParentId ? String(body.excludeParentId) : undefined,
    })
  },

  async reconcile(req?: AuthRequest, explicitScope?: { tenantId?: string; schoolId?: string }) {
    const scope = explicitScope || (req ? resolveSchoolScope(req) : {})
    const filter: Record<string, unknown> = {}
    if (scope.tenantId) filter.tenantId = scope.tenantId
    if (scope.schoolId) filter.schoolId = scope.schoolId

    const parents = await ParentModel.find(filter).lean()
    let ensured = 0
    for (const p of parents) {
      if (!p.schoolId) continue
      const fam = await ensureFamilyForVerifiedParent(
        { tenantId: p.tenantId, schoolId: p.schoolId },
        { parentId: p.id, actor: 'Family Reconciliation' },
      )
      if (fam) ensured += 1
    }

    // Link admissions that have enrolledParentId / enrolledStudentId
    const admissions = await AdmissionModel.find(filter).lean()
    for (const adm of admissions) {
      if (adm.familyId) continue
      if (adm.enrolledParentId && adm.schoolId) {
        await ensureFamilyForVerifiedParent(
          { tenantId: adm.tenantId, schoolId: adm.schoolId },
          { parentId: adm.enrolledParentId, studentId: adm.enrolledStudentId, admissionId: adm.id, actor: 'Family Reconciliation' },
        )
      }
    }

    return { checkedParents: parents.length, familiesSynced: ensured }
  },

  async dashboard(req: AuthRequest, query: Record<string, unknown> = {}) {
    const tenantFilter = buildTenantFilter(req)
    if (!req.user) throw new AppError(401, 'Authentication required')

    // Parent can only see their own family
    const role = String(req.user.role || '').toLowerCase()
    const isParent = role === 'parent'

    const { page, limit, search, status, sortBy, sortOrder, extra } = parseListQuery(query)

    const famFilter: Record<string, unknown> = { ...tenantFilter }
    if (isParent) {
      const parentDocs = await ParentModel.find({
        ...tenantFilter,
        $or: [
          ...(req.user.parentId ? [{ id: req.user.parentId }] : []),
          ...(req.user.email ? [{ email: req.user.email.toLowerCase() }] : []),
        ],
      })
        .select('id familyId')
        .lean()
      const pIds = parentDocs.map((p) => p.id)
      const fIds = parentDocs.map((p) => p.familyId).filter((v): v is string => Boolean(v))
      famFilter.$or = [{ id: { $in: fIds } }, { parentIds: { $in: pIds } }]
    }

    const [familiesRaw, parentsRaw, studentsRaw, admissionsRaw] = await Promise.all([
      FamilyModel.find(famFilter).lean(),
      ParentModel.find(tenantFilter).select('id firstName lastName phone email relation status familyId').lean(),
      StudentModel.find(tenantFilter).select('id firstName lastName class section status academicYear admissionNumber studentCode campus familyId').lean(),
      AdmissionModel.find(tenantFilter).select('id enquiryId applicationNumber applicantFirstName applicantLastName applyingForClass preferredAcademicYear status familyId enrolledStudentId').lean(),
    ])

    const parentMap = new Map(parentsRaw.map((p) => [p.id, p]))
    const studentMap = new Map(studentsRaw.map((s) => [s.id, s]))
    const admissionMap = new Map(admissionsRaw.map((a) => [a.id, a]))

    const currentYear = String(extra.academicYear || new Date().getFullYear())
    let activeEnrolledFamilies = 0
    let pipelineFamilies = 0
    let multiChildFamilies = 0
    let singleChildFamilies = 0
    let newFamiliesThisAcademicYear = 0
    let pendingMatchReviews = 0

    const enriched = familiesRaw.map((f) => {
      const parents = f.parentIds.map((id) => parentMap.get(id)).filter((v): v is NonNullable<typeof v> => Boolean(v))
      const students = f.studentIds.map((id) => studentMap.get(id)).filter((v): v is NonNullable<typeof v> => Boolean(v))
      const admissions = f.admissionIds
        .map((id) => admissionMap.get(id))
        .filter((v): v is NonNullable<typeof v> => Boolean(v))
        .filter((v) => v.status !== 'enrolled')

      const activeStudents = students.filter((s) => s.status === 'active')
      const totalChildrenCount = students.length + admissions.length
      const hasEnrolled = activeStudents.length > 0 || students.length > 0
      const hasPipeline = admissions.length > 0

      if (hasEnrolled) activeEnrolledFamilies += 1
      else if (hasPipeline) pipelineFamilies += 1

      if (totalChildrenCount > 1) multiChildFamilies += 1
      else singleChildFamilies += 1

      const createdYear = String(f.createdAt || '').slice(0, 4)
      if (
        createdYear === String(new Date().getFullYear()) ||
        (f.academicYears || []).some((y) => y.includes(currentYear))
      ) {
        newFamiliesThisAcademicYear += 1
      }
      const pendingCount = (f.pendingMatchReviews || []).filter((r) => r.status === 'pending').length
      pendingMatchReviews += pendingCount

      const primaryParent = (f.primaryParentId ? parentMap.get(f.primaryParentId) : undefined) || parents[0]
      const classes = [...new Set([
        ...students.map((s) => `${s.class}-${s.section}`),
        ...admissions.map((a) => `${a.applyingForClass} (Pipeline)`),
      ])]

      return {
        ...f,
        parentNames: parents.map((p) => `${p.firstName} ${p.lastName}`.trim()),
        primaryPhone: primaryParent?.phone || '',
        primaryEmail: primaryParent?.email || '',
        students: students.map((s) => ({
          id: s.id,
          name: `${s.firstName} ${s.lastName}`.trim(),
          class: s.class,
          section: s.section,
          academicYear: s.academicYear,
          admissionNumber: s.admissionNumber,
          studentCode: s.studentCode,
          status: s.status,
        })),
        pipelineAdmissions: admissions.map((a) => ({
          id: a.id,
          enquiryId: a.enquiryId,
          applicationNumber: a.applicationNumber,
          name: `${a.applicantFirstName} ${a.applicantLastName}`.trim(),
          applyingForClass: a.applyingForClass,
          status: a.status,
        })),
        classes,
        childrenCount: totalChildrenCount,
        enrolledCount: students.length,
        pipelineCount: admissions.length,
        pendingReviewsCount: pendingCount,
      }
    })

    // Filtering
    let filtered = enriched
    if (status && status !== 'all') {
      filtered = filtered.filter((f) => f.status === status)
    }
    if (extra.academicYear) {
      const ay = String(extra.academicYear).toLowerCase()
      filtered = filtered.filter(
        (f) =>
          f.academicYears.some((y) => y.toLowerCase() === ay) ||
          f.students.some((s) => String(s.academicYear || '').toLowerCase() === ay),
      )
    }
    if (extra.campus) {
      const cmp = String(extra.campus).toLowerCase()
      filtered = filtered.filter((f) => String(f.campus || '').toLowerCase() === cmp)
    }
    if (extra.class) {
      const cls = String(extra.class).toLowerCase()
      filtered = filtered.filter(
        (f) =>
          f.students.some((s) => s.class.toLowerCase() === cls) ||
          f.pipelineAdmissions.some((a) => a.applyingForClass.toLowerCase() === cls),
      )
    }
    if (extra.section) {
      const sec = String(extra.section).toLowerCase()
      filtered = filtered.filter((f) => f.students.some((s) => s.section.toLowerCase() === sec))
    }
    if (extra.childrenCount === '1') {
      filtered = filtered.filter((f) => f.childrenCount === 1)
    } else if (extra.childrenCount === '2+' || extra.childrenCount === 'multiple') {
      filtered = filtered.filter((f) => f.childrenCount > 1)
    }

    if (search) {
      const q = search.toLowerCase()
      filtered = filtered.filter((f) =>
        [
          f.familyCode,
          f.familyName,
          ...f.parentNames,
          f.primaryPhone,
          f.primaryEmail,
          ...f.students.map((s) => `${s.name} ${s.admissionNumber} ${s.studentCode || ''}`),
          ...f.pipelineAdmissions.map((a) => `${a.name} ${a.enquiryId} ${a.applicationNumber || ''}`),
        ].some((v) => String(v || '').toLowerCase().includes(q)),
      )
    }

    const sorted = sortItems(
      filtered as unknown as Record<string, unknown>[],
      sortBy || 'familyCode',
      (sortOrder === 'asc' ? 'asc' : 'desc') as 'asc' | 'desc',
    )
    const paged = paginate(sorted, page, limit)

    return {
      summary: {
        totalUniqueFamilies: familiesRaw.length,
        activeEnrolledFamilies,
        pipelineFamilies,
        multiChildFamilies,
        singleChildFamilies,
        newFamiliesThisAcademicYear,
        pendingMatchReviews,
      },
      ...paged,
    }
  },

  async getById(req: AuthRequest, id: string) {
    const tenantFilter = buildTenantFilter(req)
    const family = await FamilyModel.findOne({
      ...tenantFilter,
      $or: [{ id }, { familyCode: id }],
    }).lean()
    if (!family) throw new AppError(404, 'Family record not found')

    const role = String(req.user?.role || '').toLowerCase()
    const callerParentDocs = role === 'parent'
      ? await ParentModel.find({
          ...tenantFilter,
          $or: [
            ...(req.user?.parentId ? [{ id: req.user.parentId }] : []),
            ...(req.user?.email ? [{ email: req.user.email.toLowerCase() }] : []),
          ],
        }).select('id childrenIds familyId').lean()
      : []

    if (role === 'parent') {
      const belongs = callerParentDocs.some((p) => p.familyId === family.id || family.parentIds.includes(p.id))
      if (!belongs) throw new AppError(403, 'You can only view your own family details')
    }

    const allowedChildSet = new Set(callerParentDocs.flatMap((p) => p.childrenIds || []))

    const [parents, studentsAll, admissions, visits] = await Promise.all([
      ParentModel.find({ ...tenantFilter, id: { $in: family.parentIds } }).lean(),
      StudentModel.find({ ...tenantFilter, id: { $in: family.studentIds } })
        .select('id studentCode admissionNumber rollNumber firstName lastName class section academicYear status avatarUrl photographUrl')
        .lean(),
      AdmissionModel.find({ ...tenantFilter, id: { $in: family.admissionIds } })
        .select('id enquiryId applicationNumber applicantFirstName applicantLastName applyingForClass preferredAcademicYear status creAssigned')
        .lean(),
      ParentVisitModel.find({
        ...tenantFilter,
        $or: [{ familyId: family.id }, { parentId: { $in: family.parentIds } }],
      })
        .sort({ visitDate: -1, createdAt: -1 })
        .lean(),
    ])

    // Strict security rule: Family membership does not expose unlinked sibling details to parent role
    const visibleStudents = role === 'parent'
      ? studentsAll.filter((s) => allowedChildSet.has(s.id))
      : studentsAll

    return {
      family,
      parents,
      enrolledStudents: visibleStudents.filter((s) => s.status === 'active'),
      formerStudents: visibleStudents.filter((s) => s.status !== 'active'),
      pipelineAdmissions: admissions.filter((a) => a.status !== 'enrolled'),
      campusVisits: visits,
      stats: {
        totalChildren: visibleStudents.length + admissions.filter((a) => a.status !== 'enrolled').length,
        enrolledCount: visibleStudents.filter((s) => s.status === 'active').length,
        pipelineCount: admissions.filter((a) => a.status !== 'enrolled').length,
        formerCount: visibleStudents.filter((s) => s.status !== 'active').length,
      },
    }
  },

  async linkMember(req: AuthRequest, id: string, body: Record<string, unknown>) {
    if (!req.user || !FAMILY_MANAGE_ROLES.has(req.user.role)) {
      throw new AppError(403, 'Not allowed to link family members')
    }
    const tenantFilter = buildTenantFilter(req)
    const family = await FamilyModel.findOne({ ...tenantFilter, $or: [{ id }, { familyCode: id }] })
    if (!family) throw new AppError(404, 'Family not found')

    const now = new Date().toISOString()
    const actor = actorLabel(req)

    if (body.parentId) {
      const parentId = String(body.parentId)
      const parent = await ParentModel.findOne({ ...tenantFilter, id: parentId }).lean()
      if (!parent) throw new AppError(404, 'Parent not found')
      if (!family.parentIds.includes(parentId)) family.parentIds.push(parentId)
      await ParentModel.updateOne({ id: parentId }, { $set: { familyId: family.id, updatedAt: now } })
    }

    if (body.studentId) {
      const studentId = String(body.studentId)
      const student = await StudentModel.findOne({ ...tenantFilter, id: studentId }).lean()
      if (!student) throw new AppError(404, 'Student not found')
      if (!family.studentIds.includes(studentId)) family.studentIds.push(studentId)
      await StudentModel.updateOne({ id: studentId }, { $set: { familyId: family.id, updatedAt: now } })

      const targetParentId = body.parentId ? String(body.parentId) : (family.primaryParentId || family.parentIds[0])
      if (targetParentId) {
        await upsertStudentParentLink({
          tenantId: family.tenantId,
          schoolId: family.schoolId,
          studentId,
          parentId: targetParentId,
          relationship: normalizeRelationship(body.relationship),
          isPrimary: Boolean(body.isPrimary ?? !student.parentId),
          linkedBy: actor,
        })
        await syncParentChildrenCache(family.tenantId, family.schoolId, targetParentId)
        await syncStudentPrimaryParentCache(family.tenantId, family.schoolId, studentId)
      }
    }

    if (body.admissionId) {
      const admissionId = String(body.admissionId)
      if (!family.admissionIds.includes(admissionId)) family.admissionIds.push(admissionId)
      await AdmissionModel.updateOne({ id: admissionId }, { $set: { familyId: family.id, updatedAt: now } })
    }

    family.status = family.studentIds.length > 0 ? 'active' : 'pipeline'
    family.history = [
      buildHistoryItem('member_linked', actor, `Linked ${body.studentId || body.parentId || body.admissionId} to ${family.familyCode}`),
      ...(family.history || []),
    ].slice(0, 100)
    family.updatedAt = now
    await family.save()

    await writeFamilyAudit(
      req,
      { tenantId: family.tenantId, schoolId: family.schoolId },
      'family_link_member',
      `Linked member (${body.studentId || body.parentId || body.admissionId}) to ${family.familyCode}`,
    )
    await invalidateFamilyCaches()
    return this.getById(req, family.id)
  },

  async mergeFamilies(req: AuthRequest, targetFamilyId: string, body: Record<string, unknown>) {
    if (!req.user || !FAMILY_ADMIN_ROLES.has(req.user.role)) {
      throw new AppError(403, 'Only administrators or principals can merge families')
    }
    const sourceFamilyId = String(body.sourceFamilyId || '').trim()
    if (!sourceFamilyId || sourceFamilyId === targetFamilyId) {
      throw new AppError(400, 'A valid distinct sourceFamilyId is required')
    }

    const tenantFilter = buildTenantFilter(req)
    const [target, source] = await Promise.all([
      FamilyModel.findOne({ ...tenantFilter, $or: [{ id: targetFamilyId }, { familyCode: targetFamilyId }] }),
      FamilyModel.findOne({ ...tenantFilter, $or: [{ id: sourceFamilyId }, { familyCode: sourceFamilyId }] }),
    ])
    if (!target || !source) throw new AppError(404, 'Family record not found')

    const now = new Date().toISOString()
    const actor = actorLabel(req)

    target.parentIds = [...new Set([...target.parentIds, ...source.parentIds])]
    target.studentIds = [...new Set([...target.studentIds, ...source.studentIds])]
    target.admissionIds = [...new Set([...target.admissionIds, ...source.admissionIds])]
    target.academicYears = [...new Set([...target.academicYears, ...source.academicYears])]
    target.status = target.studentIds.length > 0 ? 'active' : 'pipeline'
    target.history = [
      buildHistoryItem('merged', actor, `Merged ${source.familyCode} into ${target.familyCode}`),
      ...(target.history || []),
    ].slice(0, 100)
    target.updatedAt = now
    await target.save()

    await Promise.all([
      ParentModel.updateMany({ schoolId: target.schoolId, familyId: source.id }, { $set: { familyId: target.id, updatedAt: now } }),
      StudentModel.updateMany({ schoolId: target.schoolId, familyId: source.id }, { $set: { familyId: target.id, updatedAt: now } }),
      AdmissionModel.updateMany({ schoolId: target.schoolId, familyId: source.id }, { $set: { familyId: target.id, updatedAt: now } }),
      FamilyModel.deleteOne({ id: source.id }),
    ])

    await writeFamilyAudit(
      req,
      { tenantId: target.tenantId, schoolId: target.schoolId },
      'family_merge',
      `Merged family ${source.familyCode} into ${target.familyCode}`,
    )
    await invalidateFamilyCaches()
    return this.getById(req, target.id)
  },

  async separateMember(req: AuthRequest, id: string, body: Record<string, unknown>) {
    if (!req.user || !FAMILY_ADMIN_ROLES.has(req.user.role)) {
      throw new AppError(403, 'Only administrators or principals can separate family members')
    }
    const tenantFilter = buildTenantFilter(req)
    const family = await FamilyModel.findOne({ ...tenantFilter, $or: [{ id }, { familyCode: id }] })
    if (!family) throw new AppError(404, 'Family not found')

    const parentId = body.parentId ? String(body.parentId) : undefined
    const studentId = body.studentId ? String(body.studentId) : undefined
    const admissionId = body.admissionId ? String(body.admissionId) : undefined
    if (!parentId && !studentId && !admissionId) {
      throw new AppError(400, 'Specify parentId, studentId, or admissionId to separate')
    }

    const now = new Date().toISOString()
    const actor = actorLabel(req)
    if (parentId) family.parentIds = family.parentIds.filter((x) => x !== parentId)
    if (studentId) family.studentIds = family.studentIds.filter((x) => x !== studentId)
    if (admissionId) family.admissionIds = family.admissionIds.filter((x) => x !== admissionId)
    family.history = [
      buildHistoryItem('separated', actor, `Separated member (${parentId || studentId || admissionId}) from ${family.familyCode}`),
      ...(family.history || []),
    ].slice(0, 100)
    family.updatedAt = now
    await family.save()

    const newCode = await generateNextFamilyCode(family.schoolId)
    const newFam = withTimestamps({
      id: `fam-${uuidv4().slice(0, 8)}`,
      tenantId: family.tenantId,
      schoolId: family.schoolId,
      familyCode: newCode,
      familyName: String(body.familyName || `${family.familyName} (Separate)`),
      primaryParentId: parentId,
      parentIds: parentId ? [parentId] : [],
      studentIds: studentId ? [studentId] : [],
      admissionIds: admissionId ? [admissionId] : [],
      status: studentId ? ('active' as const) : ('pipeline' as const),
      academicYears: [],
      pendingMatchReviews: [],
      history: [buildHistoryItem('created_by_split', actor, `Created ${newCode} split from ${family.familyCode}`)],
    })
    await FamilyModel.create(newFam)

    await Promise.all([
      parentId ? ParentModel.updateOne({ id: parentId }, { $set: { familyId: newFam.id, updatedAt: now } }) : Promise.resolve(),
      studentId ? StudentModel.updateOne({ id: studentId }, { $set: { familyId: newFam.id, updatedAt: now } }) : Promise.resolve(),
      admissionId ? AdmissionModel.updateOne({ id: admissionId }, { $set: { familyId: newFam.id, updatedAt: now } }) : Promise.resolve(),
    ])

    // Clean up cross-household StudentParentLink records so separated member no longer shares two-way child links
    if (studentId && family.parentIds.length > 0) {
      await StudentParentLinkModel.deleteMany({
        tenantId: family.tenantId,
        schoolId: family.schoolId,
        studentId,
        parentId: { $in: family.parentIds },
      })
      for (const oldPid of family.parentIds) {
        await syncParentChildrenCache(family.tenantId, family.schoolId, oldPid)
      }
      await syncStudentPrimaryParentCache(family.tenantId, family.schoolId, studentId)
    } else if (parentId && family.studentIds.length > 0) {
      await StudentParentLinkModel.deleteMany({
        tenantId: family.tenantId,
        schoolId: family.schoolId,
        parentId,
        studentId: { $in: family.studentIds },
      })
      await syncParentChildrenCache(family.tenantId, family.schoolId, parentId)
      for (const oldSid of family.studentIds) {
        await syncStudentPrimaryParentCache(family.tenantId, family.schoolId, oldSid)
      }
    }

    await writeFamilyAudit(
      req,
      { tenantId: family.tenantId, schoolId: family.schoolId },
      'family_separate_member',
      `Separated ${parentId || studentId || admissionId} from ${family.familyCode} into ${newCode}`,
    )
    await invalidateFamilyCaches()
    return { previousFamilyId: family.id, newFamily: newFam }
  },
}
