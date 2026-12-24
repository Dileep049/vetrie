import { existsSync } from 'fs'
import path from 'path'
import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { UPLOADS_ROOT } from './upload.service.js'
import { studentAuthService } from './studentAuth.service.js'
import {
  StudentModel,
  type IStudent,
  type IStudentHealthCheckup,
  type IStudentHealthData,
  type IStudentMedicalRecord,
  type IStudentVaccination,
} from '../models/Student.js'
import { AppError } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import {
  evaluateSectionAccess,
  getOrInitPolicy,
  recordStudentAccessAudit,
  resolveCallerContext,
  resolveEffectiveHealthFields,
} from './studentAccessSecurity.service.js'

const FULL_HEALTH_ROLES = new Set(['admin', 'principal', 'hr', 'hod', 'super_admin', 'medical_staff'])
const EMERGENCY_HEALTH_ROLES = new Set(['teacher', 'staff', 'class_teacher'])

const MEDICAL_CATEGORIES = new Set(['illness', 'injury', 'chronic', 'surgery', 'other'])
const CHECKUP_TYPES = new Set(['annual', 'dental', 'vision', 'general', 'other'])

function actorLabel(req: AuthRequest) {
  return req.user?.email || req.user?.sub || 'System'
}

export function canViewFullHealth(req: AuthRequest): boolean {
  const role = req.user?.role
  return Boolean(role && FULL_HEALTH_ROLES.has(role))
}

export function canViewEmergencyHealth(req: AuthRequest): boolean {
  const role = req.user?.role
  if (!role) return false
  if (FULL_HEALTH_ROLES.has(role)) return true
  if (EMERGENCY_HEALTH_ROLES.has(role)) return true
  if (role === 'student' || role === 'parent') return true
  return false
}

export function canManageHealth(req: AuthRequest): boolean {
  if (req.user?.role === 'student' || req.user?.role === 'parent') return false
  return canViewFullHealth(req)
}

async function invalidateCaches() {
  await Promise.all([
    cacheDelPattern('cache:*/school/students*'),
    cacheDelPattern('cache:*/school/stats*'),
  ])
}

function getHealthData(student: IStudent): IStudentHealthData {
  return (student.health || {}) as IStudentHealthData
}

function buildSummary(student: IStudent, includeStaffNotes: boolean) {
  const summary: Record<string, unknown> = {
    bloodGroup: student.bloodGroup,
    allergies: student.allergies,
  }
  if (includeStaffNotes) {
    summary.medications = student.medications
    summary.specialNeeds = student.specialNeeds
    summary.medicalNotes = student.medicalNotes
  }
  return summary
}

async function buildHealthPayload(student: IStudent, req: AuthRequest) {
  const ctx = await resolveCallerContext(req, student)
  const policy = await getOrInitPolicy(student.tenantId, student.schoolId)
  const sectionCheck = await evaluateSectionAccess(req, {
    section: 'health',
    action: 'view',
    student,
    policy,
    ctx,
  })
  const editCheck = await evaluateSectionAccess(req, {
    section: 'health',
    action: 'edit',
    student,
    policy,
    ctx,
  })

  if (!sectionCheck.allowed) {
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_health',
      profileSection: 'health',
      action: 'permission_denied',
      granted: false,
      reason: sectionCheck.reason,
    })
    throw new AppError(403, sectionCheck.reason || 'You do not have permission to view health information')
  }

  const fieldRules = resolveEffectiveHealthFields(ctx, policy)
  if (fieldRules.explicitDeny) {
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_health',
      profileSection: 'health',
      action: 'permission_denied',
      granted: false,
      reason: 'Health access explicitly denied by rule',
    })
    throw new AppError(403, 'Health record access denied for your role')
  }

  const healthData = getHealthData(student)
  const isParentOrStudent = ctx.userRole === 'parent' || ctx.userRole === 'student'
  const parentPublished = healthData.publishedToParent !== false
  const studentPublished = healthData.publishedToStudent !== false
  const canSeeFullMedical =
    fieldRules.medicalHistory &&
    (!isParentOrStudent ||
      (ctx.userRole === 'parent' ? parentPublished : studentPublished))

  const summary: Record<string, unknown> = {}
  if (fieldRules.bloodGroup || fieldRules.emergencyMedical) summary.bloodGroup = student.bloodGroup
  if (fieldRules.allergies || fieldRules.emergencyMedical) summary.allergies = student.allergies
  if (fieldRules.emergencyMedical) summary.emergencyAlert = healthData.emergencyAlert
  if (fieldRules.medications) summary.medications = student.medications
  if (fieldRules.medicalHistory && canSeeFullMedical) {
    summary.specialNeeds = student.specialNeeds
    summary.medicalConditions = healthData.medicalConditions
  }
  if (fieldRules.disabilityInfo && canSeeFullMedical) {
    summary.disabilityInfo = healthData.disabilityInfo
  }
  if (fieldRules.doctorHospitalDetails && canSeeFullMedical) {
    summary.doctorName = healthData.doctorName
    summary.hospitalName = healthData.hospitalName
    summary.doctorContact = healthData.doctorContact
  }
  if (fieldRules.confidentialMedicalNotes) {
    summary.medicalNotes = student.medicalNotes
    summary.confidentialMedicalNotes = healthData.confidentialMedicalNotes
  }

  return {
    summary,
    vaccinations: fieldRules.vaccinations && canSeeFullMedical ? (healthData.vaccinations || []) : [],
    checkups: fieldRules.checkups && canSeeFullMedical ? (healthData.checkups || []) : [],
    medicalRecords:
      fieldRules.medicalHistory && canSeeFullMedical
        ? (healthData.medicalRecords || []).map((rec) =>
            fieldRules.medicalCertificates ? rec : { ...rec, attachmentUrl: undefined },
          )
        : [],
    fieldPermissions: fieldRules,
    canViewEmergencyHealth: Boolean(fieldRules.emergencyMedical || fieldRules.allergies || fieldRules.bloodGroup),
    canViewFullHealth: Boolean(canSeeFullMedical),
    canManageHealth: Boolean((editCheck.allowed || fieldRules.canEdit) && !isParentOrStudent),
  }
}

