import { ExamModel } from '../models/Exam.js'
import { createEntityService } from './base/entity.service.js'

export const examService = createEntityService({
  model: ExamModel,
  resource: 'exams',
  searchKeys: ["title","subject","teacherName"],
  })
