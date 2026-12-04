import { SubscriptionModel } from '../models/Subscription.js'
import { createEntityService } from './base/entity.service.js'

export const subscriptionService = createEntityService({
  model: SubscriptionModel,
  resource: 'subscriptions',
  searchKeys: ["schoolName","planName"],
  requireTenant: false,
})
