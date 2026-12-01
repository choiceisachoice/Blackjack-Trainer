/**
 * Turning a Stripe Price into a figure the paywall is allowed to quote.
 *
 * Every refusal below is a distinct way to bill someone the wrong amount while
 * the page looks entirely normal, and Stripe resolves all of them happily — an
 * archived price still comes back through the API, a one-off price has no
 * interval, and tiered pricing has no single amount at all. If any of those
 * reached the page the failure would be silent, which is the property that made
 * the hard-coded prices this replaced so hard to notice.
 */

/** The part of a Stripe Price this needs. Narrow on purpose, so it can be tested. */
export interface StripePriceLike {
  id: string
  active: boolean
  unit_amount: number | null
  currency: string
  recurring: { interval: string } | null
  /** `inclusive` / `exclusive` / `unspecified`; absent on old fixtures. */
  tax_behavior?: string | null
  /**
   * Fixed amounts in other currencies, on the same Price (`expand:
   * ['currency_options']`). Stripe repeats the default currency in here too.
   */
  currency_options?: Record<string, { unit_amount: number | null; tax_behavior?: string | null }> | null
}

/** One plan's price, as the client receives it. */
export interface PlanPrice {
  id: string
  /** Stripe's `unit_amount`: the currency's smallest unit (890 = CHF 8.90). */
  amount: number
  /** ISO 4217, lower case, as Stripe returns it. */
  currency: string
  interval: string
  /**
   * Every currency this plan can be charged in, at a fixed amount, default
   * included: `{ chf: 6900, eur: 6900, usd: 7900 }`. The page shows the
   * visitor's one and checkout is told to bill exactly that one, so the
   * figure on the page is the figure at the till.
   */
  options: Record<string, number>
}

/**
 * Validate and narrow a Stripe Price, or throw explaining which one and why.
 *
 * @param planId the slot this price fills (`monthly`, `yearly`) — carried into
 *   the error so a log names the misconfigured secret, not just the price.
 */
export function toPlanPrice(planId: string, price: StripePriceLike): PlanPrice {
  const where = `price ${price.id} (${planId} plan)`

  if (!price.active) throw new Error(`${where} is archived`)
  // Explicitly against null and not falsy: zero is a legitimate price, and
  // `!price.unit_amount` would reject a free plan as a misconfiguration.
  if (price.unit_amount == null) throw new Error(`${where} has no flat unit_amount`)
  if (!price.recurring) throw new Error(`${where} is not recurring`)

  return {
    id: planId,
    amount: price.unit_amount,
    currency: price.currency,
    // Read from the price, never inferred from `planId`. The slot is our label;
    // what it bills is Stripe's, and the two can disagree after a re-point.
    interval: price.recurring.interval,
    options: fixedAmounts(price),
  }
}

/**
 * The currencies a price bills at a fixed amount, in minor units.
 *
 * The default currency always; another one only with a flat amount and —
 * when the price states a tax behaviour — the same one. Stripe only localizes
 * a session with Stripe Tax when the option carries the tax behaviour, and a
 * mismatch (69 € incl. tax vs. 69 € plus tax) would put one number on the
 * page and another at the till. An option that fails is left out, so the page
 * shows the default currency instead of a figure checkout would not honour.
 */
export function fixedAmounts(price: StripePriceLike): Record<string, number> {
  const out: Record<string, number> = {}
  if (price.unit_amount != null) out[price.currency.toLowerCase()] = price.unit_amount
  const taxed = price.tax_behavior === 'inclusive' || price.tax_behavior === 'exclusive'
  for (const [code, option] of Object.entries(price.currency_options ?? {})) {
    const c = code.toLowerCase()
    if (c in out) continue
    if (option.unit_amount == null) continue
    if (taxed && option.tax_behavior !== price.tax_behavior) continue
    out[c] = option.unit_amount
  }
  return out
}

/** Currencies a checkout may be asked for. Anything else is ignored. */
export const CHECKOUT_CURRENCIES = ['chf', 'eur', 'usd'] as const

/**
 * Which currency to bill this checkout in, or `null` to let Stripe decide.
 *
 * Never the price's own currency: forcing that would switch Adaptive Pricing
 * off and bill an American in francs. Only a currency with its own fixed
 * amount (`currency_options`) is forced.
 *
 * `requested` is what the page showed the visitor (allowlisted). It is used
 * only when the price has a fixed amount in it. A returning customer who
 * already paid in some currency keeps it when the price supports it: a Stripe
 * customer is billed in one currency, and a second subscription in another
 * is the kind of thing Stripe may refuse at the till.
 */
export function checkoutCurrency(
  requested: unknown,
  price: StripePriceLike,
  customerCurrency?: string | null,
): string | null {
  const amounts = fixedAmounts(price)
  const own = price.currency.toLowerCase()
  const fixed = (c: string | undefined) => (c && c !== own && c in amounts ? c : null)
  const kept = customerCurrency?.toLowerCase()
  if (kept && kept in amounts) return fixed(kept)
  if (typeof requested !== 'string') return null
  const c = requested.toLowerCase()
  if (!(CHECKOUT_CURRENCIES as readonly string[]).includes(c)) return null
  return fixed(c)
}
