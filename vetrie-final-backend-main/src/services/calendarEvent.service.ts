import { CalendarModel } from '../models/CalendarEvent.js'
import { createEntityService } from './base/entity.service.js'

export const calendarEventService = createEntityService({
  model: CalendarModel,
  resource: 'calendar',
  searchKeys: ["title","description"],
  })
