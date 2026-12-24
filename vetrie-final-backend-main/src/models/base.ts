import {
  Schema,
  model,
  type Model,
  type Document,
  type SchemaDefinition,
  type IndexDirection,
  type IndexOptions,
} from 'mongoose'

export interface BaseEntity {
  id: string
  tenantId?: string
  schoolId?: string
  createdAt: string
  updatedAt: string
}

export type EntityDocument = BaseEntity & Document

/** Shared field definitions for explicit schemas */
export const idField = {
  id: { type: String, required: true },
} as const

export const schoolScopeFields = {
  tenantId: { type: String, index: true },
  schoolId: { type: String, index: true },
} as const

export const tenantScopeFields = {
  tenantId: { type: String },
} as const

export const timestampFields = {
  createdAt: { type: String, required: true },
  updatedAt: { type: String, required: true },
} as const

export const defaultSchemaOptions = {
  versionKey: false as const,
}

function indexKeySignature(fields: Record<string, IndexDirection>): string {
  return JSON.stringify(Object.entries(fields))
}

/**
 * Registers an index only when the exact key specification is not already defined
 * (via field-level `index`/`unique` or a prior `schema.index()` call).
 */
export function ensureSchemaIndex(
  schema: Schema,
  fields: Record<string, IndexDirection>,
  options?: IndexOptions,
): void {
  const targetSig = indexKeySignature(fields)
  const exists = schema
    .indexes()
    .some(([existingFields]) => indexKeySignature(existingFields as Record<string, IndexDirection>) === targetSig)
  if (!exists) {
    schema.index(fields, options)
  }
}

export function applyIdIndex(schema: Schema): void {
  ensureSchemaIndex(schema, { id: 1 }, { unique: true })
}

export function applySchoolScopeIndexes(schema: Schema): void {
  applyIdIndex(schema)
  ensureSchemaIndex(schema, { tenantId: 1, schoolId: 1 })
}

export function applyTenantScopeIndexes(schema: Schema): void {
  applyIdIndex(schema)
  ensureSchemaIndex(schema, { tenantId: 1 })
}

export function defineSchoolScopedSchema(
  fields: SchemaDefinition,
  collection: string,
  extraIndexes: Record<string, 1 | -1>[] = [],
): Schema {
  const schema = new Schema(
    {
      ...idField,
      ...schoolScopeFields,
      ...timestampFields,
      ...fields,
    },
    { ...defaultSchemaOptions, collection },
  )
  applySchoolScopeIndexes(schema)
  for (const idx of extraIndexes) {
    ensureSchemaIndex(schema, idx)
  }
  return schema
}

export function defineTenantScopedSchema(
  fields: SchemaDefinition,
  collection: string,
  extraIndexes: Record<string, 1 | -1>[] = [],
): Schema {
  const schema = new Schema(
    {
      ...idField,
      ...tenantScopeFields,
      ...timestampFields,
      ...fields,
    },
    { ...defaultSchemaOptions, collection },
  )
  applyTenantScopeIndexes(schema)
  for (const idx of extraIndexes) {
    ensureSchemaIndex(schema, idx)
  }
  return schema
}

export function definePlatformSchema(
  fields: SchemaDefinition,
  collection: string,
  extraIndexes: Record<string, 1 | -1>[] = [],
): Schema {
  const schema = new Schema(
    {
      ...idField,
      ...timestampFields,
      ...fields,
    },
    { ...defaultSchemaOptions, collection },
  )
  applyIdIndex(schema)
  for (const idx of extraIndexes) {
    ensureSchemaIndex(schema, idx)
  }
  return schema
}

const now = () => new Date().toISOString()

export function withTimestamps<T extends Record<string, unknown>>(data: T, existing?: BaseEntity): T & BaseEntity {
  const ts = now()
  return {
    ...data,
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  } as T & BaseEntity
}

/** @deprecated Use explicit model files in models/*.ts */
export function createEntityModel<T extends BaseEntity>(
  collectionName: string,
  extraIndexes: Record<string, 1 | -1>[] = [],
): Model<T & Document> {
  const schema = new Schema<T & Document>(
    {},
    {
      collection: collectionName,
      strict: false,
      versionKey: false,
    },
  )
  applySchoolScopeIndexes(schema)
  for (const idx of extraIndexes) {
    ensureSchemaIndex(schema, idx)
  }
  return model<T & Document>(collectionName, schema)
}
