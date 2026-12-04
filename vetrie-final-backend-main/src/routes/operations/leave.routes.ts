import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { leaveService } from '../../services/leave.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/mine', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await leaveService.listMine(req))
  } catch (err) {
    next(err)
  }
})

router.post('/apply', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await leaveService.apply(req, req.body ?? {})
    sendSuccess(res, doc, 'Leave application submitted', 201)
  } catch (err) {
    next(err)
  }
})

router.post('/:id/actions', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await leaveService.applyAction(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, doc, 'Leave updated')
  } catch (err) {
    next(err)
  }
})

router.use(createEntityRouter(leaveService))

export default router
