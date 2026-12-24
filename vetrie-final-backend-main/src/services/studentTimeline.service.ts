import { v4 as uuidv4 } from 'uuid'
import {
  StudentTimelineEventModel,
  type StudentTimelineEventType,
} from '../models/StudentTimelineEvent.js'
import { withTimestamps } from '../models/base.js'

export const TIMELINE_TYPES = new Set<StudentTimelineEventType>([
  'admission',
  'enrollment',
  'academic_progress',
  'attendance',
  'discipline',
  'achievement',
  'transfer',
  'withdrawal',
  'campus_transfer',
  'dropout',
  'graduation',
  'communication',
  'other',
])

export function normalizeTimelineType(type: unknown): StudentTimelineEventType {
  const raw = String(type || 'other')
  return TIMELINE_TYPES.has(raw as StudentTimelineEventType)
    ? (raw as StudentTimelineEventType)
    : 'other'
}

export async function createStudentTimelineEvent(input: {
  tenantId: string
  schoolId: string
  studentId: string
  type: StudentTimelineEventType
  title: string
  description?: string
  occurredAt?: string
  recordedBy?: string
  recordedByUserId?: string
  category?: string
  confidentiality?: 'standard' | 'restricted' | 'highly_confidential'
  publishedToParent?: boolean
  publishedToStudent?: boolean
  allowedRoleSlugs?: string[]
  allowedUserIds?: string[]
  metadata?: Record<string, unknown>
}) {
  const event = withTimestamps({
    id: `ste-${uuidv4().slice(0, 8)}`,
    tenantId: input.tenantId,
    schoolId: input.schoolId,
    studentId: input.studentId,
    type: input.type,
    title: input.title,
    description: input.description,
    occurredAt: input.occurredAt || new Date().toISOString(),
    recordedBy: input.recordedBy || 'System',
    recordedByUserId: input.recordedByUserId,
    category: input.category,
    confidentiality: input.confidentiality,
    publishedToParent: input.publishedToParent,
    publishedToStudent: input.publishedToStudent,
    allowedRoleSlugs: input.allowedRoleSlugs,
    allowedUserIds: input.allowedUserIds,
    metadata: input.metadata,
  })
  await StudentTimelineEventModel.create(event)
  return event
}

export async function upsertStudentTimelineEvent(input: {
  tenantId: string
  schoolId: string
  studentId: string
  type: StudentTimelineEventType
  sourceId: string
  title: string
  description?: string
  occurredAt?: string
  recordedBy?: string
  metadata?: Record<string, unknown>
}) {
  const metadata = {
    ...(input.metadata ?? {}),
    sourceId: input.sourceId,
  }

  const existing = await StudentTimelineEventModel.findOne({
    tenantId: input.tenantId,
    schoolId: input.schoolId,
    studentId: input.studentId,
    type: input.type,
    'metadata.sourceId': input.sourceId,
  }).lean()

  if (existing) {
    const updated = withTimestamps(
      {
        ...existing,
        title: input.title,
        description: input.description,
        occurredAt: input.occurredAt || existing.occurredAt,
        recordedBy: input.recordedBy || existing.recordedBy,
        metadata,
      },
      existing,
    )
    await StudentTimelineEventModel.updateOne({ id: existing.id }, { $set: updated })
    return updated
  }

  return createStudentTimelineEvent({
    tenantId: input.tenantId,
    schoolId: input.schoolId,
    studentId: input.studentId,
    type: input.type,
    title: input.title,
    description: input.description,
    occurredAt: input.occurredAt,
    recordedBy: input.recordedBy,
    metadata,
  })
}

export async function removeStudentTimelineEventBySource(input: {
  tenantId: string
  schoolId: string
  studentId: string
  type: StudentTimelineEventType
  sourceId: string
}) {
  await StudentTimelineEventModel.deleteOne({
    tenantId: input.tenantId,
    schoolId: input.schoolId,
    studentId: input.studentId,
    type: input.type,
    'metadata.sourceId': input.sourceId,
  })
}
