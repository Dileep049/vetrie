export type FeeStructureStatus = 'active' | 'inactive'
export type FeePaymentStatus = 'pending' | 'partial' | 'paid' | 'overdue'
export type PaymentMethod = 'cash' | 'bank_transfer' | 'cheque' | 'upi' | 'card'

export interface FeeStructure {
  id: string
  tenantId: string
  schoolId: string
  name: string
  class: string
  amount: number
  academicYear: string
  dueDate: string
  status: FeeStructureStatus
  createdAt: string
  updatedAt: string
}

export interface FeePayment {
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
  status: FeePaymentStatus
  dueDate: string
  paidAt?: string
  paymentMethod?: PaymentMethod
  createdAt: string
  updatedAt: string
}
