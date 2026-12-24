import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IAbsenceReasonConfig {
  key: string
  label: string
  defaultCountInReport: boolean
  enabled: boolean
}

export interface IRepeatedLateThreshold {
  week: number
  month: number
  term: number
}

export interface IAttendanceSettings {
  id: string
  tenantId: string
  schoolId: string
  absenceReasons: IAbsenceReasonConfig[]
  lateReasons: string[]
  countLateAsAttended: boolean
  repeatedLateThreshold: IRepeatedLateThreshold
  defaultScheduledArrivalTime: string
  updatedBy?: string
  createdAt: string
  updatedAt: string
}

export const DEFAULT_ABSENCE_REASONS: IAbsenceReasonConfig[] = [
  { key: 'medical_illness', label: 'Medical / Illness', defaultCountInReport: true, enabled: true },
  { key: 'medical_appointment', label: 'Medical Appointment', defaultCountInReport: true, enabled: true },
  { key: 'family_emergency', label: 'Family Emergency', defaultCountInReport: true, enabled: true },
  { key: 'personal_leave', label: 'Personal Leave', defaultCountInReport: true, enabled: true },
  { key: 'authorized_sports_activity', label: 'Authorized Sports Activity', defaultCountInReport: false, enabled: true },
  { key: 'school_competition', label: 'School Competition', defaultCountInReport: false, enabled: true },
  { key: 'educational_trip', label: 'Educational Trip', defaultCountInReport: false, enabled: true },
  { key: 'cultural_activity', label: 'Cultural Activity', defaultCountInReport: false, enabled: true },
  { key: 'official_school_duty', label: 'Official School Duty', defaultCountInReport: false, enabled: true },
  { key: 'transportation_issue', label: 'Transportation Issue', defaultCountInReport: true, enabled: true },
  { key: 'unauthorized_absence', label: 'Unauthorized Absence', defaultCountInReport: true, enabled: true },
  { key: 'other', label: 'Other', defaultCountInReport: true, enabled: true },
]

export const DEFAULT_LATE_REASONS: string[] = [
  'Traffic Delay',
  'School Bus Delay',
  'Transportation Issue',
  'Medical Appointment',
  'Family Emergency',
  'Overslept',
  'Weather Conditions',
  'Authorized Permission',
  'Other',
]

const attendanceSettingsSchema = defineSchoolScopedSchema(
  {
    absenceReasons: {
      type: [
        {
          key: { type: String, required: true },
          label: { type: String, required: true },
          defaultCountInReport: { type: Boolean, default: true },
          enabled: { type: Boolean, default: true },
        },
      ],
      default: () => DEFAULT_ABSENCE_REASONS,
    },
    lateReasons: {
      type: [String],
      default: () => DEFAULT_LATE_REASONS,
    },
    countLateAsAttended: { type: Boolean, default: true },
    repeatedLateThreshold: {
      week: { type: Number, default: 3 },
      month: { type: Number, default: 5 },
      term: { type: Number, default: 8 },
    },
    defaultScheduledArrivalTime: { type: String, default: '08:00' },
    updatedBy: String,
  },
  'attendance_settings',
  [{ schoolId: 1 }],
)

export const AttendanceSettingsModel = model<IAttendanceSettings>(
  'AttendanceSettings',
  attendanceSettingsSchema,
)
