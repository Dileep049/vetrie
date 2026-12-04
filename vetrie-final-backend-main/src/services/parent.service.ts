import { ParentModel } from '../models/Parent.js'
import { createEntityService } from './base/entity.service.js'

export const parentService = createEntityService({
  model: ParentModel,
  resource: 'parents',
  searchKeys: ["firstName","lastName","email","phone"],
  })
