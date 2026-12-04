import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { sendSuccess } from '../../utils/response.js'
import { assertRole } from '../../services/base/schoolScope.js'
import { TIMETABLE_MANAGE_ROLES, timetableService } from '../../services/timetable.service.js'
import { timetableGeneratorService } from '../../services/timetableGenerator.service.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

// ── Personal Schedule & Analytics (mounted before /:id entity routes) ─────

router.get('/my', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await timetableService.getMyTimetable(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.get('/today', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await timetableService.getTodaySchedule(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.get('/analytics', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'view timetable analytics')
    sendSuccess(res, await timetableService.getAnalytics(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

// ── Phase 3: Readiness & Async Auto-Generation (mounted before /:id) ──────

router.post('/validate-readiness', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'validate timetable readiness')
    sendSuccess(
      res,
      await timetableGeneratorService.validateReadiness(req, (req.body ?? {}) as Record<string, unknown>),
    )
  } catch (err) {
    next(err)
  }
})

router.post('/generate', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'generate timetable')
    const job = await timetableGeneratorService.startGeneration(req, (req.body ?? {}) as Record<string, unknown>)
    sendSuccess(res, job, 'Timetable generation started', 202)
  } catch (err) {
    next(err)
  }
})

router.get('/generation-jobs/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'view timetable generation job')
    sendSuccess(res, await timetableGeneratorService.getJobStatus(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

router.post('/generation-jobs/:id/cancel', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'cancel timetable generation job')
    sendSuccess(res, await timetableGeneratorService.cancelJob(req, paramId(req.params.id)), 'Generation cancelled')
  } catch (err) {
    next(err)
  }
})

// ── Version Management (mounted before /:id entity routes) ──────────────────

router.get('/versions', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await timetableService.listVersions(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.post('/versions', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'create timetable versions')
    const doc = await timetableService.createVersion(req, (req.body ?? {}) as Record<string, unknown>)
    sendSuccess(res, doc, 'Timetable draft version created', 201)
  } catch (err) {
    next(err)
  }
})

router.post('/versions/:id/publish', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'publish timetable versions')
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined
    const doc = await timetableService.publishVersion(req, paramId(req.params.id), reason)
    sendSuccess(res, doc, 'Timetable version published')
  } catch (err) {
    next(err)
  }
})

router.get('/versions/:id/audit', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'view timetable audit logs')
    sendSuccess(res, await timetableService.getVersionAuditLogs(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

// ── Role-guarded Slot Write Routes ───────────────────────────────────────────

router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'create timetable slots')
    const doc = await timetableService.create(req, (req.body ?? {}) as Record<string, unknown>)
    sendSuccess(res, doc, 'timetable created', 201)
  } catch (err) {
    next(err)
  }
})

router.put('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'update timetable slots')
    const doc = await timetableService.update(
      req,
      paramId(req.params.id),
      (req.body ?? {}) as Record<string, unknown>,
    )
    sendSuccess(res, doc, 'timetable updated')
  } catch (err) {
    next(err)
  }
})

router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'delete timetable slots')
    await timetableService.remove(req, paramId(req.params.id))
    sendSuccess(res, null, 'timetable deleted')
  } catch (err) {
    next(err)
  }
})

router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await timetableService.list(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await timetableService.getById(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

export default router
