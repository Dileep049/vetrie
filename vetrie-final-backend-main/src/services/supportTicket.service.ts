import type { AuthRequest } from '../middleware/auth.js'
import { buildTenantFilter } from '../middleware/tenantScope.js'
import { SupportTicketModel } from '../models/SupportTicket.js'
import { AppError } from '../utils/response.js'
import { createEntityService } from './base/entity.service.js'

const base = createEntityService({
  model: SupportTicketModel,
  resource: 'tickets',
  searchKeys: ['subject', 'userName', 'description'],
})

export const supportTicketService = {
  ...base,

  async resolve(req: AuthRequest, id: string, resolution?: string) {
    const tenantFilter = buildTenantFilter(req)
    const ticket = await SupportTicketModel.findOne({ id, ...tenantFilter })
    if (!ticket) throw new AppError(404, 'Ticket not found')
    ticket.status = 'resolved'
    ticket.resolution = resolution ?? 'Resolved by support'
    ticket.updatedAt = new Date().toISOString()
    await ticket.save()
    return ticket.toObject()
  },
}
