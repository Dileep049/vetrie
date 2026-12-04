export const OFFER_DECLINE_REASONS = [
  'Accepted another offer',
  'Compensation not acceptable',
  'Joining date not feasible',
  'Role / responsibilities not a fit',
  'Location / relocation',
  'Personal / family reasons',
  'Other',
] as const

export type OfferDeclineReason = (typeof OFFER_DECLINE_REASONS)[number]

export function isOfferDeclineReason(value: string): value is OfferDeclineReason {
  return (OFFER_DECLINE_REASONS as readonly string[]).includes(value)
}
