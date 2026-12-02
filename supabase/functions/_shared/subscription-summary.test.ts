import { describe, it, expect } from 'vitest'
import { summarizeSubscription, type StripeSubscriptionLike } from './subscription-summary'

function sub(over: Partial<StripeSubscriptionLike> & { interval?: string; unit?: number | null; priceCurrency?: string; quantity?: number; options?: Record<string, { unit_amount: number | null }> } = {}): StripeSubscriptionLike {
  const { interval = 'year', unit = 7900, priceCurrency = 'usd', quantity, options, ...rest } = over
  return {
    status: 'active',
    currency: 'usd',
    created: 1_700_000_000,
    items: { data: [{ quantity, price: { unit_amount: unit, currency: priceCurrency, recurring: { interval }, currency_options: options } }] },
    ...rest,
  }
}

describe('summarizeSubscription', () => {
  it('states the yearly dollar plan', () => {
    expect(summarizeSubscription([sub()])).toEqual({ plan: 'yearly', amount: 7900, currency: 'usd' })
  })

  it('states the monthly plan', () => {
    expect(summarizeSubscription([sub({ interval: 'month', unit: 999 })])).toEqual({ plan: 'monthly', amount: 999, currency: 'usd' })
  })

  it('describes an old CHF subscription in CHF, the way it is billed', () => {
    expect(summarizeSubscription([sub({ currency: 'chf', priceCurrency: 'chf', unit: 6900 })]))
      .toEqual({ plan: 'yearly', amount: 6900, currency: 'chf' })
  })

  it('takes the fixed amount for the subscription’s currency when it differs from the price’s default', () => {
    expect(summarizeSubscription([sub({ currency: 'eur', options: { eur: { unit_amount: 7400 } } })]))
      .toEqual({ plan: 'yearly', amount: 7400, currency: 'eur' })
  })

  it('says nothing rather than quote the wrong currency', () => {
    expect(summarizeSubscription([sub({ currency: 'eur' })])).toBeNull()
  })

  it('multiplies by the quantity', () => {
    expect(summarizeSubscription([sub({ quantity: 2 })])?.amount).toBe(15800)
  })

  it('ignores ended subscriptions and returns null when nothing is running', () => {
    expect(summarizeSubscription([sub({ status: 'canceled' }), sub({ status: 'incomplete_expired' })])).toBeNull()
    expect(summarizeSubscription([])).toBeNull()
  })

  it('counts past_due and trialing as running', () => {
    expect(summarizeSubscription([sub({ status: 'past_due' })])).not.toBeNull()
    expect(summarizeSubscription([sub({ status: 'trialing' })])).not.toBeNull()
  })

  it('describes the newest of several running subscriptions', () => {
    const older = sub({ created: 1, interval: 'month', unit: 999 })
    const newer = sub({ created: 2 })
    expect(summarizeSubscription([older, newer])?.plan).toBe('yearly')
  })

  it('keeps the amount but no plan name for an interval it has no words for', () => {
    expect(summarizeSubscription([sub({ interval: 'week', unit: 300 })])).toEqual({ plan: null, amount: 300, currency: 'usd' })
  })

  it('refuses a price with no flat amount', () => {
    expect(summarizeSubscription([sub({ unit: null })])).toBeNull()
  })
})
