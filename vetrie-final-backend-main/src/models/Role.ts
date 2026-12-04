import { Schema, model } from 'mongoose'

export interface IRole {
  id: string
  name: string
  slug: string
  description: string
  permissions: string[]
  isSystem: boolean
  tenantId?: string
  createdAt: string
  updatedAt: string
}

const roleSchema = new Schema<IRole>(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    slug: { type: String, required: true, index: true },
    description: String,
    permissions: { type: [String], default: [] },
    isSystem: { type: Boolean, default: false },
    tenantId: { type: String, index: true },
    createdAt: String,
    updatedAt: String,
  },
  { versionKey: false },
)

export const Role = model<IRole>('Role', roleSchema)
