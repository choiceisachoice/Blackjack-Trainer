/**
 * What the account page may say about a customer's own subscription: which
 * plan, and what it costs per period.
 *
 * Read from Stripe on every visit rather than stored on the profile, so it is
 * right for every subscriber, including the ones still on the archived CHF
 * prices (69 / 8.90) — a stored copy would have needed a migration and a
 * backfill and could still drift from what Stripe bills.
 *
 * The amount is the price of the subscription's item in the subscription's
 * own currency, times its quantity. A coupon is not subtracted: none is in use,
 * and the portal (one click away) shows the exact next invoice if one ever is.
 */

/** Statuses for which there is a running contract worth describing. */
const LIVE = ['active', 'trialing', 'past_due']

/** The part of a Stripe Subscription this needs. */
export interface StripeSubscriptionLike {
  status: string
  currency: string
  created: number
  items: {
    data: Array<{
      quantity?: number | null
      price: {
        unit_amount: number | null
        currency: string
        recurring: { interval: string } | null
        currency_options?: Record<string, { unit_amount: number | null }> | null
      }
    }>
  }
}

/** One subscription, as the client receives it. */
export interface SubscriptionSummary {
  /** `monthly` / `yearly`, or null for an interval the page has no words for. */
  plan: 'monthly' | 'yearly' | null
  /** Smallest currency unit (7900 = $79.00). */
  amount: number
  /** ISO 4217, lower case. */
  currency: string
}

/**
 * Describe the customer's running subscription, or null when there is none
 * (or none that can be stated as one flat amount).
 *
 * With several live ones — which checkout refuses to create, but Stripe does
 * not forbid — the newest is described.
 */
export function summarizeSubscription(subs: StripeSubscriptionLike[]): SubscriptionSummary | null {
  const sub = subs
    .filter(s => LIVE.includes(s.status))
    .sort((a, b) => b.created - a.created)[0]
  const item = sub?.items.data[0]
  if (!sub || !item) return null

  const currency = sub.currency.toLowerCase()
  const unit = item.price.currency.toLowerCase() === currency
    ? item.price.unit_amount
    : item.price.currency_options?.[currency]?.unit_amount ?? null
  if (unit == null) return null

  const interval = item.price.recurring?.interval
  const plan = interval === 'month' ? 'monthly' : interval === 'year' ? 'yearly' : null
  return { plan, amount: unit * (item.quantity ?? 1), currency }
}
