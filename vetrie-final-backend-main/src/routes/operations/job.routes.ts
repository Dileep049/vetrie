import { createEntityRouter } from '../../utils/entityRouter.js'
import { jobService } from '../../services/job.service.js'

export default createEntityRouter(jobService)
