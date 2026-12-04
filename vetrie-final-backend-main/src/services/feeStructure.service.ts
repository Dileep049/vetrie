import { FeeStructureModel } from '../models/FeeStructure.js'
import { createEntityService } from './base/entity.service.js'

export const feeStructureService = createEntityService({
  model: FeeStructureModel,
  resource: 'fee_structures',
  searchKeys: ["name","class"],
  })
