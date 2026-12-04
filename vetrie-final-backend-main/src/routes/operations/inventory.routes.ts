import { createEntityRouter } from '../../utils/entityRouter.js'
import { inventoryService } from '../../services/inventory.service.js'

export default createEntityRouter(inventoryService)
