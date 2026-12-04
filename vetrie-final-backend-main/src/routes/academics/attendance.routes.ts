import { createEntityRouter } from '../../utils/entityRouter.js'
import { attendanceService } from '../../services/attendance.service.js'

export default createEntityRouter(attendanceService)
