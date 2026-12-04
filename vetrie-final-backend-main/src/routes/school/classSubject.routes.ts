import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { classSubjectService } from '../../services/classSubject.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await classSubjectService.list(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await classSubjectService.upsert(req, req.body ?? {})
    sendSuccess(res, doc, 'Subject assigned', 201)
  } catch (err) {
    next(err)
  }
})

router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await classSubjectService.remove(req, paramId(req.params.id))
    sendSuccess(res, null, 'Subject assignment removed')
  } catch (err) {
    next(err)
  }
})

export default router
