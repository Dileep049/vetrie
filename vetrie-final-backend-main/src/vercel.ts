import type { IncomingMessage, ServerResponse } from 'node:http'
import { createApp } from './app.js'
import { connectDatabase } from './config/database.js'
import { connectRedis } from './config/redis.js'
import { env } from './config/env.js'
import { logger } from './config/logger.js'
import { ensureDefaultTimetableVersions } from './services/timetableMigration.service.js'
import { ensureStudentParentAndEnquiryLinks } from './services/studentParentLink.service.js'
import { reconcileStudentSynchronization } from './services/studentSynchronization.service.js'
import { familyService } from './services/family.service.js'

const app = createApp()
let initPromise: Promise<void> | null = null

async function ensureInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      await connectDatabase()
      await connectRedis()
      if (env.RUN_STARTUP_RECONCILIATIONS === 'true') {
        await ensureDefaultTimetableVersions()
        await ensureStudentParentAndEnquiryLinks()
        await reconcileStudentSynchronization()
        await familyService.reconcile()
      }
    })().catch((err) => {
      initPromise = null
      throw err
    })
  }
  await initPromise
}

/**
 * Vercel serverless-compatible Express handler.
 * Ensures DB, Redis (with in-memory fallback), and migrations initialize once per cold start
 * without binding a listening socket via app.listen().
 */
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    await ensureInitialized()
  } catch (err) {
    logger.error('Failed to initialize backend for incoming request', {
      error: err instanceof Error ? err.message : String(err),
    })
    if (!res.headersSent) {
      res.statusCode = 500
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ success: false, message: 'Service initialization failed' }))
    }
    return
  }

  await new Promise<void>((resolve) => {
    res.once('finish', resolve)
    res.once('close', resolve)
    app(req, res)
  })
}
