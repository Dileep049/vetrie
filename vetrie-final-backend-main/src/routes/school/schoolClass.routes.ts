import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { schoolClassService } from '../../services/schoolClass.service.js'
import { bulkPromoteStudents } from '../../services/studentSynchronization.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/catalog', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await schoolClassService.listCatalog(req))
  } catch (err) {
    next(err)
  }
})

router.post('/promote', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await bulkPromoteStudents(req, req.body ?? {})
    sendSuccess(res, result, `Promoted ${result.promotedCount} student(s)`)
  } catch (err) {
    next(err)
  }
})

router.post('/:id/sections', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const doc = await schoolClassService.addSection(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, doc, 'Section added')
  } catch (err) {
    next(err)
  }
})

router.patch(
  '/:id/sections/:sectionId/staff',
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const doc = await schoolClassService.updateSectionStaff(
        req,
        paramId(req.params.id),
        paramId(req.params.sectionId),
        req.body ?? {},
      )
      sendSuccess(res, doc, 'Section updated')
    } catch (err) {
      next(err)
    }
  },
)

router.use(createEntityRouter(schoolClassService))

export default router
