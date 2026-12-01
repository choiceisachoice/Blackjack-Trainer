import { describe, it, expect } from 'vitest'
import { currencyForTimeZone, localizePlans } from './price-currency'

describe('currencyForTimeZone', () => {
  it('shows francs in Switzerland and Liechtenstein', () => {
    expect(currencyForTimeZone('Europe/Zurich')).toBe('chf')
    expect(currencyForTimeZone('Europe/Vaduz')).toBe('chf')
  })

  it('shows euros in Europe, the Canaries and Cyprus included', () => {
    expect(currencyForTimeZone('Europe/Berlin')).toBe('eur')
    expect(currencyForTimeZone('Europe/Paris')).toBe('eur')
    expect(currencyForTimeZone('Europe/Istanbul')).toBe('eur')
    expect(currencyForTimeZone('Atlantic/Canary')).toBe('eur')
    expect(currencyForTimeZone('Asia/Nicosia')).toBe('eur')
  })

  it('shows dollars everywhere else', () => {
    expect(currencyForTimeZone('America/New_York')).toBe('usd')
    expect(currencyForTimeZone('America/Los_Angeles')).toBe('usd')
    expect(currencyForTimeZone('Asia/Tokyo')).toBe('usd')
    expect(currencyForTimeZone('Australia/Sydney')).toBe('usd')
  })

  it('has no opinion without a zone that names a place', () => {
    expect(currencyForTimeZone(undefined)).toBeNull()
    expect(currencyForTimeZone('')).toBeNull()
    expect(currencyForTimeZone('UTC')).toBeNull()
    expect(currencyForTimeZone('Etc/GMT+1')).toBeNull()
  })
})

const PLANS = [
  { id: 'monthly', amount: 890, currency: 'chf', options: { chf: 890, eur: 890, usd: 999 } },
  { id: 'yearly', amount: 6900, currency: 'chf', options: { chf: 6900, eur: 6900, usd: 7900 } },
]

describe('localizePlans', () => {
  it("shows every plan in the visitor's currency at its fixed amount", () => {
    const { plans, currency } = localizePlans(PLANS, 'usd')
    expect(currency).toBe('usd')
    expect(plans.map(p => [p.id, p.amount, p.currency])).toEqual([
      ['monthly', 999, 'usd'],
      ['yearly', 7900, 'usd'],
    ])
  })

  it("keeps the price's own currency when no currency is wanted", () => {
    const { plans, currency } = localizePlans(PLANS, null)
    expect(currency).toBe('chf')
    expect(plans).toBe(PLANS)
  })

  it('keeps the own currency unless every plan has the wanted one', () => {
    // A monthly price in dollars beside a yearly one in francs would make the
    // saving line compare two currencies.
    const half = [PLANS[0], { ...PLANS[1], options: { chf: 6900 } }]
    const { plans, currency } = localizePlans(half, 'usd')
    expect(currency).toBe('chf')
    expect(plans.map(p => p.currency)).toEqual(['chf', 'chf'])
  })

  it('copes with an old server that sends no options', () => {
    const old = PLANS.map(({ options: _o, ...p }) => p)
    expect(localizePlans(old, 'eur').currency).toBe('chf')
  })

  it('has no currency for no plans', () => {
    expect(localizePlans([], 'eur')).toEqual({ plans: [], currency: null })
  })
})
