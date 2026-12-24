import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type NotificationChannel = 'in_app' | 'email'
export type NotificationEventType =
  | 'student_absent'
  | 'low_attendance'
  | 'leave_submitted'
  | 'leave_approved'
  | 'leave_rejected'
  | 'faculty_reminder'
  | 'hr_hiring'
  | 'hr_leave'
  | 'hr_exit'
  | 'hr_payroll'
  | 'substitution_assigned'
  | 'substitution_declined'
  | 'timetable_published'
  | 'admission_submitted'
  | 'admission_document_rejected'
  | 'admission_test_scheduled'

export interface INotification {
  id: string
  tenantId: string
  schoolId: string
  userId: string
  role?: string
  type: NotificationEventType
  title: string
  message: string
  studentId?: string
  sourceType?: string
  sourceId?: string
  channel: NotificationChannel
  readAt?: string
  createdAt: string
  updatedAt: string
}

const notificationSchema = defineSchoolScopedSchema(
  {
    userId: { type: String, required: true, index: true },
    role: String,
    type: { type: String, required: true, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    studentId: String,
    sourceType: String,
    sourceId: { type: String, index: true },
    channel: { type: String, default: 'in_app' },
    readAt: String,
  },
  'notifications',
  [{ userId: 1, createdAt: -1 }],
)

export const NotificationModel = model<INotification>('Notification', notificationSchema)
