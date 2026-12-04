import { createEntityRouter } from '../../utils/entityRouter.js'
import { payrollRunService } from '../../services/payrollRun.service.js'

export default createEntityRouter(payrollRunService)
