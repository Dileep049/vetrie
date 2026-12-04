import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface ITransaction {
  id: string
  tenantId: string
  schoolId: string
  type: 'income' | 'expense'
  category: string
  description: string
  amount: number
  date: string
  reference?: string
  paymentMethod?: string
  status: string
  createdBy?: string
  createdAt: string
  updatedAt: string
}

const transactionSchema = defineSchoolScopedSchema(
  {
    type: { type: String, required: true, index: true },
    category: { type: String, required: true },
    description: { type: String, required: true },
    amount: { type: Number, required: true },
    date: { type: String, required: true },
    reference: String,
    paymentMethod: String,
    status: { type: String, default: 'completed' },
    createdBy: String,
  },
  'transactions',
  [{ type: 1 }],
)

export const TransactionModel = model<ITransaction>('Transaction', transactionSchema)
