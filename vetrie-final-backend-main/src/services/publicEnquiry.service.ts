import { v4 as uuidv4 } from 'uuid'
import { SchoolModel, type ISchool } from '../models/School.js'
import { AdmissionModel } from '../models/Admission.js'
import { AcademicYearModel } from '../models/AcademicYear.js'
import { SchoolClassModel } from '../models/SchoolClass.js'
import { withTimestamps } from '../models/base.js'
import { AppError } from '../utils/response.js'
import { cacheDelPattern } from '../config/redis.js'
import type { PublicEnquiryInput } from '../validators/publicEnquiry.js'

function normalizeOrigin(origin: string): string {
  try {
    const url = new URL(origin)
    return `${url.protocol}//${url.host}`.toLowerCase()
  } catch {
    return origin.trim().toLowerCase().replace(/\/$/, '')
  }
}

export function generateEmbedPublicKey(): string {
  return `emb_${uuidv4().replace(/-/g, '')}`
}

export function isOriginAllowed(school: ISchool, origin?: string | null): boolean {
  if (!origin) return true // same-origin / hosted form / curl
  const normalized = normalizeOrigin(origin)

  // Always allow VETRIE app origins (hosted form / iframe on our domain)
  const appOrigins = (process.env.CORS_ORIGIN ?? '')
    .split(',')
    .map((o) => normalizeOrigin(o.trim()))
    .filter(Boolean)
  if (appOrigins.includes(normalized)) return true

  if (
    process.env.NODE_ENV === 'development'
    && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
  ) {
    return true
  }

  const allowed = (school.embedAllowedOrigins ?? []).map(normalizeOrigin).filter(Boolean)
  if (allowed.length === 0) return false
  return allowed.includes(normalized)
}

export async function findSchoolByEmbedKey(embedPublicKey: string): Promise<ISchool> {
  const school = await SchoolModel.findOne({ embedPublicKey }).lean()
  if (!school) throw new AppError(404, 'Invalid embed key', 'INVALID_EMBED_KEY')
  if (!school.embedEnabled) throw new AppError(403, 'Website enquiry is disabled for this school', 'EMBED_DISABLED')
  if (school.status !== 'active') throw new AppError(403, 'School is not active', 'SCHOOL_INACTIVE')
  return school as ISchool
}

function splitStudentName(input: PublicEnquiryInput): { firstName: string; lastName: string } {
  if (input.applicantFirstName?.trim()) {
    return {
      firstName: input.applicantFirstName.trim(),
      lastName: (input.applicantLastName ?? '').trim() || 'Student',
    }
  }
  const parts = (input.studentName ?? '').trim().split(/\s+/)
  return {
    firstName: parts[0] || 'Student',
    lastName: parts.slice(1).join(' ') || 'Enquiry',
  }
}

function buildEnquiryId(): string {
  const d = new Date()
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
  return `ENQ-${ymd}-${uuidv4().slice(0, 4).toUpperCase()}`
}

