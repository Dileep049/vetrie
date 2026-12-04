import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { supportService } from '../services/supportService'
import type { SupportTicket, ListParams } from '../types'

type Scope = { tenantId?: string; schoolId?: string }

export const supportKeys = {
  all: ['support'] as const,
  faqs: () => [...supportKeys.all, 'faqs'] as const,
  tickets: (params: ListParams & Scope & { status?: string; category?: string }) =>
    [...supportKeys.all, 'tickets', params] as const,
}

export function useFaqs() {
  return useQuery({
    queryKey: supportKeys.faqs(),
    queryFn: () => supportService.getFaqs(),
  })
}

export function useTickets(
  params: ListParams & Scope & { status?: string; category?: string; priority?: string } = {},
) {
  return useQuery({
    queryKey: supportKeys.tickets(params),
    queryFn: () => supportService.getTickets(params),
  })
}

export function useTicketMutations() {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: (data: Omit<SupportTicket, 'id' | 'createdAt' | 'updatedAt'>) =>
      supportService.createTicket(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: supportKeys.all })
      toast.success('Support ticket created')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<SupportTicket> }) =>
      supportService.updateTicket(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: supportKeys.all })
      toast.success('Ticket updated')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const resolve = useMutation({
    mutationFn: ({ id, resolution }: { id: string; resolution: string }) =>
      supportService.resolveTicket(id, resolution),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: supportKeys.all })
      toast.success('Ticket resolved')
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return { create, update, resolve }
}
