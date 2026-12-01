/**
 * Whether the account page should offer the withdrawal button — a client-side
 * guess, not a decision.
 *
 * The browser knows the subscription's status and the end of the current paid
 * period, not when it started nor on which plan. Both are inferred: a period
 * ending more than ~31 days away is a yearly one, else a monthly one, and the
 * period started one term before its end. The button shows while that start is
 * at most {@link WITHDRAWAL_WINDOW_DAYS} days (+1 for the day of conclusion,
 * which does not count) ago.
 *
 * Errs towards showing: a renewed monthly period also looks "new", and the
 * button then appears on a contract whose withdrawal period has long ended.
 * That is the cheap mistake — the law wants the function "permanently
 * available" during the period, and the server (`withdraw-contract`) decides
 * from Stripe's real start date and tells the owner. The account page's
 * footer link opens the form regardless of this guess.
 */

/** The statutory withdrawal period, in days. */
export const WITHDRAWAL_WINDOW_DAYS = 14

const DAY_MS = 86_400_000

/** What the page shows about the contract the button withdraws from. */
export interface WithdrawalWindow {
  open: boolean
  /** The inferred plan. */
  plan: 'monthly' | 'yearly' | null
  /** The inferred start of the current period (epoch ms), or null. */
  startedAtMs: number | null
}

/** One term before `endMs`, in calendar months (UTC). */
function monthsBefore(endMs: number, months: number): number {
  const d = new Date(endMs)
  d.setUTCMonth(d.getUTCMonth() - months)
  return d.getTime()
}

/**
 * Infer the withdrawal window from what the entitlement store holds.
 *
 * @param status the Stripe subscription status (`free` without one)
 * @param periodEndMs end of the current paid period, epoch ms
 * @param nowMs the current time
 */
export function withdrawalWindow(status: string, periodEndMs: number | null, nowMs: number): WithdrawalWindow {
  const subscribed = status === 'active' || status === 'trialing' || status === 'past_due'
  if (!subscribed || !periodEndMs || periodEndMs <= nowMs) return { open: false, plan: null, startedAtMs: null }
  const plan: 'monthly' | 'yearly' = periodEndMs - nowMs > 31 * DAY_MS ? 'yearly' : 'monthly'
  const startedAtMs = monthsBefore(periodEndMs, plan === 'yearly' ? 12 : 1)
  const open = nowMs - startedAtMs <= (WITHDRAWAL_WINDOW_DAYS + 1) * DAY_MS
  return { open, plan, startedAtMs }
}
