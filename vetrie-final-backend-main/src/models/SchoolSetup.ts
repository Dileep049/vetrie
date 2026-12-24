import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type SetupStatus = 'not_started' | 'in_progress' | 'handed_over' | 'completed'
export type SetupStepState = 'pending' | 'done' | 'skipped'

export interface ISchoolSetup {
  id: string
  tenantId: string
  schoolId: string
  templateId?: string
  stepOverrides: Array<{ id: string; enabled?: boolean; required?: boolean; locked?: boolean; order?: number }>
  status: SetupStatus
  stepStatus: Record<string, SetupStepState>
  currentStepId?: string
  lastCompletedStep?: number
  stepDrafts?: Record<string, unknown>
  startedBy?: string
  handedOverTo?: string
  handedOverAt?: string
  completedAt?: string
  completedBy?: string
  createdAt: string
  updatedAt: string
}

const schoolSetupSchema = defineSchoolScopedSchema(
  {
    schoolId: { type: String },
    templateId: String,
    stepOverrides: {
      type: [{ id: String, enabled: Boolean, required: Boolean, locked: Boolean, order: Number }],
      default: [],
    },
    status: {
      type: String,
      enum: ['not_started', 'in_progress', 'handed_over', 'completed'],
      default: 'not_started',
      index: true,
    },
    stepStatus: { type: Schema.Types.Mixed, default: {} },
    currentStepId: String,
    lastCompletedStep: { type: Number, default: 0 },
    stepDrafts: { type: Schema.Types.Mixed, default: {} },
    startedBy: String,
    handedOverTo: String,
    handedOverAt: String,
    completedAt: String,
    completedBy: String,
  },
  'school_setups',
)
schoolSetupSchema.index({ schoolId: 1 }, { unique: true })

export const SchoolSetupModel = model<ISchoolSetup>('SchoolSetup', schoolSetupSchema)
