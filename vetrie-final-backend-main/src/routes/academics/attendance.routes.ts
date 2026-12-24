import { createEntityRouter } from '../../utils/entityRouter.js'
import type { EntityService } from '../../services/base/entity.service.js'
import { attendanceService } from '../../services/attendance.service.js'

export default createEntityRouter(attendanceService as unknown as EntityService)