async function loadStudent(
  req: AuthRequest,
  studentId: string,
  action: 'view' | 'edit' | 'create' | 'delete' | 'download' = 'view',
) {
  const tenantFilter = buildTenantFilter(req)
  const student = await StudentModel.findOne({ id: studentId, ...tenantFilter })
  if (!student) throw new AppError(404, 'Student not found')

  const evalRes = await evaluateSectionAccess(req, {
    section: 'health',
    action,
    student: student.toObject() as IStudent,
  })
  if (!evalRes.allowed) {
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_health',
      profileSection: 'health',
      action: 'permission_denied',
      granted: false,
      reason: evalRes.reason,
    })
    throw new AppError(403, evalRes.reason || 'You do not have permission to access this student health record')
  }
  return student
}

function assertCanManage(req: AuthRequest) {
  if (req.user?.role === 'student' || req.user?.role === 'parent') {
    throw new AppError(403, 'You do not have permission to manage health records')
  }
}

export const studentHealthService = {
  canViewFullHealth,
  canViewEmergencyHealth,
  canManageHealth,

  async assertCanManageStudentHealth(
    req: AuthRequest,
    studentId: string,
    action: 'create' | 'edit' | 'delete' = 'create',
  ) {
    assertCanManage(req)
    return loadStudent(req, studentId, action)
  },

  async getProtectedHealthAttachment(req: AuthRequest, studentId: string, rawUrl: string) {
    await studentAuthService.assertStudentProfileAccess(req, studentId)
    const studentDoc = await loadStudent(req, studentId, 'download')
    const student = studentDoc.toObject() as IStudent
    const ctx = await resolveCallerContext(req, student)
    const policy = await getOrInitPolicy(student.tenantId, student.schoolId)
    const fieldRules = resolveEffectiveHealthFields(ctx, policy)
    if (fieldRules.explicitDeny || !fieldRules.medicalCertificates) {
      await recordStudentAccessAudit(req, {
        tenantId: student.tenantId,
        schoolId: student.schoolId,
        studentId: student.id,
        module: 'student_health',
        profileSection: 'health',
        recordCategory: 'medical_certificates',
        action: 'permission_denied',
        granted: false,
        reason: 'User does not have permission to download medical certificates',
      })
      throw new AppError(403, 'You do not have permission to download health attachments')
    }

    const health = getHealthData(student)
    const referencedUrls = new Set(
      [
        ...(health.checkups || []).map((c) => c.attachmentUrl),
        ...(health.medicalRecords || []).map((r) => r.attachmentUrl),
      ]
        .filter(Boolean)
        .map((u) => String(u).trim()),
    )
    const cleaned = String(rawUrl || '').trim()
    if (!cleaned || !referencedUrls.has(cleaned)) {
      throw new AppError(404, 'Health attachment not found for this student')
    }

    const relativeUrl = cleaned.replace(/^\/+/, '').replace(/^uploads\//, '')
    const healthRoot = path.resolve(UPLOADS_ROOT, 'health-attachments')
    const resolvedPath = path.resolve(UPLOADS_ROOT, relativeUrl)
    if (!resolvedPath.startsWith(healthRoot + path.sep)) {
      throw new AppError(403, 'Invalid health attachment path')
    }
    if (!existsSync(resolvedPath)) {
      throw new AppError(404, 'Stored health attachment file is missing on server')
    }

    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_health',
      profileSection: 'health',
      recordCategory: 'medical_certificates',
      action: 'download',
      granted: true,
    })

    return {
      filePath: resolvedPath,
      fileName: path.basename(resolvedPath),
    }
  },

  async getHealth(req: AuthRequest, studentId: string) {
    const student = await loadStudent(req, studentId, 'view')
    const payload = await buildHealthPayload(student.toObject() as IStudent, req)
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_health',
      profileSection: 'health',
      action: 'view',
      granted: true,
    })
    return payload
  },

  async updateSummary(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId, 'edit')
    const health = getHealthData(student.toObject() as IStudent)

    if (body.bloodGroup !== undefined) {
      student.bloodGroup = String(body.bloodGroup || '').trim() || undefined
    }
    if (body.allergies !== undefined) {
      student.allergies = String(body.allergies || '').trim() || undefined
    }
    if (body.medications !== undefined) {
      student.medications = String(body.medications || '').trim() || undefined
    }
    if (body.specialNeeds !== undefined) {
      student.specialNeeds = String(body.specialNeeds || '').trim() || undefined
    }
    if (body.medicalNotes !== undefined) {
      student.medicalNotes = String(body.medicalNotes || '').trim() || undefined
    }
    student.health = {
      ...health,
      ...(body.medicalConditions !== undefined ? { medicalConditions: String(body.medicalConditions || '').trim() || undefined } : {}),
      ...(body.disabilityInfo !== undefined ? { disabilityInfo: String(body.disabilityInfo || '').trim() || undefined } : {}),
      ...(body.doctorName !== undefined ? { doctorName: String(body.doctorName || '').trim() || undefined } : {}),
      ...(body.hospitalName !== undefined ? { hospitalName: String(body.hospitalName || '').trim() || undefined } : {}),
      ...(body.doctorContact !== undefined ? { doctorContact: String(body.doctorContact || '').trim() || undefined } : {}),
      ...(body.confidentialMedicalNotes !== undefined ? { confidentialMedicalNotes: String(body.confidentialMedicalNotes || '').trim() || undefined } : {}),
      ...(body.emergencyAlert !== undefined ? { emergencyAlert: String(body.emergencyAlert || '').trim() || undefined } : {}),
      ...(body.publishedToParent !== undefined ? { publishedToParent: Boolean(body.publishedToParent) } : {}),
      ...(body.publishedToStudent !== undefined ? { publishedToStudent: Boolean(body.publishedToStudent) } : {}),
    }

    student.updatedAt = new Date().toISOString()
    await student.save()
    await invalidateCaches()
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_health',
      profileSection: 'health',
      action: 'edit',
      granted: true,
    })
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async addVaccination(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId, 'create')
    const vaccineName = String(body.vaccineName || '').trim()
    const administeredOn = String(body.administeredOn || '').trim()
    if (!vaccineName) throw new AppError(400, 'Vaccine name is required')
    if (!administeredOn) throw new AppError(400, 'Administered date is required')

    const entry: IStudentVaccination = {
      id: `vac-${uuidv4().slice(0, 8)}`,
      vaccineName,
      dose: body.dose ? String(body.dose) : undefined,
      administeredOn,
      nextDueOn: body.nextDueOn ? String(body.nextDueOn) : undefined,
      administeredBy: body.administeredBy ? String(body.administeredBy) : actorLabel(req),
      notes: body.notes ? String(body.notes) : undefined,
    }

    const health = getHealthData(student.toObject() as IStudent)
    const vaccinations = [...(health.vaccinations || []), entry]
    student.health = { ...health, vaccinations }
    student.updatedAt = new Date().toISOString()
    await student.save()
    await invalidateCaches()
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_health',
      profileSection: 'health',
      recordCategory: 'vaccinations',
      action: 'create',
      granted: true,
    })
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async updateVaccination(
    req: AuthRequest,
    studentId: string,
    vaccId: string,
    body: Record<string, unknown>,
  ) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId, 'edit')
    const health = getHealthData(student.toObject() as IStudent)
    const vaccinations = health.vaccinations || []
    const index = vaccinations.findIndex((v) => v.id === vaccId)
    if (index < 0) throw new AppError(404, 'Vaccination record not found')

    const current = vaccinations[index]
    vaccinations[index] = {
      ...current,
      vaccineName: body.vaccineName !== undefined ? String(body.vaccineName) : current.vaccineName,
      dose: body.dose !== undefined ? String(body.dose || '') || undefined : current.dose,
      administeredOn: body.administeredOn !== undefined
        ? String(body.administeredOn)
        : current.administeredOn,
      nextDueOn: body.nextDueOn !== undefined
        ? String(body.nextDueOn || '') || undefined
        : current.nextDueOn,
      administeredBy: body.administeredBy !== undefined
        ? String(body.administeredBy || '') || undefined
        : current.administeredBy,
      notes: body.notes !== undefined ? String(body.notes || '') || undefined : current.notes,
    }

    student.health = { ...health, vaccinations }
    student.updatedAt = new Date().toISOString()
    await student.save()
    await invalidateCaches()
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_health',
      profileSection: 'health',
      recordCategory: 'vaccinations',
      action: 'edit',
      granted: true,
    })
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async deleteVaccination(req: AuthRequest, studentId: string, vaccId: string) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId, 'delete')
    const health = getHealthData(student.toObject() as IStudent)
    const vaccinations = (health.vaccinations || []).filter((v) => v.id !== vaccId)
    if (vaccinations.length === (health.vaccinations || []).length) {
      throw new AppError(404, 'Vaccination record not found')
    }
    student.health = { ...health, vaccinations }
    student.updatedAt = new Date().toISOString()
    await student.save()
    await invalidateCaches()
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_health',
      profileSection: 'health',
      recordCategory: 'vaccinations',
      action: 'delete',
      granted: true,
    })
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async addCheckup(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId, 'create')
    const checkupDate = String(body.checkupDate || '').trim()
    const type = String(body.type || 'general').trim().toLowerCase()
    if (!checkupDate) throw new AppError(400, 'Check-up date is required')
    if (!CHECKUP_TYPES.has(type)) throw new AppError(400, 'Invalid check-up type')

    const entry: IStudentHealthCheckup = {
      id: `chk-${uuidv4().slice(0, 8)}`,
      checkupDate,
      type,
      heightCm: body.heightCm != null ? Number(body.heightCm) : undefined,
      weightKg: body.weightKg != null ? Number(body.weightKg) : undefined,
      findings: body.findings ? String(body.findings) : undefined,
      recommendations: body.recommendations ? String(body.recommendations) : undefined,
      conductedBy: body.conductedBy ? String(body.conductedBy) : actorLabel(req),
      attachmentUrl: body.attachmentUrl ? String(body.attachmentUrl) : undefined,
    }

    const health = getHealthData(student.toObject() as IStudent)
    const checkups = [...(health.checkups || []), entry]
    student.health = { ...health, checkups }
    student.updatedAt = new Date().toISOString()
    await student.save()
    await invalidateCaches()
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_health',
      profileSection: 'health',
      recordCategory: 'checkups',
      action: 'create',
      granted: true,
    })
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async updateCheckup(
    req: AuthRequest,
    studentId: string,
    checkupId: string,
    body: Record<string, unknown>,
  ) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId, 'edit')
    const health = getHealthData(student.toObject() as IStudent)
    const checkups = health.checkups || []
    const index = checkups.findIndex((c) => c.id === checkupId)
    if (index < 0) throw new AppError(404, 'Check-up record not found')

    const current = checkups[index]
    const type = body.type !== undefined ? String(body.type).toLowerCase() : current.type
    if (body.type !== undefined && !CHECKUP_TYPES.has(type)) {
      throw new AppError(400, 'Invalid check-up type')
    }

    checkups[index] = {
      ...current,
      checkupDate: body.checkupDate !== undefined ? String(body.checkupDate) : current.checkupDate,
      type,
      heightCm: body.heightCm !== undefined
        ? (body.heightCm != null ? Number(body.heightCm) : undefined)
        : current.heightCm,
      weightKg: body.weightKg !== undefined
        ? (body.weightKg != null ? Number(body.weightKg) : undefined)
        : current.weightKg,
      findings: body.findings !== undefined
        ? String(body.findings || '') || undefined
        : current.findings,
      recommendations: body.recommendations !== undefined
        ? String(body.recommendations || '') || undefined
        : current.recommendations,
      conductedBy: body.conductedBy !== undefined
        ? String(body.conductedBy || '') || undefined
        : current.conductedBy,
      attachmentUrl: body.attachmentUrl !== undefined
        ? String(body.attachmentUrl || '') || undefined
        : current.attachmentUrl,
    }

    student.health = { ...health, checkups }
    student.updatedAt = new Date().toISOString()
    await student.save()
    await invalidateCaches()
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_health',
      profileSection: 'health',
      recordCategory: 'checkups',
      action: 'edit',
      granted: true,
    })
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async deleteCheckup(req: AuthRequest, studentId: string, checkupId: string) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId, 'delete')
    const health = getHealthData(student.toObject() as IStudent)
    const checkups = (health.checkups || []).filter((c) => c.id !== checkupId)
    if (checkups.length === (health.checkups || []).length) {
      throw new AppError(404, 'Check-up record not found')
    }
    student.health = { ...health, checkups }
    student.updatedAt = new Date().toISOString()
    await student.save()
    await invalidateCaches()
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_health',
      profileSection: 'health',
      recordCategory: 'checkups',
      action: 'delete',
      granted: true,
    })
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async addMedicalRecord(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId, 'create')
    const title = String(body.title || '').trim()
    const recordDate = String(body.recordDate || '').trim()
    const category = String(body.category || 'other').trim().toLowerCase() as IStudentMedicalRecord['category']
    if (!title) throw new AppError(400, 'Record title is required')
    if (!recordDate) throw new AppError(400, 'Record date is required')
    if (!MEDICAL_CATEGORIES.has(category)) throw new AppError(400, 'Invalid medical record category')

    const entry: IStudentMedicalRecord = {
      id: `med-${uuidv4().slice(0, 8)}`,
      title,
      recordDate,
      category,
      description: body.description ? String(body.description) : undefined,
      treatment: body.treatment ? String(body.treatment) : undefined,
      attachmentUrl: body.attachmentUrl ? String(body.attachmentUrl) : undefined,
      recordedBy: actorLabel(req),
    }

    const health = getHealthData(student.toObject() as IStudent)
    const medicalRecords = [...(health.medicalRecords || []), entry]
    student.health = { ...health, medicalRecords }
    student.updatedAt = new Date().toISOString()
    await student.save()
    await invalidateCaches()
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_health',
      profileSection: 'health',
      recordCategory: 'medical_records',
      action: 'create',
      granted: true,
    })
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async updateMedicalRecord(
    req: AuthRequest,
    studentId: string,
    recordId: string,
    body: Record<string, unknown>,
  ) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId, 'edit')
    const health = getHealthData(student.toObject() as IStudent)
    const medicalRecords = health.medicalRecords || []
    const index = medicalRecords.findIndex((r) => r.id === recordId)
    if (index < 0) throw new AppError(404, 'Medical record not found')

    const current = medicalRecords[index]
    const category = body.category !== undefined
      ? String(body.category).toLowerCase() as IStudentMedicalRecord['category']
      : current.category
    if (body.category !== undefined && !MEDICAL_CATEGORIES.has(category)) {
      throw new AppError(400, 'Invalid medical record category')
    }

    medicalRecords[index] = {
      ...current,
      title: body.title !== undefined ? String(body.title) : current.title,
      recordDate: body.recordDate !== undefined ? String(body.recordDate) : current.recordDate,
      category,
      description: body.description !== undefined
        ? String(body.description || '') || undefined
        : current.description,
      treatment: body.treatment !== undefined
        ? String(body.treatment || '') || undefined
        : current.treatment,
      attachmentUrl: body.attachmentUrl !== undefined
        ? String(body.attachmentUrl || '') || undefined
        : current.attachmentUrl,
    }

    student.health = { ...health, medicalRecords }
    student.updatedAt = new Date().toISOString()
    await student.save()
    await invalidateCaches()
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_health',
      profileSection: 'health',
      recordCategory: 'medical_records',
      action: 'edit',
      granted: true,
    })
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async deleteMedicalRecord(req: AuthRequest, studentId: string, recordId: string) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId, 'delete')
    const health = getHealthData(student.toObject() as IStudent)
    const medicalRecords = (health.medicalRecords || []).filter((r) => r.id !== recordId)
    if (medicalRecords.length === (health.medicalRecords || []).length) {
      throw new AppError(404, 'Medical record not found')
    }
    student.health = { ...health, medicalRecords }
    student.updatedAt = new Date().toISOString()
    await student.save()
    await invalidateCaches()
    await recordStudentAccessAudit(req, {
      tenantId: student.tenantId,
      schoolId: student.schoolId,
      studentId: student.id,
      module: 'student_health',
      profileSection: 'health',
      recordCategory: 'medical_records',
      action: 'delete',
      granted: true,
    })
    return buildHealthPayload(student.toObject() as IStudent, req)
  },
}
