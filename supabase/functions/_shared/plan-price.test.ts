import { describe, it, expect } from 'vitest'
import { toPlanPrice, fixedAmounts, checkoutCurrency } from './plan-price'

/**
 * Turning a Stripe Price into something a paywall may quote.
 *
 * Each rejection below is a distinct way to bill the wrong amount while the
 * page looks perfectly normal, and none of them announces itself: Stripe
 * resolves all of these prices happily.
 */
const USABLE = {
  id: 'price_1',
  active: true,
  unit_amount: 890,
  currency: 'chf',
  recurring: { interval: 'month' },
}

describe('toPlanPrice', () => {
  it('carries the amount through in minor units, unrounded and unconverted', () => {
    // Every conversion is a chance to be wrong about a number someone is
    // charged, so the only one happens at the point of display.
    expect(toPlanPrice('monthly', USABLE)).toEqual({
      id: 'monthly',
      amount: 890,
      currency: 'chf',
      interval: 'month',
      options: { chf: 890 },
    })
  })

  it('takes the interval from the price rather than from the plan name', () => {
    // "yearly" is our label for a slot. What it actually bills is Stripe's
    // business, and the two can disagree after a price is re-pointed.
    const monthlyPriceInTheYearlySlot = { ...USABLE, recurring: { interval: 'month' } }
    expect(toPlanPrice('yearly', monthlyPriceInTheYearlySlot).interval).toBe('month')
  })

  it('refuses an archived price', () => {
    // Archiving is how a superseded price is retired — Stripe has no delete for
    // prices that have been used. It still resolves through the API, so a
    // secret left pointing at one would quietly sell last season's price.
    expect(() => toPlanPrice('monthly', { ...USABLE, active: false })).toThrow(/archived/)
  })

  it('refuses a price with no flat amount', () => {
    // Tiered and metered prices have `unit_amount: null`. There is no single
    // figure to put on a card, and rendering `null` would read as free.
    expect(() => toPlanPrice('monthly', { ...USABLE, unit_amount: null })).toThrow(/unit_amount/)
  })

  it('refuses a one-off price where a subscription is being sold', () => {
    // The page sells a subscription. A non-recurring price charges once and
    // leaves the customer entitled forever, or not at all — depending on
    // whichever of the two systems is asked.
    expect(() => toPlanPrice('monthly', { ...USABLE, recurring: null })).toThrow(/not recurring/)
  })

  it('names the price and the plan in every refusal, so the log identifies the misconfiguration', () => {
    expect(() => toPlanPrice('yearly', { ...USABLE, active: false })).toThrow(/price_1/)
    expect(() => toPlanPrice('yearly', { ...USABLE, active: false })).toThrow(/yearly/)
  })

  it('accepts zero, because a free plan is a configuration and not a mistake', () => {
    // Distinct from `null`. Zero is a decision someone made; null means the
    // price cannot be expressed as one number.
    expect(toPlanPrice('monthly', { ...USABLE, unit_amount: 0 }).amount).toBe(0)
  })
})

const MULTI = {
  ...USABLE,
  unit_amount: 6900,
  recurring: { interval: 'year' },
  tax_behavior: 'inclusive',
  currency_options: {
    chf: { unit_amount: 6900, tax_behavior: 'inclusive' },
    eur: { unit_amount: 6900, tax_behavior: 'inclusive' },
    usd: { unit_amount: 7900, tax_behavior: 'inclusive' },
  },
}

describe('fixedAmounts', () => {
  it('lists the default currency and every fixed option', () => {
    expect(fixedAmounts(MULTI)).toEqual({ chf: 6900, eur: 6900, usd: 7900 })
  })

  it('is just the default currency for a price without options', () => {
    expect(fixedAmounts(USABLE)).toEqual({ chf: 890 })
  })

  it('leaves out an option whose tax behaviour differs from the price', () => {
    // Stripe would not localize to it with Stripe Tax on, so the page must not
    // show it either: one number on the page, another at the till.
    const price = { ...MULTI, currency_options: { ...MULTI.currency_options, usd: { unit_amount: 7900, tax_behavior: 'unspecified' } } }
    expect(fixedAmounts(price)).toEqual({ chf: 6900, eur: 6900 })
  })

  it('leaves out an option without a flat amount', () => {
    const price = { ...MULTI, currency_options: { eur: { unit_amount: null, tax_behavior: 'inclusive' } } }
    expect(fixedAmounts(price)).toEqual({ chf: 6900 })
  })

  it('never lets an option overwrite the default amount', () => {
    const price = { ...MULTI, currency_options: { chf: { unit_amount: 1, tax_behavior: 'inclusive' } } }
    expect(fixedAmounts(price)).toEqual({ chf: 6900 })
  })
})

describe('checkoutCurrency', () => {
  it('bills the currency the page showed when the price has it', () => {
    expect(checkoutCurrency('usd', MULTI)).toBe('usd')
    expect(checkoutCurrency('EUR', MULTI)).toBe('eur')
  })

  it("never forces the price's own currency, so Adaptive Pricing stays on", () => {
    // Forcing CHF would switch Adaptive Pricing off and bill an American in
    // francs — the page sends 'chf' whenever it shows francs.
    expect(checkoutCurrency('chf', MULTI)).toBeNull()
    expect(checkoutCurrency('chf', USABLE)).toBeNull()
    expect(checkoutCurrency('usd', MULTI, 'chf')).toBeNull()
  })

  it('lets Stripe decide when the price has no fixed amount in it', () => {
    expect(checkoutCurrency('usd', USABLE)).toBeNull()
  })

  it('ignores anything outside the allowlist or not a string', () => {
    expect(checkoutCurrency('gbp', { ...MULTI, currency_options: { ...MULTI.currency_options, gbp: { unit_amount: 6000, tax_behavior: 'inclusive' } } })).toBeNull()
    expect(checkoutCurrency(42, MULTI)).toBeNull()
    expect(checkoutCurrency(undefined, MULTI)).toBeNull()
  })

  it("keeps a returning customer's currency when the price supports it", () => {
    expect(checkoutCurrency('usd', MULTI, 'eur')).toBe('eur')
    expect(checkoutCurrency('usd', MULTI, 'jpy')).toBe('usd')
  })
})
