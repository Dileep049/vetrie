import { PlanModel } from '../models/Plan.js'
import { createEntityService } from './base/entity.service.js'

export const planService = createEntityService({
  model: PlanModel,
  resource: 'plans',
  searchKeys: ["name","tier"],
  requireTenant: false,
})
