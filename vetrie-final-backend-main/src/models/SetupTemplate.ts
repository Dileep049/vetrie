import { model, Schema } from 'mongoose'
import { defineTenantScopedSchema } from './base.js'
import type { SetupStepConfig } from '../constants/setupDefaults.js'

export interface ISetupTemplate {
  id: string
  /** Empty means a platform-wide template available to every tenant. */
  tenantId?: string
  name: string
  description?: string
  steps: SetupStepConfig[]
  catalogPreset: string
  defaults?: Record<string, unknown>
  isDefault: boolean
  createdAt: string
  updatedAt: string
}

const setupTemplateSchema = defineTenantScopedSchema(
  {
    name: { type: String, required: true },
    description: String,
    steps: {
      type: [{ id: String, enabled: Boolean, required: Boolean, locked: Boolean, order: Number }],
      default: [],
    },
    catalogPreset: { type: String, default: 'default' },
    defaults: { type: Schema.Types.Mixed, default: {} },
    isDefault: { type: Boolean, default: false },
  },
  'setup_templates',
)

export const SetupTemplateModel = model<ISetupTemplate>('SetupTemplate', setupTemplateSchema)
