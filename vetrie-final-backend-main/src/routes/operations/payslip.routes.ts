import { Router } from 'express'
import { requireRoles } from '../../middleware/auth.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { payslipService } from '../../services/payslip.service.js'

const router = Router()
router.use(requireRoles('admin', 'hr', 'accounts', 'accountant', 'principal', 'hod', 'teacher', 'staff', 'super_admin'))
router.use(createEntityRouter(payslipService))

export default router
