import { PayslipModel } from '../models/Payslip.js'
import { createEntityService } from './base/entity.service.js'

export const payslipService = createEntityService({
  model: PayslipModel,
  resource: 'payslips',
  searchKeys: ["staffName","month"],
  })
