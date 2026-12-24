export type CampusTourType = 'group' | 'individual'
export type CampusTourStatus = 'draft' | 'scheduled' | 'completed' | 'cancelled'

export type TourParticipantStatus =
  | 'invited'
  | 'pending_confirmation'
  | 'confirmed'
  | 'checked_in'
  | 'visited'
  | 'no_show'
  | 'cancelled'
  | 'rescheduled'
  | 'waitlisted'

export interface CampusTourParticipant {
  participantId?: string
  participantType?: 'admission' | 'parent'
  admissionId?: string
  parentId?: string
  familyId?: string
  enquiryId?: string
  applicationNumber?: string
  applicantName?: string
  parentName?: string
  mobile?: string
  email?: string
  applyingForClass?: string
  admissionStage?: string
  assignedCreName?: string
  visitorCount?: number
  status?: TourParticipantStatus
  actualVisitDate?: string
  checkInTime?: string
  checkOutTime?: string
  creName?: string
  parentFeedback?: string
  interestLevel?: 'high' | 'medium' | 'low'
  questionsConcerns?: string
  visitNotes?: string
  privateNotes?: string
  nextFollowUpDate?: string
  followUpRemarks?: string
  followUpExecutiveId?: string
  followUpExecutiveName?: string
  addedAt: string
  updatedAt?: string
}

export interface EligibleTourParticipant {
  participantId: string
  participantType: 'admission' | 'parent'
  admissionId?: string
  parentId?: string
  familyId?: string
  enquiryId?: string
  applicationNumber?: string
  applicantName?: string
  parentName: string
  mobile?: string
  email?: string
  applyingForClass?: string
  admissionStage?: string
  assignedCreName?: string
}

export interface CampusTour {
  id: string
  tenantId: string
  schoolId: string
  title: string
  type: CampusTourType
  visitDate: string
  visitTime: string
  startTime?: string
  endTime?: string
  capacity: number
  meetingPoint?: string
  assignedCreId?: string
  assignedCreName?: string
  guideId?: string
  guideName?: string
  campus?: string
  description?: string
  instructions?: string
  notes?: string
  status: CampusTourStatus
  participants: CampusTourParticipant[]
  history?: Array<{ id: string; action: string; actor: string; detail: string; timestamp: string }>
  createdAt: string
  updatedAt: string
}

export type CampusTourInput = {
  title: string
  type: CampusTourType
  visitDate: string
  visitTime?: string
  startTime?: string
  endTime?: string
  capacity?: number
  meetingPoint?: string
  assignedCreId?: string
  assignedCreName?: string
  guideId?: string
  guideName?: string
  campus?: string
  description?: string
  instructions?: string
  notes?: string
  status?: CampusTourStatus
  participants?: Array<{ participantId: string; admissionId?: string; parentId?: string; visitorCount?: number }>
  allowWaitlist?: boolean
  tenantId?: string
  schoolId?: string
}

export interface CampusTourDashboardResponse {
  summary: {
    totalCampusTours: number
    upcomingTours: number
    scheduledIndividualVisits: number
    confirmedVisitors: number
    completedVisits: number
    noShows: number
    cancelledVisits: number
    pendingFollowUps: number
    availableSeats: number
  }
  reports: {
    visitToAdmissionConversion: {
      completedWithAdmissionLink: number
      enrolledCount: number
      conversionRatePercent: number
    }
    creFollowUpPerformance: Array<{
      creName: string
      totalHandled: number
      completed: number
      pendingFollowUps: number
    }>
    pendingFollowUps: Array<{
      id: string
      parentName: string
      studentName?: string
      nextFollowUpDate: string
      creName?: string
      source: string
    }>
    visitorFeedback: Array<{
      parentName: string
      feedback: string
      interestLevel?: string
      date: string
      source: string
    }>
  }
}

export const TOUR_PARTICIPANT_STATUS_LABELS: Record<TourParticipantStatus, string> = {
  invited: 'Invited',
  pending_confirmation: 'Pending Confirmation',
  confirmed: 'Confirmed',
  checked_in: 'Checked In',
  visited: 'Visited / Completed',
  no_show: 'No Show',
  cancelled: 'Cancelled',
  rescheduled: 'Rescheduled',
  waitlisted: 'Waitlisted',
}

/** Statuses that can be added to a campus tour */
export const CAMPUS_TOUR_ELIGIBLE_STATUSES = new Set([
  'enquiry_new',
  'enquiry_contacted',
  'enquiry_interested',
  'counselling',
  'campus_visit',
  'application_issued',
  'application_submitted',
])

export function canAssignCampusTour(status: string): boolean {
  return CAMPUS_TOUR_ELIGIBLE_STATUSES.has(status)
}
