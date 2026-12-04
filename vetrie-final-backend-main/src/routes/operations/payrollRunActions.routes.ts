import { Router, type Response, type NextFunction } from 'express'
import type { AuthRequest } from '../../middleware/auth.js'
import { sendSuccess } from '../../utils/response.js'
import { payrollRunService } from '../../services/payrollRun.service.js'

const router = Router()

router.post('/payroll-runs/:id/process', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const run = await payrollRunService.process(req, String(req.params.id))
    sendSuccess(res, run, 'Payroll processed')
  } catch (err) {
    next(err)
  }
})

router.post('/payroll-runs/:id/mark-paid', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const run = await payrollRunService.markPaid(req, String(req.params.id))
    sendSuccess(res, run, 'Payroll marked paid')
  } catch (err) {
    next(err)
  }
})

export default router
