import { Router, type NextFunction, type Response } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { parentService } from '../../services/parent.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/check-duplicate', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await parentService.checkDuplicates(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.get('/:id/profile', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await parentService.getProfile(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

router.post('/:id/students', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const profile = await parentService.linkStudent(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, profile, 'Student linked to parent', 201)
  } catch (err) {
    next(err)
  }
})

router.patch('/:id/students/:linkId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const profile = await parentService.updateChildRelationship(
      req,
      paramId(req.params.id),
      paramId(req.params.linkId),
      req.body ?? {},
    )
    sendSuccess(res, profile, 'Relationship updated')
  } catch (err) {
    next(err)
  }
})

router.delete('/:id/students/:linkId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const profile = await parentService.unlinkStudent(
      req,
      paramId(req.params.id),
      paramId(req.params.linkId),
    )
    sendSuccess(res, profile, 'Student unlinked from parent')
  } catch (err) {
    next(err)
  }
})

router.use(createEntityRouter(parentService))

export default router
