import { CourseModel } from '../models/Course.js'
import { createEntityService } from './base/entity.service.js'

export const courseService = createEntityService({
  model: CourseModel,
  resource: 'courses',
  searchKeys: ["title","subject","teacherName"],
  })
