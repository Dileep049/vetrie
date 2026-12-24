import { Router } from 'express'
import { createEntityRouter } from '../../utils/entityRouter.js'
import { transactionService } from '../../services/transaction.service.js'
import { requireAccountsTeamMiddleware } from '../../utils/accountsAuth.js'

const router = Router()
const protectTransactionMutation = requireAccountsTeamMiddleware(
  'Only authorized Accounts Team members can create or modify financial transactions. You have view-only access.',
)

router.post('/', protectTransactionMutation)
router.put('/:id', protectTransactionMutation)
router.delete('/:id', protectTransactionMutation)
router.use(createEntityRouter(transactionService))

export default router
