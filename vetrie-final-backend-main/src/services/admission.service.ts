import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { AdmissionModel } from '../models/Admission.js'
import { ParentModel } from '../models/Parent.js'
import { StudentModel } from '../models/Student.js'
import { withTimestamps } from '../models/base.js'
import { createStudentTimelineEvent } from './studentTimeline.service.js'
import { mapAdmissionDocumentsToStudent } from './student.service.js'
import { assertStudentEmailUnique, ensureStudentUser } from './studentAuth.service.js'
import { isValidEmail } from './mail.service.js'
import { AppError } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { createEntityService } from './base/entity.service.js'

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

export const admissionService = {
  ...base,

  async enroll(req: AuthRequest, id: string, body: Record<string, unknown> = {}) {
    const tenantFilter = buildTenantFilter(req)
    const admission = await AdmissionModel.findOne({ id, ...tenantFilter })
    if (!admission) throw new AppError(404, 'Admission not found')

    const data = admission.toObject() as unknown as Record<string, unknown>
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

    const parentName = String(data.parentName || '')
    const nameParts = parentName.trim().split(/\s+/)
    const parentFirst = nameParts[0] || 'Parent'
    const parentLast = nameParts.slice(1).join(' ') || 'Guardian'

    const parent = withTimestamps({
      id: parentId,
      tenantId: data.tenantId,
      schoolId: data.schoolId,
      firstName: parentFirst,
      lastName: parentLast,
      email: data.parentEmail,
      phone: data.parentPhone,
      relation: 'guardian',
      occupation: (data.parents as Record<string, unknown> | undefined)?.parent1Occupation,
      childrenIds: [studentId],
      childrenNames: [`${data.applicantFirstName} ${data.applicantLastName}`],
      address,
      city: data.currentCity || data.city || '',
      state: data.state || '',
      pincode: data.pincode || '',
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
      parentId,
      parentName,
      nationality: data.nationality ? String(data.nationality) : undefined,
      religion: enrolledFields.religion,
      motherTongue: enrolledFields.motherTongue,
      aadhaarNumber: data.aadhaarNumber ? String(data.aadhaarNumber) : undefined,
      guardianName: enrolledFields.guardianName,
      guardianPhone: enrolledFields.guardianPhone,
      guardianRelation: enrolledFields.guardianRelation,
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
      status: 'active',
      dateOfBirth: data.dateOfBirth,
      gender: data.gender,
      address,
      city: data.currentCity || data.city || '',
      state: data.state || '',
      pincode: data.pincode || '',
      bloodGroup: data.bloodGroup,
      enrollmentDate,
    })

    await ParentModel.create(parent)
    await StudentModel.create(student)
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
          enrolledParentId: parentId,
          feePaymentStatus: 'paid',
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
