import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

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

export interface ICampusTourParticipant {
  participantId: string
  participantType: 'admission' | 'parent'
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
  visitorCount: number
  status: TourParticipantStatus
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

export interface ICampusTourHistoryEntry {
  id: string
  action: string
  actor: string
  detail: string
  timestamp: string
}

export interface ICampusTour {
  id: string
  tenantId: string
  schoolId: string
  title: string
  type: 'group' | 'individual'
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
  status: 'draft' | 'scheduled' | 'completed' | 'cancelled'
  participants: ICampusTourParticipant[]
  history: ICampusTourHistoryEntry[]
  createdAt: string
  updatedAt: string
}

const participantSchema = new Schema(
  {
    participantId: { type: String, required: true },
    participantType: { type: String, enum: ['admission', 'parent'], default: 'admission' },
    admissionId: String,
    parentId: String,
    familyId: String,
    enquiryId: String,
    applicationNumber: String,
    applicantName: String,
    parentName: String,
    mobile: String,
    email: String,
    applyingForClass: String,
    admissionStage: String,
    assignedCreName: String,
    visitorCount: { type: Number, default: 1 },
    status: { type: String, default: 'invited' },
    actualVisitDate: String,
    checkInTime: String,
    checkOutTime: String,
    creName: String,
    parentFeedback: String,
    interestLevel: { type: String, enum: ['high', 'medium', 'low'] },
    questionsConcerns: String,
    visitNotes: String,
    privateNotes: String,
    nextFollowUpDate: String,
    followUpRemarks: String,
    followUpExecutiveId: String,
    followUpExecutiveName: String,
    addedAt: { type: String, required: true },
    updatedAt: String,
  },
  { _id: false },
)

const campusTourSchema = defineSchoolScopedSchema(
  {
    title: { type: String, required: true },
    type: { type: String, required: true, enum: ['group', 'individual'], index: true },
    visitDate: { type: String, required: true, index: true },
    visitTime: { type: String, required: true },
    startTime: String,
    endTime: String,
    capacity: { type: Number, required: true, default: 1 },
    meetingPoint: String,
    assignedCreId: String,
    assignedCreName: String,
    guideId: String,
    guideName: String,
    campus: String,
    description: String,
    instructions: String,
    notes: String,
    status: { type: String, default: 'scheduled', index: true },
    participants: { type: [participantSchema], default: [] },
    history: { type: [Schema.Types.Mixed], default: [] },
  },
  'campus_tours',
)

export const CampusTourModel = model<ICampusTour>('CampusTour', campusTourSchema)
