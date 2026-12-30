import { Router, type NextFunction, type Response } from 'express'
import { requireRoles, type AuthRequest } from '../../middleware/auth.js'
import { schoolService } from '../../services/school.service.js'
import { tenantProvisioningService } from '../../services/tenantProvisioning.service.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()
router.use(requireRoles('super_admin'))

router.post('/:id/reset-admin-password', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const schoolId = String(req.params.id)
    const result = await tenantProvisioningService.resetAdminPassword({ schoolId }, req.body ?? {})
    sendSuccess(res, result, 'School Admin temporary password reset successfully')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/resend-invitation', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const schoolId = String(req.params.id)
    const result = await tenantProvisioningService.resendInvitation({ schoolId })
    sendSuccess(res, result, 'Invitation processed')
  } catch (err) {
    next(err)
  }
})

router.use(createEntityRouter(schoolService))

export default router
