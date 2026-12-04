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

export interface ITenant {
  id: string
  name: string
  slug: string
  domain?: string
  contactEmail: string
  contactPhone?: string
  isActive: boolean
  schoolCount: number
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
    isActive: { type: Boolean, default: true },
    schoolCount: { type: Number, default: 0 },
    smtp: smtpSchema,
  },
  'tenants',
  [{ slug: 1 }],
)

export const TenantModel = model<ITenant>('Tenant', tenantSchema)
