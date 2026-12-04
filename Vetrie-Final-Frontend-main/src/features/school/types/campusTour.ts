export type CampusTourType = 'group' | 'individual'
export type CampusTourStatus = 'scheduled' | 'completed' | 'cancelled'

export interface CampusTourParticipant {
  admissionId: string
  enquiryId?: string
  applicantName?: string
  parentName?: string
  applyingForClass?: string
  addedAt: string
}

export interface CampusTour {
  id: string
  tenantId: string
  schoolId: string
  title: string
  type: CampusTourType
  visitDate: string
  visitTime: string
  capacity: number
  meetingPoint?: string
  guideName?: string
  notes?: string
  status: CampusTourStatus
  participants: CampusTourParticipant[]
  createdAt: string
  updatedAt: string
}

export type CampusTourInput = {
  title: string
  type: CampusTourType
  visitDate: string
  visitTime: string
  capacity?: number
  meetingPoint?: string
  guideName?: string
  notes?: string
  tenantId?: string
  schoolId?: string
}

/** Statuses that can be added to a campus tour (Option A: Interested onward) */
export const CAMPUS_TOUR_ELIGIBLE_STATUSES = new Set([
  'enquiry_interested',
  'counselling',
  'campus_visit',
])

export function canAssignCampusTour(status: string): boolean {
  return CAMPUS_TOUR_ELIGIBLE_STATUSES.has(status)
}
