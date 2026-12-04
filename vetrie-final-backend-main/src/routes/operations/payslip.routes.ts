import { createEntityRouter } from '../../utils/entityRouter.js'
import { payslipService } from '../../services/payslip.service.js'

export default createEntityRouter(payslipService)
