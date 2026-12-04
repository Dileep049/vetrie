import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type StaffDutyType =
  | 'Assembly'
  | 'Morning Registration'
  | 'Lunch Duty'
  | 'Exam Duty'
  | 'Substitution/Cover'

export interface IStaffDuty {
  id: string
  tenantId: string
  schoolId: string
  staffId: string
  dutyType: StaffDutyType | string
  dayPattern?: string
  slotsPerWeek: number
  minutesPerSlot: number
  divisionId?: string
  notes?: string
  createdAt: string
  updatedAt: string
}

const staffDutySchema = defineSchoolScopedSchema(
  {
    staffId: { type: String, required: true, index: true },
    dutyType: { type: String, required: true },
    dayPattern: { type: String, default: 'Weekly' },
    slotsPerWeek: { type: Number, default: 1 },
    minutesPerSlot: { type: Number, default: 30 },
    divisionId: { type: String, default: '' },
    notes: { type: String, default: '' },
  },
  'staff_duties',
)

export const StaffDutyModel = model<IStaffDuty>('StaffDuty', staffDutySchema)
