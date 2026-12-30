import { connectDatabase } from '../src/config/database.js'
import { connectRedis } from '../src/config/redis.js'
import { logger } from '../src/config/logger.js'
import { ensureDefaultTimetableVersions } from '../src/services/timetableMigration.service.js'
import { ensureStudentParentAndEnquiryLinks } from '../src/services/studentParentLink.service.js'
import { reconcileStudentSynchronization } from '../src/services/studentSynchronization.service.js'
import { familyService } from '../src/services/family.service.js'
import { ensureExistingSchoolsMultiTenantConsistency, ensureSchoolCodesForExistingSchools } from '../src/utils/schoolCode.js'

async function main() {
  await connectDatabase()
  await connectRedis()
  await ensureSchoolCodesForExistingSchools()
  await ensureExistingSchoolsMultiTenantConsistency()
  await ensureDefaultTimetableVersions()
  await ensureStudentParentAndEnquiryLinks()
  await reconcileStudentSynchronization()
  await familyService.reconcile()
  logger.info('Completed all data migrations & reconciliations')
  process.exit(0)
}

main().catch((err) => {
  logger.error('Reconciliation script failed', err)
  process.exit(1)
})
