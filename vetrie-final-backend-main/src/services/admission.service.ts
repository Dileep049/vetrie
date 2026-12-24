import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { AcademicYearModel } from '../models/AcademicYear.js'
import { AdmissionModel } from '../models/Admission.js'
import { ParentModel } from '../models/Parent.js'
import { SchoolCatalogModel } from '../models/SchoolCatalog.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { StudentModel } from '../models/Student.js'
import { StudentParentLinkModel } from '../models/StudentParentLink.js'
import { platformDefaultCatalog } from '../constants/setupDefaults.js'
import { withTimestamps } from '../models/base.js'
import { createStudentTimelineEvent } from './studentTimeline.service.js'
import { mapAdmissionDocumentsToStudent } from './student.service.js'
import { assertStudentEmailUnique, ensureStudentUser } from './studentAuth.service.js'
import { isValidEmail } from './mail.service.js'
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
import { createEntityService } from './base/entity.service.js'
import { APPLICATION_FINANCIAL_FIELDS, assertAccountsTeam, assertNoUnauthorizedFinancialFields } from '../utils/accountsAuth.js'
import { ensureFamilyForVerifiedParent } from './family.service.js'
import { normalizeAdmissionStatus } from '../utils/admissionStatus.js'

function pickString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (value == null) continue
    const text = String(value).trim()
    if (text) return text
  }
  return undefined
}

function mapContactMethod(method: unknown): 'phone' | 'email' | 'sms' | 'in_person' | 'other' {
  const raw = String(method || 'other').toLowerCase()
  if (raw === 'whatsapp') return 'sms'
  if (raw === 'phone' || raw === 'email' || raw === 'sms' || raw === 'in_person') return raw
  return 'other'
}

function buildCommunicationHistory(data: Record<string, unknown>) {
  const contactLog = Array.isArray(data.contactLog) ? data.contactLog : []
  return contactLog.map((entry) => {
    const log = entry as Record<string, unknown>
    const summaryParts = [
      log.response ? String(log.response) : '',
      log.notes ? String(log.notes) : '',
    ].filter(Boolean)
    return {
      id: `com-${uuidv4().slice(0, 8)}`,
      date: String(log.contactedAt || new Date().toISOString()),
      channel: mapContactMethod(log.method),
      summary: summaryParts.join(' — ') || 'Admission contact',
      recordedBy: log.contactedBy ? String(log.contactedBy) : undefined,
    }
  })
}

function buildEmergencyContacts(data: Record<string, unknown>) {
  const form = (data.applicationFormData ?? {}) as Record<string, unknown>
  const parents = (data.parents ?? {}) as Record<string, unknown>
  const contacts: Array<{ name: string; phone: string; relation?: string; email?: string }> = []
  const seen = new Set<string>()

  const addContact = (name?: string, phone?: string, relation?: string, email?: string) => {
    const contactName = name?.trim()
    const contactPhone = phone?.trim()
    if (!contactName || !contactPhone) return
    const key = `${contactName.toLowerCase()}|${contactPhone}`
    if (seen.has(key)) return
    seen.add(key)
    contacts.push({
      name: contactName,
      phone: contactPhone,
      relation: relation?.trim() || undefined,
      email: email?.trim() || undefined,
    })
  }

  addContact(
    pickString(form.emergencyName, form.emergencyContactName),
    pickString(form.emergencyPhone, form.emergencyContactPhone),
    pickString(form.emergencyRelation, form.emergencyContactRelation),
    pickString(form.emergencyEmail, form.emergencyContactEmail),
  )
  addContact(
    pickString(parents.guardianName),
    pickString(parents.guardianMobile),
    pickString(parents.guardianRelationship, 'guardian'),
  )
  addContact(
    pickString(parents.parent2Name),
    pickString(parents.parent2Mobile),
    'parent',
    pickString(parents.parent2Email),
  )

  return contacts.length ? contacts : undefined
}

function formBool(value: unknown): boolean {
  if (typeof value === 'boolean') return value
  const text = String(value ?? '').trim().toLowerCase()
  return text === 'true' || text === 'yes' || text === '1'
}

