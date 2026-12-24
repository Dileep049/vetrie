import { Router, type NextFunction, type Response } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { previousSchoolService } from '../../services/previousSchool.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await previousSchoolService.list(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await previousSchoolService.create(req, req.body ?? {})
    sendSuccess(res, doc, 'School added to directory', 201)
  } catch (err) {
    next(err)
  }
})

router.put('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await previousSchoolService.update(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, doc, 'School updated')
  } catch (err) {
    next(err)
  }
})

router.patch('/:id/verify', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const status = req.body?.status === 'rejected' ? 'rejected' : 'verified'
    const promoteGlobal = Boolean(req.body?.promoteGlobal)
    const doc = await previousSchoolService.verify(
      req,
      paramId(req.params.id),
      status,
      promoteGlobal,
    )
    sendSuccess(res, doc, status === 'verified' ? 'School verified' : 'School rejected')
  } catch (err) {
    next(err)
  }
})

router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await previousSchoolService.remove(req, paramId(req.params.id))
    sendSuccess(res, null, 'School deleted')
  } catch (err) {
    next(err)
  }
})

export default router
