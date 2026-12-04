import { LeadModel } from '../models/Lead.js'
import { createEntityService } from './base/entity.service.js'

export const leadService = createEntityService({
  model: LeadModel,
  resource: 'leads',
  searchKeys: ["name","email","phone"],
  })
