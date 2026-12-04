import { HomeworkModel } from '../models/Homework.js'
import { createEntityService } from './base/entity.service.js'

export const homeworkService = createEntityService({
  model: HomeworkModel,
  resource: 'homework',
  searchKeys: ["title","subject","teacherName"],
  })