function buildEnrolledStudentFields(data: Record<string, unknown>) {
  const form = (data.applicationFormData ?? {}) as Record<string, unknown>
  const parents = (data.parents ?? {}) as Record<string, unknown>

  return {
    motherTongue: pickString(data.motherTongue, form.motherTongue),
    religion: pickString(data.religion, form.religion),
    photographUrl: pickString(form.photographUrl, form.photoUrl, data.photographUrl),
    guardianName: pickString(parents.guardianName, form.guardianName),
    guardianPhone: pickString(parents.guardianMobile, form.guardianMobile, form.guardianPhone),
    guardianRelation: pickString(parents.guardianRelationship, form.guardianRelationship, form.guardianRelation),
    hostelBlock: pickString(form.hostelBlock, data.hostelBlock),
    hostelRoom: pickString(form.hostelRoom, data.hostelRoom),
    transportRoute: pickString(form.transportRoute, data.transportRoute),
    transportStop: pickString(form.transportStop, data.transportStop),
    emergencyContacts: buildEmergencyContacts(data),
    communicationHistory: buildCommunicationHistory(data),
  }
}

const base = createEntityService({
  model: AdmissionModel,
  resource: 'admissions',
  searchKeys: [
    'applicantFirstName',
    'applicantLastName',
    'parentName',
    'parentEmail',
    'enquiryId',
    'applicationNumber',
  ],
})

const ACTIVE_ADMISSION_STATUSES = new Set([
  'enquiry_new', 'enquiry_contacted', 'enquiry_interested',
  'counselling', 'campus_visit', 'registration',
  'application_issued', 'application_submitted', 'verification',
  'test_scheduled', 'test_completed',
  'interview_scheduled', 'interview_completed',
  'evaluation', 'offer_sent', 'fee_pending', 'waitlisted',
  'pending', 'under_review', 'approved',
])

export const ADMISSION_SEARCH_FIELDS = new Set([
  'all',
  'applicantName',
  'applicationNumber',
  'admissionNumber',
  'parentName',
  'parentPhone',
  'parentEmail',
  'applyingForClass',
  'preferredAcademicYear',
  'applicationDate',
  'status',
])

export function filterAdmissionsByQuery(
  items: Record<string, unknown>[],
  search: string | undefined,
  rawSearchBy: unknown,
): Record<string, unknown>[] {
  if (!search) return items
  const q = search.toLowerCase()
  const searchBy = resolveAllowlistedSearchBy(rawSearchBy, ADMISSION_SEARCH_FIELDS)

  return items.filter((a) => {
    const fullName = `${String(a.applicantFirstName ?? '')} ${String(a.applicantLastName ?? '')}`.trim()
    const parents = (a.parents ?? {}) as Record<string, unknown>
    const appDate = a.applicationSubmittedAt || a.applicationIssuedAt || a.createdAt
    switch (searchBy) {
      case 'applicantName':
        return matchesTextPartial(fullName, q)
      case 'applicationNumber':
        return matchesIdExact(a.applicationNumber, q) || matchesIdExact(a.enquiryId, q)
      case 'admissionNumber':
        return matchesIdExact(a.enrollmentNumber, q) || matchesIdExact(a.enquiryId, q) || matchesIdExact(a.applicationNumber, q)
      case 'parentName':
        return (
          matchesTextPartial(a.parentName, q) ||
          matchesTextPartial(parents.parent1Name, q) ||
          matchesTextPartial(parents.parent2Name, q)
        )
      case 'parentPhone':
        return (
          matchesPhone(a.parentPhone, q) ||
          matchesPhone(parents.parent1Mobile, q) ||
          matchesPhone(parents.parent2Mobile, q)
        )
      case 'parentEmail':
        return (
          matchesTextPartial(a.parentEmail, q) ||
          matchesTextPartial(parents.parent1Email, q) ||
          matchesTextPartial(parents.parent2Email, q)
        )
      case 'applyingForClass':
        return matchesSelectExact(a.applyingForClass, q)
      case 'preferredAcademicYear':
        return matchesSelectExact(a.preferredAcademicYear, q)
      case 'applicationDate':
        return matchesDateExact(appDate, q)
      case 'status':
        return matchesSelectExact(a.status, q)
      default:
        return (
          matchesTextPartial(fullName, q) ||
          matchesTextPartial(a.applicationNumber, q) ||
          matchesTextPartial(a.enquiryId, q) ||
          matchesTextPartial(a.enrollmentNumber, q) ||
          matchesTextPartial(a.parentName, q) ||
          matchesTextPartial(parents.parent1Name, q) ||
          matchesPhone(a.parentPhone, q) ||
          matchesPhone(parents.parent1Mobile, q) ||
          matchesTextPartial(a.parentEmail, q) ||
          matchesTextPartial(parents.parent1Email, q) ||
          matchesTextPartial(a.applyingForClass, q) ||
          matchesTextPartial(a.preferredAcademicYear, q) ||
          String(appDate ?? '').slice(0, 10).includes(q) ||
          matchesTextPartial(a.status, q)
        )
    }
  })
}