export const publicEnquiryService = {
  async getConfig(embedPublicKey: string) {
    const school = await findSchoolByEmbedKey(embedPublicKey)
    const [academicYears, classes] = await Promise.all([
      AcademicYearModel.find({ schoolId: school.id, status: { $ne: 'closed' } })
        .select('id label isCurrent status')
        .sort({ isCurrent: -1, start: 1, label: 1 })
        .lean(),
      SchoolClassModel.find({ schoolId: school.id, status: 'active' })
        .select('id name gradeLabel academicYear order')
        .sort({ order: 1, gradeLabel: 1 })
        .lean(),
    ])
    const uniqueYearLabels = [...new Set(academicYears.map((y) => y.label).filter(Boolean))]
    const uniqueClasses = [...new Set(classes.map((c) => c.gradeLabel || c.name).filter(Boolean))]
    return {
      schoolName: school.name,
      schoolLogo: school.logo ?? school.embedTheme?.logoUrl,
      enabled: true,
      academicYears: uniqueYearLabels,
      classes: uniqueClasses,
      theme: {
        primaryColor: school.embedTheme?.primaryColor ?? '#0D6B68',
        logoUrl: school.embedTheme?.logoUrl ?? school.logo,
        welcomeText: school.embedTheme?.welcomeText ?? `Enquire at ${school.name}`,
      },
    }
  },

  async createEnquiry(input: PublicEnquiryInput, origin?: string | null) {
    const school = await findSchoolByEmbedKey(input.embedPublicKey)

    if (origin && !isOriginAllowed(school, origin)) {
      throw new AppError(403, 'Origin not allowed for this embed', 'ORIGIN_NOT_ALLOWED')
    }

    const { firstName, lastName } = splitStudentName(input)
    const enquiryId = buildEnquiryId()
    const id = `adm-${uuidv4().slice(0, 8)}`

    const doc = withTimestamps({
      id,
      tenantId: school.tenantId,
      schoolId: school.id,
      enquiryId,
      applicantFirstName: firstName,
      applicantLastName: lastName,
      dateOfBirth: '',
      gender: 'other' as const,
      applyingForClass: input.applyingForClass,
      preferredAcademicYear: input.preferredAcademicYear,
      parentName: input.parentName,
      parentPhone: input.parentPhone,
      parentEmail: input.parentEmail.toLowerCase(),
      notes: input.notes,
      status: 'enquiry_new',
      source: 'website',
    })

    await AdmissionModel.create(doc)
    // Public create bypasses entity service — clear list caches so admin sees new rows
    await Promise.all([
      cacheDelPattern('cache:*/admissions*'),
      cacheDelPattern('cache:*/school/*'),
      cacheDelPattern('cache:*/dashboard*'),
    ])
    return { id, enquiryId }
  },

  async getEmbedSettings(tenantId: string, schoolId: string) {
    const school = await SchoolModel.findOne({ id: schoolId, tenantId })
    if (!school) throw new AppError(404, 'School not found')
    return {
      schoolId: school.id,
      schoolName: school.name,
      embedEnabled: Boolean(school.embedEnabled),
      embedPublicKey: school.embedPublicKey ?? null,
      embedAllowedOrigins: school.embedAllowedOrigins ?? [],
      embedTheme: school.embedTheme ?? {},
    }
  },

  async updateEmbedSettings(
    tenantId: string,
    schoolId: string,
    patch: {
      embedEnabled?: boolean
      embedAllowedOrigins?: string[]
      embedTheme?: { primaryColor?: string; logoUrl?: string; welcomeText?: string }
    },
  ) {
    const school = await SchoolModel.findOne({ id: schoolId, tenantId })
    if (!school) throw new AppError(404, 'School not found')

    if (patch.embedEnabled !== undefined) school.embedEnabled = patch.embedEnabled
    if (patch.embedAllowedOrigins !== undefined) {
      school.embedAllowedOrigins = patch.embedAllowedOrigins
        .map((o) => normalizeOrigin(o))
        .filter(Boolean)
    }
    if (patch.embedTheme !== undefined) {
      school.embedTheme = {
        ...(school.embedTheme ?? {}),
        ...patch.embedTheme,
      }
    }

    if (school.embedEnabled && !school.embedPublicKey) {
      school.embedPublicKey = generateEmbedPublicKey()
    }

    school.updatedAt = new Date().toISOString()
    await school.save()
    await cacheDelPattern('cache:*/school/embed-settings*')

    return {
      schoolId: school.id,
      schoolName: school.name,
      embedEnabled: Boolean(school.embedEnabled),
      embedPublicKey: school.embedPublicKey ?? null,
      embedAllowedOrigins: school.embedAllowedOrigins ?? [],
      embedTheme: school.embedTheme ?? {},
    }
  },

  async regenerateEmbedKey(tenantId: string, schoolId: string) {
    const school = await SchoolModel.findOne({ id: schoolId, tenantId })
    if (!school) throw new AppError(404, 'School not found')

    school.embedPublicKey = generateEmbedPublicKey()
    school.embedEnabled = true
    school.updatedAt = new Date().toISOString()
    await school.save()
    await cacheDelPattern('cache:*/school/embed-settings*')

    return {
      schoolId: school.id,
      schoolName: school.name,
      embedEnabled: Boolean(school.embedEnabled),
      embedPublicKey: school.embedPublicKey,
      embedAllowedOrigins: school.embedAllowedOrigins ?? [],
      embedTheme: school.embedTheme ?? {},
    }
  },
}
