import { createEntityRouter } from '../../utils/entityRouter.js'
import { tenantService } from '../../services/tenant.service.js'

export default createEntityRouter(tenantService)