export const admissionService = {
  ...base,

  async create(req: AuthRequest, body: Record<string, unknown>) {
    const nextBody = { ...body }
    await assertNoUnauthorizedFinancialFields(req, nextBody, APPLICATION_FINANCIAL_FIELDS)
    nextBody.status = normalizeAdmissionStatus(String(nextBody.status || 'enquiry_new'))
    if (nextBody.status === 'test_scheduled') {
      throw new AppError(400, 'Use Schedule Admission Test after completing required prerequisites.')
    }
    if (nextBody.status === 'application_submitted' && !nextBody.applicationSubmittedAt) {
      throw new AppError(403, 'Application submission must be completed by the parent.')
    }
    return base.create(req, nextBody)
  },

  async update(req: AuthRequest, id: string, body: Record<string, unknown>) {
    const tenantFilter = buildTenantFilter(req)
    const existing = await AdmissionModel.findOne({ id, ...tenantFilter }).lean()
    if (!existing) throw new AppError(404, 'Admission not found')

    const existingObj = existing as unknown as Record<string, unknown>
    await assertNoUnauthorizedFinancialFields(req, body, APPLICATION_FINANCIAL_FIELDS, existingObj)

    const nextBody: Record<string, unknown> = { ...body }
    if (typeof nextBody.status === 'string' && nextBody.status.trim()) {
      const normalized = normalizeAdmissionStatus(nextBody.status)
      const current = normalizeAdmissionStatus(String(existingObj.status || 'enquiry_new'))
      nextBody.status = normalized
      if (normalized === 'test_scheduled' && current !== 'test_scheduled') {
        throw new AppError(
          400,
          'Cannot directly set status to Test Scheduled. Complete prerequisites and use Schedule Admission Test.',
        )
      }
      if (
        normalized === 'application_submitted' &&
        current !== 'application_submitted' &&
        !existingObj.applicationSubmittedAt
      ) {
        throw new AppError(
          403,
          'Staff cannot mark an application as submitted manually; the parent must submit the application form.',
        )
      }
    }

    return base.update(req, id, nextBody)
  },

  async list(req: AuthRequest, query: Record<string, unknown> = {}) {
    const { page, limit, search, searchBy, sortBy, sortOrder, status, extra } = parseListQuery(query)
    const tenantFilter = buildTenantFilter(req)
    if (req.user?.role !== 'super_admin' && !tenantFilter.tenantId) {
      throw new AppError(403, 'Tenant scope required')
    }

    const filter: Record<string, unknown> = { ...tenantFilter }
    if (status && status !== 'active') {
      filter.status = status
    }
    if (extra.applyingForClass) filter.applyingForClass = extra.applyingForClass
    if (extra.preferredAcademicYear) filter.preferredAcademicYear = extra.preferredAcademicYear

    let items = (await AdmissionModel.find(filter).lean()) as unknown as Record<string, unknown>[]

    if (status === 'active') {
      items = items.filter((a) => ACTIVE_ADMISSION_STATUSES.has(String(a.status ?? '').toLowerCase()))
    }

    if (extra.applicationDate) {
      const targetDate = extra.applicationDate.slice(0, 10)
      items = items.filter((a) => matchesDateExact(a.applicationSubmittedAt || a.applicationIssuedAt || a.createdAt, targetDate))
    }

    items = filterAdmissionsByQuery(items, search, searchBy ?? query.searchBy)

    items = sortItems(items, sortBy, sortOrder as 'asc' | 'desc')
    return paginate(items, page, limit)
  },

  async getFilterOptions(req: AuthRequest) {
    const tenantFilter = buildTenantFilter(req)
    const [admissions, schoolClasses, years] = await Promise.all([
      AdmissionModel.find(tenantFilter).select('applyingForClass preferredAcademicYear status').lean(),
      SchoolClassModel.find(tenantFilter).select('name gradeLabel').lean(),
      AcademicYearModel.find(tenantFilter).select('label').lean(),
    ])

    const classSet = new Set<string>()
    const yearSet = new Set<string>()
    const statusSet = new Set<string>()

    for (const c of schoolClasses) {
      const label = (c.gradeLabel || c.name || '').trim()
      if (label) classSet.add(label)
    }
    for (const y of years) {
      if (y.label) yearSet.add(y.label.trim())
    }
    for (const adm of admissions) {
      if (adm.applyingForClass) classSet.add(adm.applyingForClass.trim())
      if (adm.preferredAcademicYear) yearSet.add(adm.preferredAcademicYear.trim())
      if (adm.status) statusSet.add(adm.status)
    }

    return {
      classes: [...classSet].sort(filterCollator.compare),
      academicYears: [...yearSet].sort(filterCollator.compare),
      statuses: [...statusSet].sort(),
    }
  },

  async getEnquiryOptions(req: AuthRequest, query: Record<string, unknown> = {}) {
    const tenantFilter = buildTenantFilter(req)
    const todayIso = new Date().toISOString().slice(0, 10)
    const currentCalYear = new Date().getFullYear()
    const normalizeDash = (s: string) => s.replace(/[\u2013\u2014]/g, '-').trim().toLowerCase()

    const requestedYear = typeof query.academicYear === 'string' ? query.academicYear.trim() : ''
    const historicalYear =
      typeof query.includeHistoricalYear === 'string' ? query.includeHistoricalYear.trim() : ''
    const historicalClass =
      typeof query.includeHistoricalClass === 'string' ? query.includeHistoricalClass.trim() : ''

    const [yearsRaw, classesRaw, catalogDoc] = await Promise.all([
      AcademicYearModel.find(tenantFilter).sort({ isCurrent: -1, start: 1, label: 1 }).lean(),
      SchoolClassModel.find({ ...tenantFilter, status: 'active' })
        .sort({ order: 1, gradeLabel: 1 })
        .lean(),
      SchoolCatalogModel.findOne(tenantFilter).lean(),
    ])

    const isYearExpired = (yr: { label?: string; end?: string; status?: string; isCurrent?: boolean }) => {
      if (yr.status === 'closed') return true
      if (yr.end && String(yr.end).slice(0, 10) < todayIso) return true
      if (!yr.end && !yr.isCurrent && yr.status !== 'active' && yr.label) {
        const matches = String(yr.label).match(/\d{4}/g)
        const endYear = matches?.length ? Number(matches[matches.length - 1]) : NaN
        if (!Number.isNaN(endYear) && endYear < currentCalYear) return true
      }
      return false
    }

    const activeYears = yearsRaw
      .filter((y) => !isYearExpired(y))
      .map((y) => ({
        id: y.id,
        label: y.label,
        start: y.start,
        end: y.end,
        status: y.status,
        isCurrent: Boolean(y.isCurrent),
        isHistorical: false,
      }))

    if (
      historicalYear &&
      !activeYears.some((y) => normalizeDash(y.label) === normalizeDash(historicalYear))
    ) {
      const matched = yearsRaw.find((y) => normalizeDash(y.label) === normalizeDash(historicalYear))
      activeYears.push({
        id: matched?.id || `hist-${historicalYear}`,
        label: matched?.label || historicalYear,
        start: matched?.start,
        end: matched?.end,
        status: matched?.status || 'closed',
        isCurrent: false,
        isHistorical: true,
      })
    }

    const selectedYearLabel =
      requestedYear ||
      activeYears.find((y) => y.isCurrent)?.label ||
      activeYears[0]?.label ||
      ''
    const selectedYearDoc = yearsRaw.find(
      (y) => normalizeDash(y.label) === normalizeDash(selectedYearLabel),
    )

    const yearScopedClasses = selectedYearLabel
      ? classesRaw.filter((c) => {
          if (selectedYearDoc && c.academicYearId && c.academicYearId === selectedYearDoc.id) {
            return true
          }
          return normalizeDash(String(c.academicYear ?? '')) === normalizeDash(selectedYearLabel)
        })
      : classesRaw

    const classes = yearScopedClasses.map((c, idx) => ({
      id: c.id,
      name: c.name,
      gradeLabel: c.gradeLabel || c.name,
      academicYear: c.academicYear,
      academicYearId: c.academicYearId,
      order: c.order ?? idx,
      isHistorical: false,
    }))

    if (
      historicalClass &&
      !classes.some((c) => normalizeDash(c.gradeLabel) === normalizeDash(historicalClass))
    ) {
      classes.push({
        id: `hist-${historicalClass}`,
        name: historicalClass,
        gradeLabel: historicalClass,
        academicYear: selectedYearLabel,
        academicYearId: selectedYearDoc?.id,
        order: 9999,
        isHistorical: true,
      })
    }

    const catalogBoards = Array.isArray(catalogDoc?.previousBoards) && catalogDoc.previousBoards.length
      ? catalogDoc.previousBoards
      : platformDefaultCatalog().previousBoards
    const boards = catalogBoards
      .filter((b) => b.active !== false)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((b) => ({
        id: b.id,
        label: b.label,
        code: b.code,
      }))

    return {
      academicYears: activeYears,
      defaultAcademicYear: activeYears.find((y) => y.isCurrent)?.label || activeYears[0]?.label || '',
      selectedAcademicYear: selectedYearLabel,
      classes,
      boards,
    }
  },

  async enroll(req: AuthRequest, id: string, body: Record<string, unknown> = {}) {
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id, ...tenantFilter })
    if (!admission) throw new AppError(404, 'Admission not found')

    const data = admission.toObject() as unknown as Record<string, unknown>
    if (data.enrolledStudentId || normalizeAdmissionStatus(String(data.status)) === 'enrolled') {
      throw new AppError(409, 'This admission record is already enrolled')
    }
    if (data.feePaymentStatus !== 'paid') {
      await assertAccountsTeam(
        req,
        'Only authorized Accounts Team members can confirm fee payment and enroll an unpaid admission.',
      )
    }
    const enrollable = ['fee_pending', 'offer_sent', 'approved']
    if (!enrollable.includes(String(data.status)) && data.feePaymentStatus !== 'paid') {
      throw new AppError(400, 'Admission must have confirmed fee payment (or be at fee/offer stage) before enrollment')
    }

    const studentId = `stu-${uuidv4().slice(0, 8)}`
    const parentId = `par-${uuidv4().slice(0, 8)}`
    const year = new Date().getFullYear()
    const enrollmentNumber = `ENR-${year}-${String(Date.now()).slice(-5)}`
    const klass = String(body.allocatedClass ?? data.allocatedClass ?? data.applyingForClass ?? '1')
    const section = String(body.allocatedSection ?? data.allocatedSection ?? 'A')
    const enrollmentDate = String(body.enrollmentDate ?? data.enrollmentDate ?? new Date().toISOString())
    const address = String(data.permanentAddress ?? data.address ?? data.currentAddress ?? '')
    const enrolledFields = buildEnrolledStudentFields(data)
    const form = (data.applicationFormData ?? {}) as Record<string, unknown>
    const studentEmail = pickString(
      form.studentEmail,
      form.applicantEmail,
      form.email,
      data.studentEmail,
    )?.toLowerCase()
    if (!studentEmail || !isValidEmail(studentEmail)) {
      throw new AppError(400, 'A valid student email is required before enrollment')
    }
    await assertStudentEmailUnique(
      String(data.tenantId),
      String(data.schoolId),
      studentEmail,
    )
    const dob = String(data.dateOfBirth || '').trim()
    if (dob) {
      const dupeByIdentity = await StudentModel.findOne({
        tenantId: String(data.tenantId),
        schoolId: String(data.schoolId),
        firstName: new RegExp(`^${String(data.applicantFirstName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
        lastName: new RegExp(`^${String(data.applicantLastName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
        dateOfBirth: dob,
      })
        .select('id studentCode')
        .lean()
      if (dupeByIdentity) {
        throw new AppError(
          409,
          `A student with the same name and date of birth already exists (${dupeByIdentity.studentCode || dupeByIdentity.id}).`,
          'DUPLICATE_STUDENT',
        )
      }
    }

    const parentName = String(data.parentName || '')
    const nameParts = parentName.trim().split(/\s+/)
    const parentFirst = nameParts[0] || 'Parent'
    const parentLast = nameParts.slice(1).join(' ') || 'Guardian'

    const parentEmail = pickString(data.parentEmail, form.parentEmail)?.toLowerCase()
    const parentPhone = pickString(data.parentPhone, form.parentPhone) || ''
    const resolvedCity = pickString(data.currentCity, data.city, form.currentCity, form.city) || 'Not Provided'
    const resolvedState = pickString(data.state, form.state) || 'Not Provided'
    const resolvedPincode = pickString(data.pincode, form.pincode) || '000000'
    const resolvedAddress = address || resolvedCity

    const existingParent = parentEmail
      ? await ParentModel.findOne({
          tenantId: String(data.tenantId),
          schoolId: String(data.schoolId),
          email: parentEmail,
        })
      : null

    const effectiveParentId = existingParent ? existingParent.id : parentId
    const parent = existingParent
      ? existingParent.toObject()
      : withTimestamps({
          id: parentId,
          tenantId: data.tenantId,
          schoolId: data.schoolId,
          firstName: parentFirst,
          lastName: parentLast,
          email: parentEmail || `${parentId}@placeholder.local`,
          phone: parentPhone || '0000000000',
          relation: 'guardian',
          occupation: (data.parents as Record<string, unknown> | undefined)?.parent1Occupation,
          childrenIds: [studentId],
          childrenNames: [`${data.applicantFirstName} ${data.applicantLastName}`],
          address: resolvedAddress,
          city: resolvedCity,
          state: resolvedState,
          pincode: resolvedPincode,
          status: 'active',
        })

    const student = withTimestamps({
      id: studentId,
      tenantId: data.tenantId,
      schoolId: data.schoolId,
      studentCode: enrollmentNumber,
      admissionNumber: enrollmentNumber,
      firstName: data.applicantFirstName,
      lastName: data.applicantLastName,
      email: studentEmail,
      phone: data.parentPhone,
      class: klass,
      section,
      batch: data.allocatedBatch ? String(data.allocatedBatch) : undefined,
      academicYear: data.preferredAcademicYear ? String(data.preferredAcademicYear) : undefined,
      program: data.applyingForClass ? `Class ${data.applyingForClass}` : undefined,
      rollNumber: `${klass}-${section}-${String(Date.now()).slice(-2)}`,
      parentId: effectiveParentId,
      parentName,
      nationality: data.nationality ? String(data.nationality) : undefined,
      religion: enrolledFields.religion,
      motherTongue: enrolledFields.motherTongue,
      aadhaarNumber: data.aadhaarNumber ? String(data.aadhaarNumber) : undefined,
      guardianName: enrolledFields.guardianName,
      guardianPhone: enrolledFields.guardianPhone,
      guardianRelation: enrolledFields.guardianRelation || parent.relation,
      emergencyContacts: enrolledFields.emergencyContacts,
      communicationHistory: enrolledFields.communicationHistory,
      photographUrl: enrolledFields.photographUrl,
      documents: mapAdmissionDocumentsToStudent(
        data.documentsReceived as Record<string, unknown> | undefined,
      ),
      hostelRequired: Boolean(data.hostelRequired ?? formBool(form.hostelRequired)),
      hostelBlock: enrolledFields.hostelBlock,
      hostelRoom: enrolledFields.hostelRoom,
      transportRequired: Boolean(data.transportRequired ?? formBool(form.transportRequired)),
      transportRoute: enrolledFields.transportRoute,
      transportStop: enrolledFields.transportStop,
      admissionId: id,
      enquiryId: data.enquiryId ? String(data.enquiryId) : undefined,
      applicationNumber: data.applicationNumber ? String(data.applicationNumber) : undefined,
      registrationMode: 'admission',
      createdBy: req.user?.email || 'System',
      status: 'active',
      dateOfBirth: data.dateOfBirth,
      gender: data.gender,
      address: resolvedAddress,
      city: resolvedCity,
      state: resolvedState,
      country: data.country ? String(data.country) : undefined,
      countryCode: data.countryCode ? String(data.countryCode) : undefined,
      stateCode: data.stateCode ? String(data.stateCode) : undefined,
      cityId: data.cityId ? String(data.cityId) : undefined,
      academicHistory: data.academicHistory as Record<string, unknown> | undefined,
      pincode: resolvedPincode,
      bloodGroup: data.bloodGroup,
      enrollmentDate,
    })

    if (existingParent) {
      await ParentModel.updateOne(
        { id: existingParent.id },
        {
          $addToSet: {
            childrenIds: studentId,
            childrenNames: `${data.applicantFirstName} ${data.applicantLastName}`,
          },
        },
      )
    } else {
      await ParentModel.create(parent)
    }
    await StudentModel.create(student)
    const relationship = String(enrolledFields.guardianRelation || parent.relation || 'guardian').toLowerCase()
    await StudentParentLinkModel.create(
      withTimestamps({
        id: `spl-${uuidv4().slice(0, 8)}`,
        tenantId: String(data.tenantId),
        schoolId: String(data.schoolId),
        studentId,
        parentId: effectiveParentId,
        relationship,
        isPrimary: true,
        linkedBy: req.user?.email || 'System',
        linkedAt: enrollmentDate,
      }),
    )
    const family = await ensureFamilyForVerifiedParent(
      {
        tenantId: String(data.tenantId),
        schoolId: String(data.schoolId),
      },
      {
        parentId: effectiveParentId,
        studentId,
        admissionId: id,
        actor: req.user?.email || 'System',
      },
    )
    if (family?.id) {
      await StudentModel.updateOne({ id: studentId }, { $set: { familyId: family.id } })
    }
    await ensureStudentUser({
      id: studentId,
      tenantId: String(data.tenantId),
      schoolId: String(data.schoolId),
      email: studentEmail,
      firstName: String(data.applicantFirstName),
      lastName: String(data.applicantLastName),
    })
    await AdmissionModel.updateOne(
      { id },
      {
        $set: {
          status: 'enrolled',
          enrollmentNumber,
          enrollmentDate,
          allocatedClass: klass,
          allocatedSection: section,
          enrolledStudentId: studentId,
          enrolledParentId: effectiveParentId,
          ...(family?.id ? { familyId: family.id } : {}),
          feePaymentStatus: 'paid',
          convertedAt: enrollmentDate,
          convertedBy: req.user?.email || 'System',
          registrationMode: 'admission',
          updatedAt: new Date().toISOString(),
        },
      },
    )

    const tenantId = String(data.tenantId)
    const schoolId = String(data.schoolId)
    await createStudentTimelineEvent({
      tenantId,
      schoolId,
      studentId,
      type: 'admission',
      title: 'Admission completed',
      description: `Enrolled from admission ${String((data as { enquiryNumber?: string }).enquiryNumber || id)}`,
      occurredAt: enrollmentDate,
      recordedBy: req.user?.email || 'System',
      metadata: { admissionId: id },
    })
    await createStudentTimelineEvent({
      tenantId,
      schoolId,
      studentId,
      type: 'enrollment',
      title: 'Student enrolled',
      description: `Class ${klass}-${section}`,
      occurredAt: enrollmentDate,
      recordedBy: req.user?.email || 'System',
    })

    await cacheDelPattern('cache:*/school/*')
    return student
  },
}
