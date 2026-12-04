export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent'
export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed'
export type TicketCategory = 'technical' | 'billing' | 'academic' | 'general' | 'feature_request'

export interface SupportTicket {
  id: string
  tenantId: string
  schoolId?: string
  userId: string
  userName: string
  userEmail: string
  subject: string
  description: string
  category: TicketCategory
  priority: TicketPriority
  status: TicketStatus
  assignedTo?: string
  resolution?: string
  createdAt: string
  updatedAt: string
}

export interface FaqItem {
  id: string
  question: string
  answer: string
  category: string
}

export type { ListParams, PaginatedResult } from '@/features/super-admin/types'
