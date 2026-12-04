import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { sendSuccess } from '../../utils/response.js'
import { assertRole } from '../../services/base/schoolScope.js'
import { TIMETABLE_MANAGE_ROLES } from '../../services/timetable.service.js'
import { substitutionService } from '../../services/substitution.service.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/my', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await substitutionService.listMyCovers(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.post('/manual', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'log emergency absence')
    sendSuccess(
      res,
      await substitutionService.createManualAbsence(req, (req.body ?? {}) as Record<string, unknown>),
      'Substitution cover requests synced',
      201,
    )
  } catch (err) {
    next(err)
  }
})

router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'view substitution queue')
    sendSuccess(res, await substitutionService.list(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.get('/:id/candidates', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'view substitute candidates')
    sendSuccess(res, await substitutionService.getCandidates(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

router.post('/:id/assign', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    assertRole(req, TIMETABLE_MANAGE_ROLES, 'assign substitute teacher')
    const doc = await substitutionService.assignSubstitute(
      req,
      paramId(req.params.id),
      (req.body ?? {}) as Record<string, unknown>,
    )
    sendSuccess(res, doc, 'Substitute teacher assigned')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/acknowledge', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await substitutionService.acknowledgeCover(
      req,
      paramId(req.params.id),
      (req.body ?? {}) as Record<string, unknown>,
    )
    sendSuccess(res, doc, 'Substitution response saved')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/delivery', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await substitutionService.recordDelivery(
      req,
      paramId(req.params.id),
      (req.body ?? {}) as Record<string, unknown>,
    )
    sendSuccess(res, result, 'Lesson delivery recorded')
  } catch (err) {
    next(err)
  }
})

export default router
