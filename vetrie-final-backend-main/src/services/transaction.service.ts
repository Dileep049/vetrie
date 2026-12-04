import { TransactionModel } from '../models/Transaction.js'
import { createEntityService } from './base/entity.service.js'

export const transactionService = createEntityService({
  model: TransactionModel,
  resource: 'transactions',
  searchKeys: ["description","category","reference"],
  })
