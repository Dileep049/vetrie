import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { sendSuccess } from '../../utils/response.js'
import { financeAnalyticsService } from '../../services/financeAnalytics.service.js'
import { financeReportService } from '../../services/financeReport.service.js'

const router = Router()

router.get('/analytics', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await financeAnalyticsService.getAnalytics(req))
  } catch (err) {
    next(err)
  }
})

router.get('/reports', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await financeReportService.listReports(req, req.query as Record<string, unknown>))
  } catch (err) {
    next(err)
  }
})

router.get('/reports/:type', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await financeReportService.generateReport(req, String(req.params.type)))
  } catch (err) {
    next(err)
  }
})

export default router
