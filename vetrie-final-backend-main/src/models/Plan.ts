import { model } from 'mongoose'
import { definePlatformSchema } from './base.js'

export interface IPlan {
  id: string
  name: string
  slug: string
  tier: 'starter' | 'professional' | 'enterprise' | 'custom'
  description: string
  price: number
  billingCycle: 'monthly' | 'quarterly' | 'yearly'
  currency: string
  maxStudents: number
  maxStaff: number
  maxStorage: number
  features: string[]
  isActive: boolean
  isPopular?: boolean
  createdAt: string
  updatedAt: string
}

const planSchema = definePlatformSchema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, index: true },
    tier: { type: String, required: true },
    description: { type: String, required: true },
    price: { type: Number, required: true },
    billingCycle: { type: String, required: true },
    currency: { type: String, default: 'INR' },
    maxStudents: { type: Number, required: true },
    maxStaff: { type: Number, required: true },
    maxStorage: { type: Number, required: true },
    features: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
    isPopular: Boolean,
  },
  'plans',
  [{ tier: 1 }],
)

export const PlanModel = model<IPlan>('Plan', planSchema)
