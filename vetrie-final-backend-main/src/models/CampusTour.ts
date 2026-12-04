import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface ICampusTourParticipant {
  admissionId: string
  enquiryId?: string
  applicantName?: string
  parentName?: string
  applyingForClass?: string
  addedAt: string
}

export interface ICampusTour {
  id: string
  tenantId: string
  schoolId: string
  title: string
  type: 'group' | 'individual'
  visitDate: string
  visitTime: string
  capacity: number
  meetingPoint?: string
  guideName?: string
  notes?: string
  status: 'scheduled' | 'completed' | 'cancelled'
  participants: ICampusTourParticipant[]
  createdAt: string
  updatedAt: string
}

const participantSchema = {
  admissionId: { type: String, required: true },
  enquiryId: String,
  applicantName: String,
  parentName: String,
  applyingForClass: String,
  addedAt: { type: String, required: true },
}

const campusTourSchema = defineSchoolScopedSchema(
  {
    title: { type: String, required: true },
    type: { type: String, required: true, enum: ['group', 'individual'], index: true },
    visitDate: { type: String, required: true, index: true },
    visitTime: { type: String, required: true },
    capacity: { type: Number, required: true, default: 1 },
    meetingPoint: String,
    guideName: String,
    notes: String,
    status: { type: String, default: 'scheduled', index: true },
    participants: { type: [participantSchema], default: [] },
  },
  'campus_tours',
  [{ visitDate: 1 }, { status: 1 }, { type: 1 }],
)

export const CampusTourModel = model<ICampusTour>('CampusTour', campusTourSchema)
