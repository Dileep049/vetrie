import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { staffService } from '../../services/staff.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/filter-options', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await staffService.getFilterOptions(req))
  } catch (err) {
    next(err)
  }
})

router.get('/:id/appraisal', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const cycle = typeof req.query.cycle === 'string' ? req.query.cycle : undefined
    sendSuccess(res, await staffService.getAppraisal(req, paramId(req.params.id), cycle))
  } catch (err) {
    next(err)
  }
})

router.post('/:id/lifecycle-action', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await staffService.applyLifecycleAction(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, doc, 'Staff lifecycle updated')
  } catch (err) {
    next(err)
  }
})

router.patch('/:id/documents', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await staffService.updateDocuments(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, doc, 'Staff documents updated')
  } catch (err) {
    next(err)
  }
})

router.patch('/:id/academic-assignments', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await staffService.updateAcademicAssignments(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, doc, 'Academic assignments updated')
  } catch (err) {
    next(err)
  }
})

router.use(createEntityRouter(staffService))

export default router
