import { v4 as uuidv4 } from 'uuid'
import { Role } from '../models/Role.js'
import { SchoolModel } from '../models/School.js'
import { SchoolSetupModel } from '../models/SchoolSetup.js'
import { User } from '../models/User.js'
import { withTimestamps } from '../models/base.js'

const GENERIC_WORDS = new Set([
  'the',
  'of',
  'and',
  'for',
  'in',
  'at',
  'school',
  'schools',
  'international',
  'academy',
  'college',
  'institute',
  'campus',
  'high',
  'higher',
  'secondary',
  'senior',
  'junior',
  'global',
  'model',
  'convent',
  'vidyalaya',
  'vidya',
  'mandir',
])

/**
 * Derives a compact 2-4 uppercase alphabetic prefix from a school name:
 * - "Greenfield International School" -> "GF"
 * - "Sunrise Public School" -> "SP"
 * - "MBW International School" -> "MBW"
 */
export function deriveSchoolCodePrefix(schoolName: string): string {
  const rawWords = String(schoolName ?? '')
    .trim()
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)

  if (rawWords.length === 0) return 'SCH'

  const first = rawWords[0]
  // Preserve explicit short uppercase acronyms like "MBW", "DPS", "KV"
  if (/^[A-Z0-9]{2,4}$/.test(first) && rawWords.length > 1) {
    return first.slice(0, 4)
  }

  const alphaWords = rawWords.filter((w) => /[A-Za-z]/.test(w))
  const meaningful = alphaWords.filter((w) => !GENERIC_WORDS.has(w.toLowerCase()))
  const source = meaningful.length > 0 ? meaningful : alphaWords.length > 0 ? alphaWords : rawWords

  if (source.length >= 3) {
    return source
      .slice(0, 3)
      .map((w) => w[0].toUpperCase())
      .join('')
  }

  if (source.length === 2) {
    return (source[0][0] + source[1][0]).toUpperCase()
  }

  const single = source[0].replace(/[^A-Za-z0-9]/g, '').toUpperCase()
  if (single.length <= 2) return single.padEnd(2, 'S')

  // For compound single words like "Greenfield", prefer first char + strong consonant from second half ("GF")
  const rest = single.slice(1)
  const midConsonant = rest.slice(Math.floor(rest.length / 2)).match(/[BCDFGHJKLMNPQRSTVWXYZ]/)?.[0]
  const anyConsonant = rest.match(/[BCDFGHJKLMNPQRSTVWXYZ]/)?.[0]
  return `${single[0]}${midConsonant || anyConsonant || single[1]}`.slice(0, 3)
}

export function normalizeSchoolCode(code?: string | null): string {
  return String(code ?? '').trim().toUpperCase()
}

export async function generateUniqueSchoolCode(
  schoolName: string,
  excludeSchoolId?: string,
): Promise<string> {
  const prefix = deriveSchoolCodePrefix(schoolName)
  const query = excludeSchoolId ? { id: { $ne: excludeSchoolId } } : {}
  const existing = await SchoolModel.find(query).select('code').lean()

  const usedCodes = new Set<string>()
  let maxSeq = 0

  for (const row of existing) {
    const code = normalizeSchoolCode(row.code)
    if (!code) continue
    usedCodes.add(code)
    const match = /(\d+)$/.exec(code)
    if (match) {
      const n = Number.parseInt(match[1], 10)
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n
    }
  }

  let seq = maxSeq + 1
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const candidate = `${prefix}${String(seq).padStart(3, '0')}`
    if (!usedCodes.has(candidate)) {
      const clash = await SchoolModel.exists({
        ...(excludeSchoolId ? { id: { $ne: excludeSchoolId } } : {}),
        code: candidate,
      })
      if (!clash) return candidate
    }
    seq += 1
  }

  return `${prefix}${Date.now().toString().slice(-4)}`
}

/**
 * Safely generates and saves missing or colliding school codes on existing schools
 * without deleting or modifying any school names, IDs, tenants, or user records.
 */
