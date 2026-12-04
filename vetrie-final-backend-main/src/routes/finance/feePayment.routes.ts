import { createEntityRouter } from '../../utils/entityRouter.js'
import { feePaymentService } from '../../services/feePayment.service.js'

export default createEntityRouter(feePaymentService)
