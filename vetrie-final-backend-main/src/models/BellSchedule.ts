import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IBreakSlot {
  id: string
  label: string
  start: string
  end: string
}

export interface IDayTiming {
  dayIndex: number
  enabled: boolean
  dayStart: string
  dayEnd: string
}

export interface IBellSchedule {
  id: string
  tenantId: string
  schoolId: string
  academicYearId: string
  /** Empty means the school-wide default schedule. */
  divisionId?: string
  name: string
  dayStart: string
  dayEnd: string
  lessonsPerDay: number
  lessonMinutes: number
  breaks: IBreakSlot[]
  assemblySlot: string
  assemblyMinutes: number
  workingDays?: boolean[]
  dayTimings?: IDayTiming[]
  clockFormat?: '12h' | '24h'
  assemblyMode?: 'school' | 'division'
  assemblyDayIndex?: number
  assemblyPeriod?: number
  displayPreferences?: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

const bellScheduleSchema = defineSchoolScopedSchema(
  {
    academicYearId: { type: String, required: true, index: true },
    divisionId: { type: String, default: '' },
    name: { type: String, default: 'Default' },
    dayStart: { type: String, default: '08:00' },
    dayEnd: { type: String, default: '15:00' },
    lessonsPerDay: { type: Number, default: 8 },
    lessonMinutes: { type: Number, default: 40 },
    breaks: { type: [{ id: String, label: String, start: String, end: String }], default: [] },
    assemblySlot: { type: String, default: '' },
    assemblyMinutes: { type: Number, default: 20 },
    workingDays: { type: [Boolean], default: [true, true, true, true, true, false, false] },
    dayTimings: {
      type: [{ dayIndex: Number, enabled: Boolean, dayStart: String, dayEnd: String }],
      default: [],
    },
    clockFormat: { type: String, enum: ['12h', '24h'], default: '24h' },
    assemblyMode: { type: String, enum: ['school', 'division'], default: 'school' },
    assemblyDayIndex: { type: Number, default: 0 },
    assemblyPeriod: { type: Number, default: 0 },
    displayPreferences: { type: Schema.Types.Mixed, default: {} },
  },
  'bell_schedules',
  [{ schoolId: 1, academicYearId: 1, divisionId: 1 }],
)

export const BellScheduleModel = model<IBellSchedule>('BellSchedule', bellScheduleSchema)
