import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type StudentTimelineEventType =
  | 'admission'
  | 'enrollment'
  | 'academic_progress'
  | 'attendance'
  | 'discipline'
  | 'achievement'
  | 'transfer'
  | 'withdrawal'
  | 'campus_transfer'
  | 'dropout'
  | 'graduation'
  | 'communication'
  | 'other'

export interface IStudentTimelineEvent {
  id: string
  tenantId: string
  schoolId: string
  studentId: string
  type: StudentTimelineEventType
  title: string
  description?: string
  occurredAt: string
  recordedBy?: string
  recordedByUserId?: string
  category?: string
  confidentiality?: 'standard' | 'restricted' | 'highly_confidential'
  publishedToParent?: boolean
  publishedToStudent?: boolean
  allowedRoleSlugs?: string[]
  allowedUserIds?: string[]
  metadata?: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

const schema = defineSchoolScopedSchema(
  {
    studentId: { type: String, required: true, index: true },
    type: { type: String, required: true, index: true },
    title: { type: String, required: true },
    description: String,
    occurredAt: { type: String, required: true, index: true },
    recordedBy: String,
    recordedByUserId: String,
    category: { type: String, index: true },
    confidentiality: {
      type: String,
      enum: ['standard', 'restricted', 'highly_confidential'],
      default: 'standard',
      index: true,
    },
    publishedToParent: { type: Boolean, default: false },
    publishedToStudent: { type: Boolean, default: false },
    allowedRoleSlugs: { type: [String], default: undefined },
    allowedUserIds: { type: [String], default: undefined },
    metadata: { type: Object },
  },
  'student_timeline_events',
  [{ studentId: 1, occurredAt: -1 }],
)

export const StudentTimelineEventModel = model<IStudentTimelineEvent>(
  'StudentTimelineEvent',
  schema,
)
