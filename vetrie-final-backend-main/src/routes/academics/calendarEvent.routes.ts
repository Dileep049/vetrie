import { createEntityRouter } from '../../utils/entityRouter.js'
import { calendarEventService } from '../../services/calendarEvent.service.js'

export default createEntityRouter(calendarEventService)
