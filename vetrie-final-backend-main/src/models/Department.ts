import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IDepartment {
  id: string
  tenantId: string
  schoolId: string
  name: string
  hodId?: string
  active: boolean
  createdAt: string
  updatedAt: string
}

const departmentSchema = defineSchoolScopedSchema(
  {
    name: { type: String, required: true },
    hodId: String,
    active: { type: Boolean, default: true },
  },
  'departments',
)

export const DepartmentModel = model<IDepartment>('Department', departmentSchema)
