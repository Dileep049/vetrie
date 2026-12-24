import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type VisitPurposeType =
  | 'campus_tour'
  | 'admission_enquiry'
  | 'counselling'
  | 'document_submission'
  | 'fee_discussion'
  | 'academic_discussion'
  | 'principal_meeting'
  | 'other'

export type VisitStatusType =
  | 'scheduled'
  | 'confirmed'
  | 'checked_in'
  | 'visited'
  | 'completed'
  | 'no_show'
  | 'cancelled'
  | 'rescheduled'

export interface IParentVisit {
  id: string
  tenantId: string
  schoolId: string
  parentId?: string
  familyId?: string
  admissionId?: string
  enquiryId?: string
  applicationNumber?: string
  parentName: string
  studentName?: string
  mobile?: string
  email?: string
  interestedClass?: string
  visitDate: string
  visitTime: string
  endTime?: string
  purpose: VisitPurposeType
  isWalkIn: boolean
  assignedCreId?: string
  assignedCreName?: string
  assignedStaffId?: string
  assignedStaffName?: string
  meetingLocation?: string
  campus?: string
  visitorCount: number
  status: VisitStatusType
  checkInTime?: string
  checkOutTime?: string
  feedback?: string
  interestLevel?: 'high' | 'medium' | 'low'
  questionsConcerns?: string
  privateNotes?: string
  additionalNotes?: string
  nextFollowUpDate?: string
  followUpRemarks?: string
  followUpExecutiveId?: string
  followUpExecutiveName?: string
  createdBy?: string
  createdAt: string
  updatedAt: string
}

const schema = defineSchoolScopedSchema(
  {
    parentId: { type: String, index: true },
    familyId: { type: String, index: true },
    admissionId: { type: String, index: true },
    enquiryId: String,
    applicationNumber: String,
    parentName: { type: String, required: true },
    studentName: String,
    mobile: String,
    email: String,
    interestedClass: String,
    visitDate: { type: String, required: true, index: true },
    visitTime: { type: String, required: true },
    endTime: String,
    purpose: {
      type: String,
      enum: [
        'campus_tour',
        'admission_enquiry',
        'counselling',
        'document_submission',
        'fee_discussion',
        'academic_discussion',
        'principal_meeting',
        'other',
      ],
      default: 'campus_tour',
    },
    isWalkIn: { type: Boolean, default: false },
    assignedCreId: { type: String, index: true },
    assignedCreName: String,
    assignedStaffId: { type: String, index: true },
    assignedStaffName: String,
    meetingLocation: String,
    campus: String,
    visitorCount: { type: Number, default: 1 },
    status: { type: String, default: 'scheduled', index: true },
    checkInTime: String,
    checkOutTime: String,
    feedback: String,
    interestLevel: { type: String, enum: ['high', 'medium', 'low'] },
    questionsConcerns: String,
    privateNotes: String,
    additionalNotes: String,
    nextFollowUpDate: String,
    followUpRemarks: String,
    followUpExecutiveId: String,
    followUpExecutiveName: String,
    createdBy: String,
  },
  'parent_visits',
)

export const ParentVisitModel = model<IParentVisit>('ParentVisit', schema)