export async function ensureSchoolCodesForExistingSchools(): Promise<{ updated: number }> {
  const schools = await SchoolModel.find({}).sort({ createdAt: 1 }).lean()
  const seenCodes = new Set<string>()
  let updated = 0

  for (const school of schools) {
    const existingCode = normalizeSchoolCode(school.code)
    if (existingCode && !seenCodes.has(existingCode)) {
      seenCodes.add(existingCode)
      if (existingCode !== school.code) {
        await SchoolModel.updateOne(
          { id: school.id },
          { $set: { code: existingCode, updatedAt: new Date().toISOString() } },
        )
        updated += 1
      }
      continue
    }

    const generated = await generateUniqueSchoolCode(school.name || 'School', school.id)
    seenCodes.add(generated)
    await SchoolModel.updateOne(
      { id: school.id },
      { $set: { code: generated, updatedAt: new Date().toISOString() } },
    )
    updated += 1
  }

  return { updated }
}

/**
 * Safely reconciles previously created schools and their School Admin accounts
 * without altering existing operational records or assigning orphaned records.
 */
export async function ensureExistingSchoolsMultiTenantConsistency(): Promise<{
  adminsSynced: number
  setupsCreated: number
}> {
  let adminsSynced = 0
  let setupsCreated = 0
  const now = new Date().toISOString()

  const adminRole = await Role.findOne({ $or: [{ id: 'role-admin' }, { slug: 'admin' }] }).lean()
  if (!adminRole) {
    await Role.create({
      id: 'role-admin',
      name: 'School Admin',
      slug: 'admin',
      description: 'Full access to a tenant school across academics, staff, students, setup, and reports.',
      permissions: ['*.*'],
      isSystem: true,
      createdAt: now,
      updatedAt: now,
    })
  } else if (!Array.isArray(adminRole.permissions) || !adminRole.permissions.includes('*.*')) {
    await Role.updateOne(
      { id: adminRole.id },
      { $set: { permissions: ['*.*'], updatedAt: now } },
    )
  }

  const schools = await SchoolModel.find({ isDemoSandbox: { $ne: true } })
    .select('+schoolPasswordHash')
    .lean()
  const usedSchoolEmails = new Set(
    schools.map((s) => String(s.schoolLoginEmail || '').trim().toLowerCase()).filter(Boolean),
  )

  for (const school of schools) {
    const adminSync = await User.updateMany(
      { schoolId: school.id, role: 'admin', schoolName: { $ne: school.name } },
      { $set: { schoolName: school.name, updatedAt: now } },
    )
    adminsSynced += adminSync.modifiedCount ?? 0

    if (!school.schoolLoginEmail || !school.schoolPasswordHash) {
      const adminUser =
        (school.adminUserId
          ? await User.findOne({ id: school.adminUserId }).select('+passwordHash').lean()
          : null) ??
        (await User.findOne({ schoolId: school.id, role: 'admin' })
          .sort({ createdAt: 1 })
          .select('+passwordHash')
          .lean())

      const updateFields: Record<string, unknown> = {}
      if (!school.schoolLoginEmail) {
        const candidate = String(school.email || adminUser?.email || '').trim().toLowerCase()
        if (candidate && !usedSchoolEmails.has(candidate)) {
          usedSchoolEmails.add(candidate)
          updateFields.schoolLoginEmail = candidate
        }
      }
      if (!school.schoolPasswordHash && adminUser?.passwordHash) {
        updateFields.schoolPasswordHash = adminUser.passwordHash
      }
      if (Object.keys(updateFields).length > 0) {
        updateFields.updatedAt = now
        await SchoolModel.updateOne({ id: school.id }, { $set: updateFields })
      }
    }

    const hasSetup = await SchoolSetupModel.exists({ schoolId: school.id })
    if (!hasSetup) {
      await SchoolSetupModel.create(
        withTimestamps({
          id: `setup-${uuidv4().slice(0, 8)}`,
          tenantId: school.tenantId,
          schoolId: school.id,
          status: school.isSetupCompleted ? 'completed' : 'not_started',
          currentStepId: school.isSetupCompleted ? 'review' : 'profile',
          lastCompletedStep: school.isSetupCompleted ? 8 : 0,
          stepStatus: {},
          stepOverrides: [],
          stepDrafts: {},
        }),
      )
      setupsCreated += 1
    }
  }

  return { adminsSynced, setupsCreated }
}
