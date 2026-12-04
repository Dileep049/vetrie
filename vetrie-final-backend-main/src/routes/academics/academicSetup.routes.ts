import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { sendSuccess } from '../../utils/response.js'
import {
  academicYearService,
  bellScheduleService,
  campusBlockService,
  departmentService,
  divisionService,
  roomService,
  staffDutyService,
  subjectService,
  workloadService,
} from '../../services/academicSetup.service.js'

type Handler = (req: AuthRequest) => Promise<unknown>

function handle(fn: Handler, message?: string) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      sendSuccess(res, await fn(req), message)
    } catch (err) {
      next(err)
    }
  }
}

export const academicYearRoutes = (() => {
  const router = Router()
  router.get('/current', handle((req) => academicYearService.getCurrent(req)))
  router.use(createEntityRouter(academicYearService))
  return router
})()

export const bellScheduleRoutes = createEntityRouter(bellScheduleService)
export const divisionRoutes = createEntityRouter(divisionService)
export const campusBlockRoutes = createEntityRouter(campusBlockService)
export const departmentRoutes = createEntityRouter(departmentService)
export const subjectRoutes = createEntityRouter(subjectService)
export const staffDutyRoutes = createEntityRouter(staffDutyService)

export const roomRoutes = (() => {
  const router = Router()
  router.post('/for-grade', handle((req) => roomService.createForGrade(req, req.body ?? {}), 'Rooms created'))
  router.use(createEntityRouter(roomService))
  return router
})()

export const workloadRoutes = (() => {
  const router = Router()
  router.post('/sync', handle((req) => workloadService.sync(req), 'Workload refreshed'))
  router.patch(
    '/:id/approve',
    handle((req) => workloadService.approve(req, String(req.params.id), req.body ?? {}), 'Approval updated'),
  )
  router.use(createEntityRouter(workloadService))
  return router
})()
