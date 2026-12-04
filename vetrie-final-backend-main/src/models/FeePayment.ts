import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IFeePayment {
  id: string
  tenantId: string
  schoolId: string
  studentId: string
  studentName: string
  class: string
  section: string
  feeName: string
  totalAmount: number
  paidAmount: number
  dueAmount: number
  amountPaid?: number
  status: string
  dueDate: string
  paidAt?: string
  paymentMethod?: string
  receiptNumber?: string
  createdAt: string
  updatedAt: string
}

const feePaymentSchema = defineSchoolScopedSchema(
  {
    studentId: { type: String, required: true, index: true },
    studentName: { type: String, required: true },
    class: { type: String, required: true },
    section: { type: String, required: true },
    feeName: { type: String, required: true },
    totalAmount: { type: Number, required: true },
    paidAmount: { type: Number, default: 0 },
    dueAmount: { type: Number, required: true },
    amountPaid: Number,
    status: { type: String, default: 'pending', index: true },
    dueDate: { type: String, required: true },
    paidAt: String,
    paymentMethod: String,
    receiptNumber: String,
  },
  'fee_payments',
  [{ status: 1 }],
)

export const FeePaymentModel = model<IFeePayment>('FeePayment', feePaymentSchema)
