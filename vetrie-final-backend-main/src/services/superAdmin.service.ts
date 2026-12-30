import { PlanModel } from '../models/Plan.js'
import { SchoolModel } from '../models/School.js'
import { SubscriptionModel } from '../models/Subscription.js'
import { TenantModel } from '../models/Tenant.js'

export const superAdminService = {
  async getStats() {
    const [tenants, schools, plans, subscriptions] = await Promise.all([
      TenantModel.countDocuments({ isDemoSandbox: { $ne: true } }),
      SchoolModel.countDocuments({ isDemoSandbox: { $ne: true } }),
      PlanModel.countDocuments({ isActive: true }),
      SubscriptionModel.countDocuments({ status: 'active' }),
    ])
    return { tenants, schools, plans, subscriptions, revenue: 0, growth: 12 }
  },
}
