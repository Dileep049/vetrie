import { createEntityRouter } from '../../utils/entityRouter.js'
import { transactionService } from '../../services/transaction.service.js'

export default createEntityRouter(transactionService)
