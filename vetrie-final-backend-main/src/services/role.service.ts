import { Role } from '../models/Role.js'
import { createEntityService } from './base/entity.service.js'

export const roleService = createEntityService({
  model: Role as never,
  resource: 'roles',
  searchKeys: ['name', 'slug'],
})
