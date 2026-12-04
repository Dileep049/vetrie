import { v4 as uuidv4 } from 'uuid'
import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import {
  StudentModel,
  type IStudent,
  type IStudentHealthCheckup,
  type IStudentMedicalRecord,
  type IStudentVaccination,
} from '../models/Student.js'
import { AppError } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import { studentAuthService } from './studentAuth.service.js'

const FULL_HEALTH_ROLES = new Set(['admin', 'principal', 'hr', 'hod', 'super_admin'])
const EMERGENCY_HEALTH_ROLES = new Set(['teacher', 'staff'])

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
  if (role === 'student') return true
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

function getHealthData(student: IStudent) {
  return (student.health || {}) as {
    vaccinations?: IStudentVaccination[]
    checkups?: IStudentHealthCheckup[]
    medicalRecords?: IStudentMedicalRecord[]
  }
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

export function buildHealthPayload(student: IStudent, req: AuthRequest) {
  const full = canViewFullHealth(req)
  const emergency = canViewEmergencyHealth(req)
  const isStudent = req.user?.role === 'student'
  const manage = canManageHealth(req)

  if (!emergency) {
    throw new AppError(403, 'You do not have permission to view health information')
  }

  const healthData = getHealthData(student)

  if (full) {
    return {
      summary: buildSummary(student, true),
      vaccinations: healthData.vaccinations || [],
      checkups: healthData.checkups || [],
      medicalRecords: healthData.medicalRecords || [],
      canViewEmergencyHealth: true,
      canViewFullHealth: true,
      canManageHealth: manage,
    }
  }

  if (isStudent) {
    return {
      summary: buildSummary(student, false),
      vaccinations: healthData.vaccinations || [],
      checkups: healthData.checkups || [],
      medicalRecords: [],
      canViewEmergencyHealth: true,
      canViewFullHealth: false,
      canManageHealth: false,
    }
  }

  return {
    summary: {
      bloodGroup: student.bloodGroup,
      allergies: student.allergies,
    },
    vaccinations: [],
    checkups: [],
    medicalRecords: [],
    canViewEmergencyHealth: true,
    canViewFullHealth: false,
    canManageHealth: false,
  }
}

async function loadStudent(req: AuthRequest, studentId: string) {
  await studentAuthService.assertStudentProfileAccess(req, studentId)
  const tenantFilter = buildTenantFilter(req)
  const student = await StudentModel.findOne({ id: studentId, ...tenantFilter })
  if (!student) throw new AppError(404, 'Student not found')
  return student
}

function assertCanManage(req: AuthRequest) {
  if (!canManageHealth(req)) {
    throw new AppError(403, 'You do not have permission to manage health records')
  }
}

export const studentHealthService = {
  canViewFullHealth,
  canViewEmergencyHealth,
  canManageHealth,

  async getHealth(req: AuthRequest, studentId: string) {
    const student = await loadStudent(req, studentId)
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async updateSummary(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId)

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

    student.updatedAt = new Date().toISOString()
    await student.save()
    await invalidateCaches()
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async addVaccination(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId)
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
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async updateVaccination(
    req: AuthRequest,
    studentId: string,
    vaccId: string,
    body: Record<string, unknown>,
  ) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId)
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
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async deleteVaccination(req: AuthRequest, studentId: string, vaccId: string) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId)
    const health = getHealthData(student.toObject() as IStudent)
    const vaccinations = (health.vaccinations || []).filter((v) => v.id !== vaccId)
    if (vaccinations.length === (health.vaccinations || []).length) {
      throw new AppError(404, 'Vaccination record not found')
    }
    student.health = { ...health, vaccinations }
    student.updatedAt = new Date().toISOString()
    await student.save()
    await invalidateCaches()
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async addCheckup(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId)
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
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async updateCheckup(
    req: AuthRequest,
    studentId: string,
    checkupId: string,
    body: Record<string, unknown>,
  ) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId)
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
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async deleteCheckup(req: AuthRequest, studentId: string, checkupId: string) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId)
    const health = getHealthData(student.toObject() as IStudent)
    const checkups = (health.checkups || []).filter((c) => c.id !== checkupId)
    if (checkups.length === (health.checkups || []).length) {
      throw new AppError(404, 'Check-up record not found')
    }
    student.health = { ...health, checkups }
    student.updatedAt = new Date().toISOString()
    await student.save()
    await invalidateCaches()
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async addMedicalRecord(req: AuthRequest, studentId: string, body: Record<string, unknown>) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId)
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
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async updateMedicalRecord(
    req: AuthRequest,
    studentId: string,
    recordId: string,
    body: Record<string, unknown>,
  ) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId)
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
    return buildHealthPayload(student.toObject() as IStudent, req)
  },

  async deleteMedicalRecord(req: AuthRequest, studentId: string, recordId: string) {
    assertCanManage(req)
    const student = await loadStudent(req, studentId)
    const health = getHealthData(student.toObject() as IStudent)
    const medicalRecords = (health.medicalRecords || []).filter((r) => r.id !== recordId)
    if (medicalRecords.length === (health.medicalRecords || []).length) {
      throw new AppError(404, 'Medical record not found')
    }
    student.health = { ...health, medicalRecords }
    student.updatedAt = new Date().toISOString()
    await student.save()
    await invalidateCaches()
    return buildHealthPayload(student.toObject() as IStudent, req)
  },
}
