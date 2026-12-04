import { createEntityRouter } from '../../utils/entityRouter.js'
import { courseService } from '../../services/course.service.js'

export default createEntityRouter(courseService)
