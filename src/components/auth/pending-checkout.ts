import type { BillingPlan } from '../../services/supabase/billing'

/**
 * The key `setPendingCheckout` in `services/supabase/billing.ts` writes.
 * Read here without consuming it — the purchase still has to resume after
 * sign-up, which is `consumePendingCheckout`'s job. The test writes it with
 * `setPendingCheckout` itself, so the two cannot drift apart unnoticed.
 */
const PENDING_CHECKOUT_KEY = 'bjt_pending_checkout'
/** When it was stored, and how long it counts: the same rule as `consumePendingCheckout`. */
const PENDING_CHECKOUT_AT_KEY = 'bjt_pending_checkout_at'
const PENDING_CHECKOUT_TTL_MS = 60 * 60 * 1000

/**
 * The plan a signed-out visitor chose before arriving at `/login`, if any.
 *
 * Null once the choice is over an hour old: the sign-in page must not say a
 * plan is waiting when no checkout will follow.
 *
 * @returns `'monthly'`, `'yearly'`, or null when nothing is pending or storage is unavailable
 */
export function peekPendingCheckout(): BillingPlan | null {
  try {
    const v = localStorage.getItem(PENDING_CHECKOUT_KEY)
    const at = localStorage.getItem(PENDING_CHECKOUT_AT_KEY)
    const age = at === null ? NaN : Date.now() - Number(at)
    return (v === 'monthly' || v === 'yearly') && age >= 0 && age <= PENDING_CHECKOUT_TTL_MS ? v : null
  } catch {
    return null
  }
}
