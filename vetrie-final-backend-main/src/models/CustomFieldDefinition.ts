import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export const CUSTOM_FIELD_ENTITIES = [
  'division',
  'grade',
  'section',
  'room',
  'block',
  'subject',
  'academicYear',
] as const
export type CustomFieldEntity = (typeof CUSTOM_FIELD_ENTITIES)[number]

export const CUSTOM_FIELD_TYPES = ['text', 'number', 'select', 'multiselect', 'date', 'boolean'] as const
export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number]

export interface ICustomFieldDefinition {
  id: string
  tenantId: string
  schoolId: string
  entity: CustomFieldEntity
  key: string
  label: string
  type: CustomFieldType
  options: string[]
  required: boolean
  order: number
  active: boolean
  createdAt: string
  updatedAt: string
}

const customFieldDefinitionSchema = defineSchoolScopedSchema(
  {
    entity: { type: String, enum: CUSTOM_FIELD_ENTITIES, required: true, index: true },
    key: { type: String, required: true },
    label: { type: String, required: true },
    type: { type: String, enum: CUSTOM_FIELD_TYPES, default: 'text' },
    options: { type: [String], default: [] },
    required: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  'custom_field_definitions',
)
customFieldDefinitionSchema.index({ schoolId: 1, entity: 1, key: 1 }, { unique: true })

export const CustomFieldDefinitionModel = model<ICustomFieldDefinition>(
  'CustomFieldDefinition',
  customFieldDefinitionSchema,
)
