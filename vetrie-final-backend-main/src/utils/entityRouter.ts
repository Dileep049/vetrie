import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../middleware/auth.js'
import { sendSuccess } from './response.js'
import type { EntityService } from '../services/base/entity.service.js'

export function createEntityRouter(service: EntityService): Router {
  const router = Router()

  router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      sendSuccess(res, await service.list(req, req.query as Record<string, unknown>))
    } catch (err) {
      next(err)
    }
  })

  router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      sendSuccess(res, await service.getById(req, String(req.params.id)))
    } catch (err) {
      next(err)
    }
  })

  router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const doc = await service.create(req, req.body)
      sendSuccess(res, doc, `${service.resource} created`, 201)
    } catch (err) {
      next(err)
    }
  })

  router.put('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const doc = await service.update(req, String(req.params.id), req.body)
      sendSuccess(res, doc, `${service.resource} updated`)
    } catch (err) {
      next(err)
    }
  })

  router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      await service.remove(req, String(req.params.id))
      sendSuccess(res, null, `${service.resource} deleted`)
    } catch (err) {
      next(err)
    }
  })

  return router
}
