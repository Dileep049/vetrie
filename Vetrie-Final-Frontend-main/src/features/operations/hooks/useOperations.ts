import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { operationsService } from '../services/operationsService'
import type { LeaveRequest, JobPosting } from '../types/hrms'
import type { InventoryItem } from '../types/inventory'
import type { Lead } from '../types/crm'
import type { ListParams } from '../types'

type Scope = { tenantId?: string; schoolId?: string }

export const operationsKeys = {
  all: ['operations'] as const,
  leave: (params: ListParams & Scope) => [...operationsKeys.all, 'leave', params] as const,
  jobs: (params: ListParams & Scope) => [...operationsKeys.all, 'jobs', params] as const,
  payrollRuns: (params: ListParams & Scope) => [...operationsKeys.all, 'payroll-runs', params] as const,
  payslips: (params: ListParams & Scope & { payrollRunId?: string }) =>
    [...operationsKeys.all, 'payslips', params] as const,
  inventory: (params: ListParams & Scope) => [...operationsKeys.all, 'inventory', params] as const,
  leads: (params: ListParams & Scope) => [...operationsKeys.all, 'leads', params] as const,
}

function invalidateAll(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: operationsKeys.all })
}

// ─── Leave ─────────────────────────────────────────────
export function useLeaveRequests(params: ListParams & Scope & { status?: string; searchBy?: string } = {}) {
  return useQuery({
    queryKey: operationsKeys.leave(params),
    queryFn: () => operationsService.getLeaveRequests(params),
  })
}

export function useLeaveMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: Omit<LeaveRequest, 'id' | 'createdAt' | 'updatedAt'>) =>
      operationsService.createLeaveRequest(data),
    onSuccess: () => { invalidateAll(qc); toast.success('Leave request submitted') },
    onError: (e: Error) => toast.error(e.message),
  })
  const apply = useMutation({
    mutationFn: (data: {
      staffId?: string
      leaveType: string
      startDate: string
      endDate: string
      days?: number
      reason: string
      attachmentUrl?: string
    }) => operationsService.applyLeaveRequest(data),
    onSuccess: () => { invalidateAll(qc); toast.success('Leave application submitted') },
    onError: (e: Error) => toast.error(e.message),
  })
  const action = useMutation({
    mutationFn: ({
      id, leaveAction, comment,
    }: { id: string; leaveAction: 'approve' | 'reject' | 'cancel'; comment?: string }) =>
      operationsService.leaveAction(id, leaveAction, comment),
    onSuccess: () => { invalidateAll(qc); toast.success('Leave updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<LeaveRequest> }) =>
      operationsService.updateLeaveRequest(id, data),
    onSuccess: () => { invalidateAll(qc); toast.success('Leave request updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => operationsService.deleteLeaveRequest(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Leave request removed') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, apply, action, update, remove }
}

// ─── Jobs ──────────────────────────────────────────────
export function useJobPostings(params: ListParams & Scope & { status?: string; searchBy?: string } = {}) {
  return useQuery({
    queryKey: operationsKeys.jobs(params),
    queryFn: () => operationsService.getJobPostings(params),
  })
}

export function useJobMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: Omit<JobPosting, 'id' | 'createdAt' | 'updatedAt'>) =>
      operationsService.createJobPosting(data),
    onSuccess: () => { invalidateAll(qc); toast.success('Job posting created') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<JobPosting> }) =>
      operationsService.updateJobPosting(id, data),
    onSuccess: () => { invalidateAll(qc); toast.success('Job posting updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => operationsService.deleteJobPosting(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Job posting removed') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove }
}

// ─── Payroll ───────────────────────────────────────────
export function usePayrollRuns(params: ListParams & Scope & { status?: string; searchBy?: string } = {}) {
  return useQuery({
    queryKey: operationsKeys.payrollRuns(params),
    queryFn: () => operationsService.getPayrollRuns(params),
  })
}

export function usePayslips(params: ListParams & Scope & { payrollRunId?: string; status?: string; searchBy?: string } = {}) {
  return useQuery({
    queryKey: operationsKeys.payslips(params),
    queryFn: () => operationsService.getPayslips(params),
  })
}

export function usePayrollMutations() {
  const qc = useQueryClient()
  const process = useMutation({
    mutationFn: (id: string) => operationsService.processPayrollRun(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Payroll processed') },
    onError: (e: Error) => toast.error(e.message),
  })
  const markPaid = useMutation({
    mutationFn: (id: string) => operationsService.markPayrollPaid(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Payroll marked as paid') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { process, markPaid }
}

// ─── Inventory ─────────────────────────────────────────
export function useInventory(params: ListParams & Scope & { category?: string; status?: string } = {}) {
  return useQuery({
    queryKey: operationsKeys.inventory(params),
    queryFn: () => operationsService.getInventory(params),
  })
}

export function useInventoryMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt' | 'status'>) =>
      operationsService.createInventoryItem(data),
    onSuccess: () => { invalidateAll(qc); toast.success('Item added to inventory') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<InventoryItem> }) =>
      operationsService.updateInventoryItem(id, data),
    onSuccess: () => { invalidateAll(qc); toast.success('Inventory item updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => operationsService.deleteInventoryItem(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Item removed') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove }
}

// ─── CRM Leads ─────────────────────────────────────────
export function useLeads(params: ListParams & Scope & { status?: string; source?: string } = {}) {
  return useQuery({
    queryKey: operationsKeys.leads(params),
    queryFn: () => operationsService.getLeads(params),
  })
}

export function useLeadMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: Omit<Lead, 'id' | 'createdAt' | 'updatedAt'>) =>
      operationsService.createLead(data),
    onSuccess: () => { invalidateAll(qc); toast.success('Lead created') },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Lead> }) =>
      operationsService.updateLead(id, data),
    onSuccess: () => { invalidateAll(qc); toast.success('Lead updated') },
    onError: (e: Error) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => operationsService.deleteLead(id),
    onSuccess: () => { invalidateAll(qc); toast.success('Lead removed') },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, remove }
}
