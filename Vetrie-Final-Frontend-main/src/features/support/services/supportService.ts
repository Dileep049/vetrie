import type { SupportTicket, FaqItem, ListParams, PaginatedResult } from '../types'
import { apiGet, apiGetPaginated, apiPost, apiPut } from '@/lib/http'

export const supportService = {
  async getFaqs(): Promise<FaqItem[]> {
    return apiGet<FaqItem[]>('/faqs')
  },

  async getTickets(
    params: ListParams & {
      tenantId?: string
      schoolId?: string
      status?: string
      category?: string
      priority?: string
    } = {},
  ): Promise<PaginatedResult<SupportTicket>> {
    return apiGetPaginated<SupportTicket>('/support/tickets', params)
  },

  async createTicket(
    data: Omit<SupportTicket, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<SupportTicket> {
    return apiPost<SupportTicket>('/support/tickets', data)
  },

  async updateTicket(id: string, data: Partial<SupportTicket>): Promise<SupportTicket> {
    return apiPut<SupportTicket>(`/support/tickets/${id}`, data)
  },

  async resolveTicket(id: string, resolution: string): Promise<SupportTicket> {
    return apiPost<SupportTicket>(`/tickets/${id}/resolve`, { resolution })
  },
}
