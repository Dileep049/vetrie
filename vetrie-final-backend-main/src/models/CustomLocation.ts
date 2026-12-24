import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export type CustomLocationType = 'country' | 'state' | 'city'
export type CustomLocationScope = 'organization' | 'global'
export type CustomLocationApprovalStatus =
  | 'org_active'
  | 'pending_global'
  | 'approved'
  | 'rejected'

export interface ICustomLocation {
  id: string
  tenantId: string
  schoolId: string
  type: CustomLocationType
  name: string
  normalizedName: string
  code?: string
  countryCode?: string
  countryName?: string
  stateCode?: string
  stateName?: string
  scope: CustomLocationScope
  approvalStatus: CustomLocationApprovalStatus
  createdBy?: string
  approvedBy?: string
  approvedAt?: string
  createdAt: string
  updatedAt: string
}

const customLocationSchema = defineSchoolScopedSchema(
  {
    type: { type: String, enum: ['country', 'state', 'city'], required: true, index: true },
    name: { type: String, required: true },
    normalizedName: { type: String, required: true, index: true },
    code: String,
    countryCode: { type: String, index: true },
    countryName: String,
    stateCode: { type: String, index: true },
    stateName: String,
    scope: {
      type: String,
      enum: ['organization', 'global'],
      default: 'organization',
      index: true,
    },
    approvalStatus: {
      type: String,
      enum: ['org_active', 'pending_global', 'approved', 'rejected'],
      default: 'org_active',
      index: true,
    },
    createdBy: String,
    approvedBy: String,
    approvedAt: String,
  },
  'custom_locations',
  [{ schoolId: 1, type: 1, countryCode: 1, stateCode: 1, normalizedName: 1 }],
)

export const CustomLocationModel = model<ICustomLocation>('CustomLocation', customLocationSchema)
