import { Router, type NextFunction, type Response } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { requireRoles } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import type { EntityService } from '../../services/base/entity.service.js'
import { calendarEventService } from '../../services/calendarEvent.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()
const guardWrite = requireRoles('admin', 'super_admin', 'principal', 'hod', 'teacher', 'hr', 'cre', 'crm')

router.get('/options', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await calendarEventService.getOptions(req))
  } catch (err) {
    next(err)
  }
})

router.post('/check-conflicts', guardWrite, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await calendarEventService.checkConflicts(req, req.body ?? {}))
  } catch (err) {
    next(err)
  }
})

router.post('/:id/respond', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id
    const updated = await calendarEventService.respondToMeeting(req, id, req.body ?? {})
    sendSuccess(res, updated, 'Response recorded')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/cancel', guardWrite, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id
    const updated = await calendarEventService.cancelMeeting(req, id)
    sendSuccess(res, updated, 'Meeting cancelled and participant calendars released')
  } catch (err) {
    next(err)
  }
})

router.post('/', guardWrite)
router.put('/:id', guardWrite)
router.delete('/:id', guardWrite)

router.use(createEntityRouter(calendarEventService as unknown as EntityService))

export default router
