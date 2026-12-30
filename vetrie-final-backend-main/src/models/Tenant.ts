import { model } from 'mongoose'
import { definePlatformSchema } from './base.js'

export interface ITenantSmtp {
  enabled: boolean
  host: string
  port: number
  secure: boolean
  username: string
  /** Stored plain for nodemailer; restrict API responses */
  password: string
  fromEmail: string
  fromName?: string
}

export type InvitationDeliveryStatus = 'pending' | 'sent' | 'failed' | 'accepted'

export interface ITenant {
  id: string
  name: string
  slug: string
  domain?: string
  contactEmail: string
  contactPhone?: string
  country?: string
  countryCode?: string
  state?: string
  stateCode?: string
  city?: string
  cityId?: string
  address?: string
  pincode?: string
  primarySchoolId?: string
  primarySchoolCode?: string
  primarySchoolName?: string
  adminUserId?: string
  adminName?: string
  invitationStatus?: InvitationDeliveryStatus
  invitationSentAt?: string
  invitationError?: string
  isActive: boolean
  schoolCount: number
  isDemoSandbox?: boolean
  parentTenantId?: string
  smtp?: ITenantSmtp
  createdAt: string
  updatedAt: string
}

const smtpSchema = {
  enabled: { type: Boolean, default: false },
  host: String,
  port: { type: Number, default: 587 },
  secure: { type: Boolean, default: false },
  username: String,
  password: String,
  fromEmail: String,
  fromName: String,
}

const tenantSchema = definePlatformSchema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, index: true },
    domain: String,
    contactEmail: { type: String, required: true },
    contactPhone: String,
    country: String,
    countryCode: String,
    state: String,
    stateCode: String,
    city: String,
    cityId: String,
    address: String,
    pincode: String,
    primarySchoolId: String,
    primarySchoolCode: String,
    primarySchoolName: String,
    adminUserId: String,
    adminName: String,
    invitationStatus: { type: String, default: undefined },
    invitationSentAt: String,
    invitationError: String,
    isActive: { type: Boolean, default: true },
    schoolCount: { type: Number, default: 0 },
    isDemoSandbox: { type: Boolean, default: false, index: true },
    parentTenantId: String,
    smtp: smtpSchema,
  },
  'tenants',
)

export const TenantModel = model<ITenant>('Tenant', tenantSchema)
