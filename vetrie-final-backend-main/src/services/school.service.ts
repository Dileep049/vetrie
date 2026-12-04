import { SchoolModel } from '../models/School.js'
import { createEntityService } from './base/entity.service.js'

export const schoolService = createEntityService({
  model: SchoolModel,
  resource: 'schools',
  searchKeys: ["name","code","city"],
  requireTenant: false,
})
