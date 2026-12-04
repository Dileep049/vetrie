import { InventoryModel } from '../models/Inventory.js'
import { createEntityService } from './base/entity.service.js'

export const inventoryService = createEntityService({
  model: InventoryModel,
  resource: 'inventory',
  searchKeys: ["name","category","sku"],
  })
