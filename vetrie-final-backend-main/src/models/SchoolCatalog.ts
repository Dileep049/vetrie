import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'
import { CATALOG_LIST_KEYS, type CatalogLists } from '../constants/setupDefaults.js'

export interface ISchoolCatalog extends CatalogLists {
  id: string
  tenantId: string
  schoolId: string
  preset: string
  createdAt: string
  updatedAt: string
}

const catalogItem = {
  id: { type: String, required: true },
  label: { type: String, required: true },
  code: String,
  active: { type: Boolean, default: true },
  order: { type: Number, default: 0 },
  meta: { type: Schema.Types.Mixed },
}

const listFields = Object.fromEntries(
  CATALOG_LIST_KEYS.map((key) => [key, { type: [catalogItem], default: [] }]),
)

const schoolCatalogSchema = defineSchoolScopedSchema(
  {
    schoolId: { type: String },
    preset: { type: String, default: 'default' },
    ...listFields,
  },
  'school_catalogs',
)
schoolCatalogSchema.index({ schoolId: 1 }, { unique: true })

export const SchoolCatalogModel = model<ISchoolCatalog>('SchoolCatalog', schoolCatalogSchema)
