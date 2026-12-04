import { JobModel } from '../models/Job.js'
import { createEntityService } from './base/entity.service.js'

export const jobService = createEntityService({
  model: JobModel,
  resource: 'jobs',
  searchKeys: ["title","department"],
  })
