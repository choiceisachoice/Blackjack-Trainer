import { requireSupabase, isSupabaseConfigured } from './client'
import type { PlanId } from '../pro-features'
import { localizePlans, visitorCurrency } from '../price-currency'

/**
 * What one plan costs, as Stripe states it.
 *
 * `amount` is in the currency's smallest unit — Stripe's own `unit_amount`,
 * carried through unrounded and unconverted. Every conversion is a chance to be
 * wrong about a number a customer is charged, so the only one happens at the
 * point of display, in `formatMoney`.
 */
export interface PlanPrice {
  id: PlanId
  amount: number
  /** ISO 4217, lower case, as Stripe returns it. */
  currency: string
  interval: string
  /** Fixed amounts per currency (minor units), default included; see `price-currency.ts`. */
  options?: Record<string, number>
  /**
   * Roughly what this costs in the visitor's own currency, from the ECB's
   * daily rate — shown as "≈ $82 · exact amount at checkout" under the real
   * price. Stripe's Adaptive Pricing converts at the till with its own rate
   * and fee, so this is a hint, never a promise. Absent for a visitor who
   * already sees their own currency, or without rates.
   */
  approx?: { amount: number; currency: string }
}

/**
 * The currency the page last showed the prices in, or `null` before they
 * loaded. Checkout is asked to bill exactly this one (`billing.ts`), so the
 * figure the visitor read is the figure at the till.
 */
let shownCurrency: string | null = null

/** The currency the prices are shown in; `null` until they have loaded. */
export function shownPriceCurrency(): string | null {
  return shownCurrency
}

/**
 * Ask the server what the plans cost.
 *
 * Not "fetch the prices we know about" — the client has no prices to know. The
 * price ids are server-side (they are also what checkout bills against), and
 * this is the only way the page learns a number it is allowed to show.
 *
 * Throws rather than returning a fallback. There is no honest fallback for a
 * price: an amount we cannot confirm is exactly the thing that put CHF 8.90 on
 * the page while the card was charged 7.90.
 */
export async function fetchPlanPrices(): Promise<PlanPrice[]> {
  if (!isSupabaseConfigured) throw new Error('Prices are unavailable in this environment.')

  const { data, error } = await requireSupabase().functions.invoke('get-plan-prices', {
    body: {},
  })
  if (error) throw error

  const answer = data as { plans?: PlanPrice[]; rates?: Record<string, number> } | null
  const plans = answer?.plans
  if (!Array.isArray(plans) || plans.length === 0) throw new Error('No prices returned.')
  // The visitor's currency (francs, euros, dollars) where Stripe has a fixed
  // amount for it; otherwise the price's own.
  const visitor = visitorCurrency()
  const local = localizePlans(plans, visitor)
  shownCurrency = local.currency
  return withApprox(local.plans, local.currency, visitor, answer?.rates)
}

/**
 * Add the "≈" amount in the visitor's currency when the page shows another
 * one and a rate for it came with the prices. Pure; exported for tests.
 */
export function withApprox(
  plans: PlanPrice[],
  shown: string | null,
  visitor: string | null,
  rates: Record<string, number> | undefined,
): PlanPrice[] {
  const rate = visitor ? rates?.[visitor] : undefined
  if (!visitor || visitor === shown || typeof rate !== 'number' || !(rate > 0)) return plans
  return plans.map(p => ({ ...p, approx: { amount: Math.round(p.amount * rate), currency: visitor } }))
}
