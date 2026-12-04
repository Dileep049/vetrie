import { Schema, model } from 'mongoose'
import { applyIdIndex, defaultSchemaOptions, idField, timestampFields } from './base.js'

export interface ISupportTicket {
  id: string
  tenantId: string
  schoolId?: string
  userId: string
  userName: string
  userEmail: string
  subject: string
  description: string
  category: string
  priority: string
  status: string
  assignedTo?: string
  resolution?: string
  createdAt: string
  updatedAt: string
}

const supportTicketSchema = new Schema<ISupportTicket>(
  {
    ...idField,
    tenantId: { type: String, index: true },
    schoolId: { type: String, index: true },
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    userEmail: { type: String, required: true },
    subject: { type: String, required: true },
    description: { type: String, required: true },
    category: { type: String, required: true },
    priority: { type: String, default: 'medium' },
    status: { type: String, default: 'open', index: true },
    assignedTo: String,
    resolution: String,
    ...timestampFields,
  },
  { ...defaultSchemaOptions, collection: 'support_tickets' },
)

applyIdIndex(supportTicketSchema)
supportTicketSchema.index({ tenantId: 1, schoolId: 1 })
supportTicketSchema.index({ status: 1 })

export const SupportTicketModel = model<ISupportTicket>('SupportTicket', supportTicketSchema)
