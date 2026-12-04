/**
 * One-off backfill for schools that existed before the setup wizard.
 *
 *  - Creates an AcademicYear per distinct SchoolClass.academicYear label and links the classes to it.
 *  - Marks each existing school's setup as completed so admins are not sent into the wizard.
 *  - Gives every school its own editable catalog.
 *  - Creates the platform "Standard setup" template when no default template exists.
 *
 * Usage: npm run backfill:setup [-- --dry-run]
 * Safe to re-run: existing years, setups, catalogs and templates are left untouched.
 */
import { v4 as uuidv4 } from 'uuid'
import { connectDatabase, disconnectDatabase } from '../src/config/database.js'
import { connectRedis, cacheDelPattern, disconnectRedis } from '../src/config/redis.js'
import { withTimestamps } from '../src/models/base.js'
import { SchoolModel } from '../src/models/School.js'
import { SchoolClassModel } from '../src/models/SchoolClass.js'
import { AcademicYearModel } from '../src/models/AcademicYear.js'
import { SchoolSetupModel } from '../src/models/SchoolSetup.js'
import { SetupTemplateModel } from '../src/models/SetupTemplate.js'
import { DEFAULT_SETUP_STEPS } from '../src/constants/setupDefaults.js'
import { ensureCatalog } from '../src/services/schoolCatalog.service.js'

const dryRun = process.argv.includes('--dry-run')
const now = () => new Date().toISOString()

/** "2025-26" / "2025-2026" / "2025" → the starting calendar year, for ordering labels. */
function startYear(label: string): number {
  const match = label.match(/(\d{4})/)
  return match ? Number(match[1]) : 0
}

async function ensureDefaultTemplate() {
  const existing = await SetupTemplateModel.findOne({ isDefault: true, tenantId: { $in: [null, ''] } }).lean()
  if (existing) return existing.id
  const id = `set-${uuidv4().slice(0, 8)}`
  console.log(`+ platform template "Standard setup" (${id})`)
  if (!dryRun) {
    await SetupTemplateModel.create(
      withTimestamps({
        id,
        tenantId: '',
        name: 'Standard setup',
        description: 'Every step, with campus and staff workload optional.',
        steps: DEFAULT_SETUP_STEPS,
        catalogPreset: 'default',
        defaults: {},
        isDefault: true,
      }),
    )
  }
  return id
}

async function backfillYears(school: { id: string; tenantId: string; name: string }) {
  const labels = (await SchoolClassModel.distinct('academicYear', { schoolId: school.id })) as string[]
  const ordered = labels.filter(Boolean).sort((a, b) => startYear(b) - startYear(a) || b.localeCompare(a))
  const hasCurrent = await AcademicYearModel.exists({ schoolId: school.id, isCurrent: true })

  for (const [index, label] of ordered.entries()) {
    let year = await AcademicYearModel.findOne({ schoolId: school.id, label }).lean()
    if (!year) {
      const isNewest = index === 0 && !hasCurrent
      const doc = withTimestamps({
        id: `aca-${uuidv4().slice(0, 8)}`,
        tenantId: school.tenantId,
        schoolId: school.id,
        label,
        status: isNewest ? 'active' : 'closed',
        isCurrent: isNewest,
        terms: [],
        holidays: [],
        weekends: [false, false, false, false, false, true, true],
        customFields: {},
      })
      console.log(`  + academic year ${label}${isNewest ? ' (current)' : ''}`)
      if (!dryRun) await AcademicYearModel.create(doc)
      year = doc as unknown as typeof year
    }
    const missing = await SchoolClassModel.countDocuments({
      schoolId: school.id,
      academicYear: label,
      $or: [{ academicYearId: { $exists: false } }, { academicYearId: '' }, { academicYearId: null }],
    })
    if (missing && year) {
      console.log(`  ~ link ${missing} class(es) to ${label}`)
      if (!dryRun) {
        await SchoolClassModel.updateMany(
          {
            schoolId: school.id,
            academicYear: label,
            $or: [{ academicYearId: { $exists: false } }, { academicYearId: '' }, { academicYearId: null }],
          },
          { $set: { academicYearId: year.id, updatedAt: now() } },
        )
      }
    }
  }
}

async function backfillSetup(school: { id: string; tenantId: string }, templateId: string) {
  if (await SchoolSetupModel.exists({ schoolId: school.id })) return
  console.log('  + setup marked completed')
  if (dryRun) return
  await SchoolSetupModel.create(
    withTimestamps({
      id: `setup-${uuidv4().slice(0, 8)}`,
      tenantId: school.tenantId,
      schoolId: school.id,
      templateId,
      stepOverrides: [],
      status: 'completed',
      stepStatus: Object.fromEntries(DEFAULT_SETUP_STEPS.map((s) => [s.id, 'done'])),
      completedAt: now(),
      completedBy: 'backfill',
    }),
  )
}

async function main() {
  await connectDatabase()
  const redis = await connectRedis().catch(() => false)
  if (dryRun) console.log('Dry run: nothing will be written.\n')

  const templateId = await ensureDefaultTemplate()
  const schools = await SchoolModel.find({}, { id: 1, tenantId: 1, name: 1 }).lean()
  console.log(`${schools.length} school(s)`)

  for (const school of schools) {
    console.log(`\n${school.name} (${school.id})`)
    await backfillYears(school)
    await backfillSetup(school, templateId)
    if (!dryRun) await ensureCatalog({ tenantId: school.tenantId, schoolId: school.id })
  }

  if (redis && !dryRun) {
    await Promise.all(
      ['cache:*/school/setup*', 'cache:*/school/classes*', 'cache:*/academics/years*', 'cache:*/school/catalog*'].map(cacheDelPattern),
    )
  }
  console.log('\nDone.')
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(async () => {
    await disconnectDatabase()
    await disconnectRedis().catch(() => undefined)
    process.exit()
  })
