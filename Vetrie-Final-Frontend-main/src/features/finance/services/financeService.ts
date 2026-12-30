import type {
  AccountTransaction, FeeStructure, FeePayment, GeneratedReport, AnalyticsDashboard,
  ListParams,
} from '../types'
import { apiGet, apiGetPaginated, apiPost, apiPut, apiDelete } from '@/lib/http'

export const financeService = {
  async getTransactions(params: ListParams & { tenantId?: string; schoolId?: string; type?: string } = {}) {
    return apiGetPaginated<AccountTransaction>('/finance/transactions', params)
  },

  async createTransaction(data: Omit<AccountTransaction, 'id' | 'createdAt' | 'updatedAt'>) {
    return apiPost<AccountTransaction>('/finance/transactions', data)
  },

  async updateTransaction(id: string, data: Partial<AccountTransaction>) {
    return apiPut<AccountTransaction>(`/finance/transactions/${id}`, data)
  },

  async deleteTransaction(id: string) {
    await apiDelete(`/finance/transactions/${id}`)
  },

  async getFeeStructures(params: ListParams & { tenantId?: string; schoolId?: string } = {}) {
    return apiGetPaginated<FeeStructure>('/finance/fee-structures', params)
  },

  async createFeeStructure(data: Omit<FeeStructure, 'id' | 'createdAt' | 'updatedAt'>) {
    return apiPost<FeeStructure>('/finance/fee-structures', data)
  },

  async updateFeeStructure(id: string, data: Partial<FeeStructure>) {
    return apiPut<FeeStructure>(`/finance/fee-structures/${id}`, data)
  },

  async deleteFeeStructure(id: string) {
    await apiDelete(`/finance/fee-structures/${id}`)
  },

  async getFeePayments(params: ListParams & { tenantId?: string; schoolId?: string; status?: string } = {}) {
    return apiGetPaginated<FeePayment>('/finance/payments', params)
  },

  async recordFeePayment(paymentId: string, amount: number, paymentMethod?: FeePayment['paymentMethod']) {
    return apiPost<FeePayment>(`/finance/payments/${paymentId}/record-payment`, {
      amount,
      paymentMethod,
    })
  },

  async getFeeReceipt(paymentId: string) {
    return apiGet<{
      receiptNumber: string
      paymentId: string
      studentId: string
      studentName: string
      admissionNumber?: string
      class?: string
      section?: string
      feeType?: string
      totalAmount: number
      paidAmount: number
      dueAmount: number
      status: string
      paymentMethod?: string
      paidAt?: string
      dueDate?: string
      school?: {
        name?: string
        code?: string
        address?: string
        phone?: string
        email?: string
        logoUrl?: string
      }
      generatedAt: string
    }>(`/finance/payments/${paymentId}/receipt`)
  },

  async createFeePayment(data: Omit<FeePayment, 'id' | 'createdAt' | 'updatedAt'>) {
    return apiPost<FeePayment>('/finance/payments', data)
  },

  async updateFeePayment(id: string, data: Partial<FeePayment>) {
    return apiPut<FeePayment>(`/finance/payments/${id}`, data)
  },

  async getReports(params: ListParams & { tenantId?: string; schoolId?: string } = {}) {
    return apiGetPaginated<GeneratedReport>('/finance/reports', params)
  },

  async generateReport(type: string, tenantId: string, schoolId: string, _generatedBy?: string) {
    return apiGet<GeneratedReport>(`/finance/reports/${type}`, { tenantId, schoolId })
  },

  async getAnalytics(tenantId?: string, schoolId?: string) {
    return apiGet<AnalyticsDashboard>('/finance/analytics', { tenantId, schoolId })
  },
}
