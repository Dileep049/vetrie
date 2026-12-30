import cluster from 'node:cluster'
import os from 'node:os'
import { createApp } from './app.js'
import { connectDatabase } from './config/database.js'
import { connectRedis } from './config/redis.js'
import { env } from './config/env.js'
import { logger } from './config/logger.js'
import { ensureDefaultTimetableVersions } from './services/timetableMigration.service.js'
import { ensureStudentParentAndEnquiryLinks } from './services/studentParentLink.service.js'
import { reconcileStudentSynchronization } from './services/studentSynchronization.service.js'
import { familyService } from './services/family.service.js'
import { ensureExistingSchoolsMultiTenantConsistency, ensureSchoolCodesForExistingSchools } from './utils/schoolCode.js'

async function startServer(): Promise<void> {
  await connectDatabase()
  await connectRedis()
  await ensureSchoolCodesForExistingSchools()
  await ensureExistingSchoolsMultiTenantConsistency()
  if (env.RUN_STARTUP_RECONCILIATIONS === 'true') {
    await ensureDefaultTimetableVersions()
    await ensureStudentParentAndEnquiryLinks()
    await reconcileStudentSynchronization()
    await familyService.reconcile()
  }

  const app = createApp()
  app.listen(env.PORT, () => {
    logger.info(`VETRIE API running on port ${env.PORT} [${env.NODE_ENV}]`)
  })
}
if (cluster.isPrimary && env.CLUSTER_MODE === 'true') {
  const workers = env.WORKERS || os.cpus().length
  logger.info(`Primary ${process.pid} starting ${workers} workers`)
  for (let i = 0; i < workers; i++) cluster.fork()
  cluster.on('exit', (worker) => {
    logger.warn(`Worker ${worker.process.pid} died — restarting`)
    cluster.fork()
  })
} else {
  startServer().catch((err) => {
    logger.error('Failed to start server', err)
    process.exit(1)
  })
}
