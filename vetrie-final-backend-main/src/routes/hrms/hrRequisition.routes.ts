import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { hrRequisitionService } from '../../services/hrRequisition.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/filter-options', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await hrRequisitionService.getFilterOptions(req))
  } catch (err) {
    next(err)
  }
})

router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await hrRequisitionService.list(req))
  } catch (err) {
    next(err)
  }
})

router.get('/:id/offer-preview', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await hrRequisitionService.previewOffer(req, paramId(req.params.id), req.query as Record<string, unknown>)
    sendSuccess(res, data)
  } catch (err) {
    next(err)
  }
})

router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await hrRequisitionService.getById(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await hrRequisitionService.create(req, req.body ?? {})
    sendSuccess(res, doc, 'Staff requisition raised', 201)
  } catch (err) {
    next(err)
  }
})

router.put('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await hrRequisitionService.update(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, doc, 'Requisition updated')
  } catch (err) {
    next(err)
  }
})

router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await hrRequisitionService.remove(req, paramId(req.params.id))
    sendSuccess(res, null, 'Requisition deleted')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/stage-action', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await hrRequisitionService.applyStageAction(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, doc, 'HR stage updated')
  } catch (err) {
    next(err)
  }
})

export default router
