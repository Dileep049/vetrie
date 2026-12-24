import { Router, type NextFunction, type Response } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { locationService } from '../../services/location.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

router.get('/countries', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await locationService.listCountries(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.get('/states', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await locationService.listStates(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.get('/cities', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await locationService.listCities(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.get('/custom', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(
      res,
      await locationService.listPendingGlobalApprovals(req, req.query as Record<string, unknown>),
    )
  } catch (err) {
    next(err)
  }
})

router.post('/custom', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const created = await locationService.createCustom(req, req.body ?? {})
    sendSuccess(res, created, 'Custom location saved', 201)
  } catch (err) {
    next(err)
  }
})

router.post('/custom/:id/approve', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id
    const approve = req.body?.approve !== false
    const updated = await locationService.approveForGlobalMaster(req, id, approve)
    sendSuccess(res, updated, approve ? 'Approved for shared global directory' : 'Rejected')
  } catch (err) {
    next(err)
  }
})

export default router
