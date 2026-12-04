import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { financeService } from '../services/financeService'
import type { AccountTransaction } from '../types/accounts'
import type { FeeStructure, FeePayment } from '../types/fees'
import type { ReportType } from '../types/reports'
import type { ListParams } from '../types'

type Scope = { tenantId?: string; schoolId?: string }

export const financeKeys = {
  all: ['finance'] as const,
  transactions: (params: ListParams & Scope) => [...financeKeys.all, 'transactions', params] as const,
  feeStructures: (params: ListParams & Scope) => [...financeKeys.all, 'fee-structures', params] as const,
  feePayments: (params: ListParams & Scope) => [...financeKeys.all, 'fee-payments', params] as const,
  reports: (params: ListParams & Scope) => [...financeKeys.all, 'reports', params] as const,
  analytics: (scope: Scope) => [...financeKeys.all, 'analytics', scope] as const,
}

function invalidateAll(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: financeKeys.all })
}

export function useTransactions(params: ListParams & Scope & { type?: string; status?: string } = {}) {
  return useQuery({
    queryKey: financeKeys.transactions(params),
    queryFn: () => financeService.getTransactions(params),
  })
}

export function useTransactionMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: Omit<AccountTransaction, 'id' | 'createdAt' | 'updatedAt'>) =>
      financeService.createTransaction(data),
    onSuccess: () => { invalidateAll(qc); toast.success('Transaction recorded') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<AccountTransaction> }) =>
      financeService.updateTransaction(id, data),
    onSuccess: () => { invalidateAll(qc); toast.success('Transaction updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => financeService.deleteTransaction(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Transaction deleted') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove }
}

export function useFeeStructures(params: ListParams & Scope & { status?: string } = {}) {
  return useQuery({
    queryKey: financeKeys.feeStructures(params),
    queryFn: () => financeService.getFeeStructures(params),
  })
}

export function useFeeStructureMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: Omit<FeeStructure, 'id' | 'createdAt' | 'updatedAt'>) =>
      financeService.createFeeStructure(data),
    onSuccess: () => { invalidateAll(qc); toast.success('Fee structure created') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<FeeStructure> }) =>
      financeService.updateFeeStructure(id, data),
    onSuccess: () => { invalidateAll(qc); toast.success('Fee structure updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => financeService.deleteFeeStructure(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Fee structure deleted') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove }
}

export function useFeePayments(params: ListParams & Scope & { status?: string; class?: string } = {}) {
  return useQuery({
    queryKey: financeKeys.feePayments(params),
    queryFn: () => financeService.getFeePayments(params),
  })
}

export function useFeePaymentMutations() {
  const qc = useQueryClient()
  const recordPayment = useMutation({
    mutationFn: ({ id, amount, paymentMethod }: { id: string; amount: number; paymentMethod?: FeePayment['paymentMethod'] }) =>
      financeService.recordFeePayment(id, amount, paymentMethod),
    onSuccess: () => { invalidateAll(qc); toast.success('Payment recorded') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { recordPayment }
}

export function useReports(params: ListParams & Scope = {}) {
  return useQuery({
    queryKey: financeKeys.reports(params),
    queryFn: () => financeService.getReports(params),
  })
}

export function useReportMutations(scope: Scope) {
  const qc = useQueryClient()
  const generate = useMutation({
    mutationFn: ({ type, generatedBy }: { type: ReportType; generatedBy?: string }) =>
      financeService.generateReport(type, scope.tenantId!, scope.schoolId!, generatedBy),
    onSuccess: () => { invalidateAll(qc); toast.success('Report generated') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { generate }
}

export function useAnalytics(scope: Scope) {
  return useQuery({
    queryKey: financeKeys.analytics(scope),
    queryFn: () => financeService.getAnalytics(scope.tenantId, scope.schoolId),
    enabled: !!scope.tenantId && !!scope.schoolId,
  })
}
