import { TenantModel } from '../models/Tenant.js'
import { createEntityService } from './base/entity.service.js'

export const tenantService = createEntityService({
  model: TenantModel,
  resource: 'tenants',
  searchKeys: ["name","slug","contactEmail"],
  requireTenant: false,
})
