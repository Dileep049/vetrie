import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { assignmentService } from '../../services/assignment.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/mine', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await assignmentService.listMine(req))
  } catch (err) {
    next(err)
  }
})

router.post('/:id/submit', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await assignmentService.submit(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, doc, 'Assignment submitted', 201)
  } catch (err) {
    next(err)
  }
})

router.get('/:id/my-submission', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await assignmentService.getMySubmission(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

router.get('/:id/submissions', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await assignmentService.listSubmissions(req, paramId(req.params.id)))
  } catch (err) {
    next(err)
  }
})

router.post('/submissions/:id/grade', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await assignmentService.gradeSubmission(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, doc, 'Submission graded')
  } catch (err) {
    next(err)
  }
})

router.use(createEntityRouter(assignmentService))

export default router
