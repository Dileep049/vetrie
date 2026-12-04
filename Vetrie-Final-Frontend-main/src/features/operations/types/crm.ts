export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'converted' | 'lost'
export type LeadSource = 'website' | 'referral' | 'walk_in' | 'campaign' | 'social'

export interface Lead {
  id: string
  tenantId: string
  schoolId: string
  name: string
  email: string
  phone: string
  source: LeadSource
  status: LeadStatus
  interestedClass?: string
  assignedTo?: string
  notes?: string
  followUpDate?: string
  createdAt: string
  updatedAt: string
}
