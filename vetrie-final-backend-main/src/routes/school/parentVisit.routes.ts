import { Router, type NextFunction, type Response } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { parentVisitService } from '../../services/parentVisit.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await parentVisitService.list(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const created = await parentVisitService.create(req, req.body ?? {})
    sendSuccess(res, created, 'Parent visit recorded', 201)
  } catch (err) {
    next(err)
  }
})

router.patch('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const updated = await parentVisitService.update(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, updated, 'Parent visit updated')
  } catch (err) {
    next(err)
  }
})

router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await parentVisitService.remove(req, paramId(req.params.id))
    sendSuccess(res, null, 'Parent visit deleted')
  } catch (err) {
    next(err)
  }
})

export default router
