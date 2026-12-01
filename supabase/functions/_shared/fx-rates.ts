/**
 * Daily exchange rates, for the "≈ $82" hint under a price (1 Dec 2026).
 *
 * The source is the European Central Bank's public reference rates
 * (eurofxref-daily.xml, updated once a working day around 16:00 CET),
 * fetched by `get-plan-prices` on the server — no visitor data goes anywhere.
 * The hint is an approximation by design: Stripe's Adaptive Pricing converts
 * at checkout with its own rate plus a small fee, so the page says "≈" and
 * "exact amount at checkout", never a figure it cannot guarantee.
 */

/** ECB reference rates: units of each currency per 1 EUR, lower-case codes. */
export type EuroRates = Record<string, number>

/**
 * Read the ECB daily XML. Pulls every `currency='XXX' rate='n.nnnn'` pair;
 * anything malformed is skipped. EUR itself is added as 1.
 */
export function parseEcbRates(xml: string): EuroRates {
  const rates: EuroRates = { eur: 1 }
  const re = /currency=['"]([A-Z]{3})['"]\s+rate=['"]([0-9.]+)['"]/g
  for (const m of xml.matchAll(re)) {
    const value = Number(m[2])
    if (Number.isFinite(value) && value > 0) rates[m[1].toLowerCase()] = value
  }
  return rates
}

/** Currencies the page may show a hint in. */
export const HINT_CURRENCIES = ['chf', 'eur', 'usd'] as const

/**
 * How many units of each hint currency one unit of `base` buys, or `null`
 * when the rates do not cover `base`. The base itself is left out — nobody
 * needs "≈ CHF 69" under "CHF 69".
 */
export function ratesFrom(base: string, euroRates: EuroRates): Record<string, number> | null {
  const b = euroRates[base.toLowerCase()]
  if (!b) return null
  const out: Record<string, number> = {}
  for (const c of HINT_CURRENCIES) {
    if (c === base.toLowerCase()) continue
    const r = euroRates[c]
    if (r) out[c] = r / b
  }
  return Object.keys(out).length ? out : null
}
