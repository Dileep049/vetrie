import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface ISubscription {
  id: string
  tenantId: string
  schoolId: string
  tenantName?: string
  schoolName?: string
  planId: string
  planName?: string
  status: 'active' | 'trial' | 'expired' | 'cancelled' | 'suspended'
  billingCycle: 'monthly' | 'quarterly' | 'yearly'
  amount: number
  currency: string
  startDate: string
  endDate: string
  trialEndsAt?: string
  autoRenew: boolean
  paymentMethod?: string
  lastPaymentDate?: string
  nextBillingDate?: string
  createdAt: string
  updatedAt: string
}

const subscriptionSchema = defineSchoolScopedSchema(
  {
    tenantName: String,
    schoolName: String,
    planId: { type: String, required: true, index: true },
    planName: String,
    status: { type: String, default: 'trial', index: true },
    billingCycle: { type: String, required: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    trialEndsAt: String,
    autoRenew: { type: Boolean, default: true },
    paymentMethod: String,
    lastPaymentDate: String,
    nextBillingDate: String,
  },
  'subscriptions',
  [{ status: 1 }, { planId: 1 }],
)

export const SubscriptionModel = model<ISubscription>('Subscription', subscriptionSchema)
