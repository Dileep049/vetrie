import { FeePaymentModel } from '../models/FeePayment.js'
import { createEntityService } from './base/entity.service.js'

export const feePaymentService = createEntityService({
  model: FeePaymentModel,
  resource: 'payments',
  searchKeys: ["studentName","receiptNumber"],
  })
