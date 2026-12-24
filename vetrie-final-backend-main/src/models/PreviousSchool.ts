import { model, Schema } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IPreviousSchoolCampus {
  id: string
  name: string
  locality?: string
  city?: string
}

export type PreviousSchoolVerificationStatus =
  | 'verified'
  | 'pending_verification'
  | 'rejected'

export interface IPreviousSchool {
  id: string
  tenantId: string
  schoolId: string
  name: string
  normalizedName: string
  country: string
  countryCode?: string
  state?: string
  stateCode?: string
  city: string
  cityId?: string
  locality?: string
  board?: string
  boards: string[]
  campuses: IPreviousSchoolCampus[]
  scope: 'organization' | 'global'
  verificationStatus: PreviousSchoolVerificationStatus
  isVerified: boolean
  source: 'directory' | 'admin' | 'user_submitted'
  createdBy?: string
  verifiedBy?: string
  verifiedAt?: string
  createdAt: string
  updatedAt: string
}

const campusSchema = new Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    locality: String,
    city: String,
  },
  { _id: false },
)

const previousSchoolSchema = defineSchoolScopedSchema(
  {
    name: { type: String, required: true, index: true },
    normalizedName: { type: String, required: true, index: true },
    country: { type: String, required: true, index: true },
    countryCode: { type: String, index: true },
    state: { type: String, index: true },
    stateCode: { type: String, index: true },
    city: { type: String, required: true, index: true },
    cityId: String,
    locality: String,
    board: String,
    boards: { type: [String], default: [] },
    campuses: { type: [campusSchema], default: [] },
    scope: {
      type: String,
      enum: ['organization', 'global'],
      default: 'organization',
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: ['verified', 'pending_verification', 'rejected'],
      default: 'pending_verification',
      index: true,
    },
    isVerified: { type: Boolean, default: false, index: true },
    source: {
      type: String,
      enum: ['directory', 'admin', 'user_submitted'],
      default: 'admin',
    },
    createdBy: String,
    verifiedBy: String,
    verifiedAt: String,
  },
  'previous_schools',
  [{ schoolId: 1, countryCode: 1, stateCode: 1, city: 1, normalizedName: 1 }],
)

export const PreviousSchoolModel = model<IPreviousSchool>('PreviousSchool', previousSchoolSchema)
