export type TransactionType = 'income' | 'expense'
export type TransactionStatus = 'pending' | 'completed' | 'cancelled'
export type PaymentMethod = 'cash' | 'bank_transfer' | 'cheque' | 'upi' | 'card'

export interface AccountTransaction {
  id: string
  tenantId: string
  schoolId: string
  type: TransactionType
  category: string
  description: string
  amount: number
  date: string
  reference?: string
  paymentMethod?: PaymentMethod
  status: TransactionStatus
  createdBy?: string
  createdAt: string
  updatedAt: string
}
