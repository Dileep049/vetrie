import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { campusTourService } from '../../services/campusTour.service.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value
}

router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await campusTourService.list(req)
    sendSuccess(res, result)
  } catch (err) {
    next(err)
  }
})

router.get('/dashboard', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await campusTourService.getDashboardAndReports(req, req.query as Record<string, unknown>)
    sendSuccess(res, data)
  } catch (err) {
    next(err)
  }
})

router.get('/eligible-participants', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const items = await campusTourService.getEligibleParticipants(req, req.query as Record<string, unknown>)
    sendSuccess(res, items)
  } catch (err) {
    next(err)
  }
})

router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const tour = await campusTourService.getById(req, paramId(req.params.id))
    sendSuccess(res, tour)
  } catch (err) {
    next(err)
  }
})

router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const tour = await campusTourService.create(req, req.body ?? {})
    sendSuccess(res, tour, 'Campus tour created', 201)
  } catch (err) {
    next(err)
  }
})

router.put('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const tour = await campusTourService.update(req, paramId(req.params.id), req.body ?? {})
    sendSuccess(res, tour, 'Campus tour updated')
  } catch (err) {
    next(err)
  }
})

router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await campusTourService.remove(req, paramId(req.params.id))
    sendSuccess(res, null, 'Campus tour deleted')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/applicants', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const body = req.body ?? {}
    const tourId = paramId(req.params.id)
    if (Array.isArray(body.participants)) {
      const result = await campusTourService.addParticipants(req, tourId, body.participants, Boolean(body.allowWaitlist))
      sendSuccess(res, result, `${result.added} participant(s) added to campus tour`)
      return
    }
    const ids: string[] = Array.isArray(body.admissionIds)
      ? body.admissionIds.map(String)
      : body.admissionId
        ? [String(body.admissionId)]
        : []
    if (ids.length === 0) {
      res.status(400).json({ success: false, data: null, message: 'participants, admissionId, or admissionIds is required' })
      return
    }
    if (ids.length === 1) {
      const result = await campusTourService.addApplicant(req, tourId, ids[0])
      sendSuccess(res, result, 'Applicant added to campus tour')
      return
    }
    const result = await campusTourService.addApplicants(req, tourId, ids)
    sendSuccess(res, result, `${result.added} applicants added to campus tour`)
  } catch (err) {
    next(err)
  }
})

router.patch('/:id/participants/:participantId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await campusTourService.updateParticipantStatus(
      req,
      paramId(req.params.id),
      paramId(req.params.participantId),
      req.body ?? {},
    )
    sendSuccess(res, result, 'Participant visit status updated')
  } catch (err) {
    next(err)
  }
})

router.delete('/:id/applicants/:admissionId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const tour = await campusTourService.removeApplicant(
      req,
      paramId(req.params.id),
      paramId(req.params.admissionId),
    )
    sendSuccess(res, tour, 'Applicant removed from campus tour')
  } catch (err) {
    next(err)
  }
})

export default router
