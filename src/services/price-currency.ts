/**
 * Which currency a visitor sees the prices in (1 Dec 2026).
 *
 * Switzerland and Liechtenstein: francs. Europe: euros. Everywhere else:
 * dollars. Read from the browser's time zone, not from an IP lookup: it needs
 * no request and no third party, and a visitor on a VPN still sees the
 * currency of where they live. Whatever this picks is also the currency
 * checkout is asked to bill (`billing.ts`), so page and till always agree —
 * even when the guess about where someone lives is wrong.
 *
 * The amounts are never converted here. Each currency is a fixed amount set on
 * the Stripe price (`currency_options`); a currency the price has no amount in
 * is simply not offered, and the price's own currency is shown instead.
 */

/** A currency the site can show, lower case like Stripe's. */
export type DisplayCurrency = 'chf' | 'eur' | 'usd'

/** Zones outside `Europe/` whose people pay in euros (Canaries, Madeira, Azores…). */
const EURO_OUTSIDE_EUROPE = new Set([
  'Atlantic/Canary',
  'Atlantic/Madeira',
  'Atlantic/Azores',
  'Atlantic/Reykjavik',
  'Atlantic/Faroe',
  'Arctic/Longyearbyen',
  'Asia/Nicosia',
  'Asia/Famagusta',
])

/** Zones that pay in francs. */
const FRANC_ZONES = new Set(['Europe/Zurich', 'Europe/Vaduz', 'Europe/Busingen'])

/**
 * The currency for a time zone (IANA name), or `null` when there is none to
 * read — the caller then keeps the price's own currency.
 */
export function currencyForTimeZone(timeZone: string | null | undefined): DisplayCurrency | null {
  if (!timeZone) return null
  if (FRANC_ZONES.has(timeZone)) return 'chf'
  if (timeZone.startsWith('Europe/') || EURO_OUTSIDE_EUROPE.has(timeZone)) return 'eur'
  // "UTC", "Etc/…" say nothing about where someone lives.
  if (timeZone === 'UTC' || timeZone.startsWith('Etc/')) return null
  return 'usd'
}

/** This browser's currency, or `null` without a readable time zone. */
export function visitorCurrency(): DisplayCurrency | null {
  try {
    return currencyForTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone)
  } catch {
    return null
  }
}

/** The part of a plan price this needs. */
export interface LocalizablePrice {
  amount: number
  currency: string
  /** Fixed amounts per currency, minor units; may be missing from an old server. */
  options?: Record<string, number>
}

/**
 * Show every plan in `wanted` when **every** plan has a fixed amount in it,
 * otherwise in the plans' own currency. All or nothing: a monthly price in
 * dollars beside a yearly one in francs would make the "you save" line
 * compare two currencies.
 *
 * @returns the plans with `amount`/`currency` set to what the page shows, and
 *   that currency (which is also the one checkout is asked to bill).
 */
export function localizePlans<T extends LocalizablePrice>(
  plans: T[],
  wanted: DisplayCurrency | null,
): { plans: T[]; currency: string | null } {
  const own = plans[0]?.currency.toLowerCase() ?? null
  if (!wanted || plans.length === 0 || !plans.every(p => p.options?.[wanted] != null)) {
    return { plans, currency: own }
  }
  return {
    plans: plans.map(p => ({ ...p, amount: p.options?.[wanted] ?? p.amount, currency: wanted })),
    currency: wanted,
  }
}
