import type { Tenant, School, Plan, Subscription, SuperAdminStats, ListParams, PaginatedResult } from '../types'
import { apiGet, apiGetPaginated, apiPost, apiPut, apiDelete } from '@/lib/http'

export const superAdminService = {
  async getStats(): Promise<SuperAdminStats> {
    return apiGet<SuperAdminStats>('/super-admin/stats')
  },

  async getTenants(params: ListParams = {}): Promise<PaginatedResult<Tenant>> {
    return apiGetPaginated<Tenant>('/super-admin/tenants', params)
  },

  async getTenant(id: string): Promise<Tenant | null> {
    return apiGet<Tenant>(`/super-admin/tenants/${id}`)
  },

  async createTenant(data: Omit<Tenant, 'id' | 'schoolCount' | 'createdAt' | 'updatedAt'>): Promise<Tenant> {
    return apiPost<Tenant>('/super-admin/tenants', { ...data, schoolCount: 0 })
  },

  async updateTenant(id: string, data: Partial<Tenant>): Promise<Tenant> {
    return apiPut<Tenant>(`/super-admin/tenants/${id}`, data)
  },

  async deleteTenant(id: string): Promise<void> {
    await apiDelete(`/super-admin/tenants/${id}`)
  },

  async getSchools(params: ListParams = {}): Promise<PaginatedResult<School>> {
    return apiGetPaginated<School>('/super-admin/schools', params)
  },

  async getSchool(id: string): Promise<School | null> {
    return apiGet<School>(`/super-admin/schools/${id}`)
  },

  async createSchool(data: Omit<School, 'id' | 'createdAt' | 'updatedAt' | 'tenantName'>): Promise<School> {
    return apiPost<School>('/super-admin/schools', data)
  },

  async updateSchool(id: string, data: Partial<School>): Promise<School> {
    return apiPut<School>(`/super-admin/schools/${id}`, data)
  },

  async deleteSchool(id: string): Promise<void> {
    await apiDelete(`/super-admin/schools/${id}`)
  },

  async getPlans(params: ListParams = {}): Promise<PaginatedResult<Plan>> {
    return apiGetPaginated<Plan>('/super-admin/plans', params)
  },

  async getPlan(id: string): Promise<Plan | null> {
    return apiGet<Plan>(`/super-admin/plans/${id}`)
  },

  async createPlan(data: Omit<Plan, 'id' | 'createdAt' | 'updatedAt'>): Promise<Plan> {
    return apiPost<Plan>('/super-admin/plans', data)
  },

  async updatePlan(id: string, data: Partial<Plan>): Promise<Plan> {
    return apiPut<Plan>(`/super-admin/plans/${id}`, data)
  },

  async deletePlan(id: string): Promise<void> {
    await apiDelete(`/super-admin/plans/${id}`)
  },

  async getSubscriptions(params: ListParams = {}): Promise<PaginatedResult<Subscription>> {
    return apiGetPaginated<Subscription>('/super-admin/subscriptions', params)
  },

  async getSubscription(id: string): Promise<Subscription | null> {
    return apiGet<Subscription>(`/super-admin/subscriptions/${id}`)
  },

  async createSubscription(
    data: Omit<Subscription, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<Subscription> {
    return apiPost<Subscription>('/super-admin/subscriptions', data)
  },

  async updateSubscription(id: string, data: Partial<Subscription>): Promise<Subscription> {
    return apiPut<Subscription>(`/super-admin/subscriptions/${id}`, data)
  },

  async deleteSubscription(id: string): Promise<void> {
    await apiDelete(`/super-admin/subscriptions/${id}`)
  },

  async getAllTenants(): Promise<Tenant[]> {
    const res = await apiGetPaginated<Tenant>('/super-admin/tenants', { limit: 100 })
    return res.data
  },

  async getAllSchools(): Promise<School[]> {
    const res = await apiGetPaginated<School>('/super-admin/schools', { limit: 100 })
    return res.data
  },

  async getAllPlans(): Promise<Plan[]> {
    const res = await apiGetPaginated<Plan>('/super-admin/plans', { limit: 100 })
    return res.data
  },
}
