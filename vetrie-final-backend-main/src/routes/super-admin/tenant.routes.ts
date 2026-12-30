import { Router, type NextFunction, type Response } from 'express'
import { requireRoles, type AuthRequest } from '../../middleware/auth.js'
import { tenantService } from '../../services/tenant.service.js'
import { tenantProvisioningService } from '../../services/tenantProvisioning.service.js'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { sendSuccess } from '../../utils/response.js'

const router = Router()
router.use(requireRoles('super_admin'))

router.get('/preview-school-code', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const schoolName = String(req.query.schoolName || '').trim()
    sendSuccess(res, await tenantProvisioningService.previewSchoolCode(schoolName))
  } catch (err) {
    next(err)
  }
})

router.post('/provision', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await tenantProvisioningService.provision(req.body ?? {})
    sendSuccess(res, result, 'School account created successfully', 201)
  } catch (err) {
    next(err)
  }
})

router.post('/:id/reset-admin-password', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const tenantId = String(req.params.id)
    const result = await tenantProvisioningService.resetAdminPassword({ tenantId }, req.body ?? {})
    sendSuccess(res, result, 'School Admin temporary password reset successfully')
  } catch (err) {
    next(err)
  }
})

router.post('/:id/resend-invitation', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const tenantId = String(req.params.id)
    const result = await tenantProvisioningService.resendInvitation({ tenantId })
    sendSuccess(res, result, 'Invitation processed')
  } catch (err) {
    next(err)
  }
})

router.use(createEntityRouter(tenantService))

export default router
