import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { sendSuccess } from '../../utils/response.js'
import { attendanceService } from '../../services/attendance.service.js'

const router = Router()

router.post('/mark', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const saved = await attendanceService.markSession(req, req.body)
    sendSuccess(res, saved, 'Attendance saved')
  } catch (err) {
    next(err)
  }
})

router.get('/session', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await attendanceService.getSession(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.get('/summary', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await attendanceService.getSummary(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.get('/history-report', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(
      res,
      await attendanceService.getHistoryReport(req, req.query as Record<string, unknown>),
    )
  } catch (err) {
    next(err)
  }
})

router.get('/settings', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await attendanceService.getSettings(req))
  } catch (err) {
    next(err)
  }
})

router.put('/settings', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const updated = await attendanceService.saveSettings(req, req.body ?? {})
    sendSuccess(res, updated, 'Attendance settings updated')
  } catch (err) {
    next(err)
  }
})

router.patch('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id
    const updated = await attendanceService.updateRecord(req, id, req.body ?? {})
    sendSuccess(res, updated, 'Attendance record updated')
  } catch (err) {
    next(err)
  }
})

export default router
