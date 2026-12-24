import { Router, type NextFunction, type Response } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { familyService } from '../../services/family.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await familyService.dashboard(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.get('/dashboard', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await familyService.dashboard(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.post('/detect-matches', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await familyService.detectMatches(req, req.body ?? {}))
  } catch (err) {
    next(err)
  }
})

router.post('/reconcile', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await familyService.reconcile(req), 'Families reconciled')
  } catch (err) {
    next(err)
  }
})

router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await familyService.getById(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

router.post('/:id/link-member', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await familyService.linkMember(req, paramId(req.params.id), req.body ?? {}), 'Family member linked')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/merge', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await familyService.mergeFamilies(req, paramId(req.params.id), req.body ?? {}), 'Families merged')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/separate', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await familyService.separateMember(req, paramId(req.params.id), req.body ?? {}), 'Member moved to separate family')
  } catch (err) {
    next(err)
  }
})

export default router
