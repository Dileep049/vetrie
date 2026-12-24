import { Router } from 'express'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { feeStructureService } from '../../services/feeStructure.service.js'
import { requireAccountsTeamMiddleware } from '../../utils/accountsAuth.js'

const router = Router()
const protectFeeMutation = requireAccountsTeamMiddleware(
  'Only authorized Accounts Team members can create or modify fee structures. You have view-only access.',
)

router.post('/', protectFeeMutation)
router.put('/:id', protectFeeMutation)
router.delete('/:id', protectFeeMutation)
router.use(createEntityRouter(feeStructureService))

export default router
