import type {
  LeaveRequest, JobPosting, PayrollRun, Payslip, InventoryItem, Lead,
  ListParams,
} from '../types'
import { apiGet, apiGetPaginated, apiPost, apiPut, apiDelete } from '@/lib/http'

export const operationsService = {
  async getLeaveRequests(params: ListParams & { tenantId?: string; schoolId?: string; status?: string; searchBy?: string; export?: boolean } = {}) {
    return apiGetPaginated<LeaveRequest>('/operations/leaves', params)
  },

  async getMyLeaveRequests() {
    return apiGetPaginated<LeaveRequest>('/operations/leaves/mine')
  },

  async applyLeaveRequest(data: {
    staffId?: string
    leaveType: string
    startDate: string
    endDate: string
    days?: number
    reason: string
    attachmentUrl?: string
  }) {
    return apiPost<LeaveRequest>('/operations/leaves/apply', data)
  },

  async leaveAction(id: string, action: 'approve' | 'reject' | 'cancel', comment?: string) {
    return apiPost<LeaveRequest>(`/operations/leaves/${id}/actions`, { action, comment })
  },

  async createLeaveRequest(data: Omit<LeaveRequest, 'id' | 'createdAt' | 'updatedAt'>) {
    return apiPost<LeaveRequest>('/operations/leaves', data)
  },

  async updateLeaveRequest(id: string, data: Partial<LeaveRequest>) {
    return apiPut<LeaveRequest>(`/operations/leaves/${id}`, data)
  },

  async deleteLeaveRequest(id: string) {
    await apiDelete(`/operations/leaves/${id}`)
  },

  async getJobPostings(params: ListParams & { tenantId?: string; schoolId?: string; status?: string; searchBy?: string; export?: boolean } = {}) {
    return apiGetPaginated<JobPosting>('/operations/jobs', params)
  },

  async createJobPosting(data: Omit<JobPosting, 'id' | 'createdAt' | 'updatedAt'>) {
    return apiPost<JobPosting>('/operations/jobs', data)
  },

  async updateJobPosting(id: string, data: Partial<JobPosting>) {
    return apiPut<JobPosting>(`/operations/jobs/${id}`, data)
  },

  async deleteJobPosting(id: string) {
    await apiDelete(`/operations/jobs/${id}`)
  },

  async getPayrollRuns(params: ListParams & { tenantId?: string; schoolId?: string; status?: string; searchBy?: string; export?: boolean } = {}) {
    return apiGetPaginated<PayrollRun>('/operations/payroll-runs', params)
  },

  async processPayrollRun(id: string) {
    return apiPost<PayrollRun>(`/payroll-runs/${id}/process`, {})
  },

  async markPayrollPaid(id: string) {
    return apiPost<PayrollRun>(`/payroll-runs/${id}/mark-paid`, {})
  },

  async getPayslips(params: ListParams & { tenantId?: string; schoolId?: string; payrollRunId?: string; status?: string; searchBy?: string; export?: boolean } = {}) {
    return apiGetPaginated<Payslip>('/operations/payslips', params)
  },

  async getInventory(params: ListParams & { tenantId?: string; schoolId?: string; status?: string; category?: string } = {}) {
    return apiGetPaginated<InventoryItem>('/operations/inventory', params)
  },

  async createInventoryItem(data: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt' | 'status'>) {
    return apiPost<InventoryItem>('/operations/inventory', data)
  },

  async updateInventoryItem(id: string, data: Partial<InventoryItem>) {
    return apiPut<InventoryItem>(`/operations/inventory/${id}`, data)
  },

  async deleteInventoryItem(id: string) {
    await apiDelete(`/operations/inventory/${id}`)
  },

  async getLeads(params: ListParams & { tenantId?: string; schoolId?: string; status?: string; source?: string } = {}) {
    return apiGetPaginated<Lead>('/operations/leads', params)
  },

  async createLead(data: Omit<Lead, 'id' | 'createdAt' | 'updatedAt'>) {
    return apiPost<Lead>('/operations/leads', data)
  },

  async updateLead(id: string, data: Partial<Lead>) {
    return apiPut<Lead>(`/operations/leads/${id}`, data)
  },

  async deleteLead(id: string) {
    await apiDelete(`/operations/leads/${id}`)
  },

  async getStaffAttendanceSession(params: {
    date: string
    department?: string
    search?: string
    searchBy?: string
    status?: string
    tenantId?: string
    schoolId?: string
  }) {
    return apiGet<{
      staff: Array<{
        id: string
        firstName: string
        lastName: string
        employeeId: string
        department: string
        designation?: string
        phone?: string
        email?: string
        staffCategory?: string
        joiningDate?: string
        status?: string
      }>
      records: Array<{ id: string; staffId: string; status: string; remarks?: string }>
    }>('/hrms/staff-attendance/session', params)
  },

  async markStaffAttendance(data: {
    date: string
    department?: string
    records: Array<{ staffId: string; staffName?: string; employeeId?: string; status: string; remarks?: string }>
  }) {
    return apiPost('/hrms/staff-attendance/mark', data)
  },
}
