import { describe, it, expect, afterEach } from 'vitest'
import { setLocale } from '../../i18n'
import { axisDollars, introDollars, trackerDollars, trackerHours, trackerPercent } from './tracker-format'

afterEach(async () => { await setLocale('en') })

/** Intl separates with no-break spaces; the assertions read with plain ones. */
const plain = (s: string) => s.replace(/\s/g, ' ')

describe('tracker formats', () => {
  it('formats dollars with a sign only when asked', () => {
    expect(introDollars(1200)).toBe('$1,200')
    expect(introDollars(1200, true)).toBe('+$1,200')
    expect(introDollars(-35, true)).toBe('−$35')
    expect(introDollars(0, true)).toBe('$0')
  })

  it('gives every axis tick its own label, even on a small bankroll', () => {
    const ticks = [1100, 1650, 2200].map(axisDollars)
    expect(new Set(ticks).size).toBe(3)
    expect(axisDollars(12000)).toBe('$12K')
  })

  it('puts the minus of a loss in front of the dollar sign, cents included', () => {
    // It read "$-58.95".
    expect(trackerDollars(-58.95, { digits: 2 })).toBe('−$58.95')
    expect(trackerDollars(47.5, { digits: 2, signed: true })).toBe('+$47.50')
    expect(trackerDollars(-0.001, { digits: 2 })).toBe('$0.00')
  })

  it('writes figures the way the language does', async () => {
    await setLocale('de')
    expect(trackerDollars(-58.95, { digits: 2 })).toBe('−$58,95')
    expect(trackerDollars(3880)).toBe('$3.880')
    expect(trackerHours(9.5)).toBe('9,5')
    expect(trackerHours(19)).toBe('19')
    expect(plain(trackerPercent(-0.224, { digits: 1, signed: true }))).toBe('−22,4 %')
    expect(plain(trackerPercent(0.33))).toBe('33 %')
    // German has no short form for thousands: grouped, not "$1500".
    expect(axisDollars(1500)).toBe('$1.500')
    await setLocale('tr')
    expect(trackerPercent(0.6)).toBe('%60')
  })

  it('signs a return, and leaves a zero bare', () => {
    expect(trackerPercent(0.11, { digits: 1, signed: true })).toBe('+11.0%')
    expect(trackerPercent(0, { digits: 1, signed: true })).toBe('0.0%')
    expect(trackerPercent(0.67)).toBe('67%')
    expect(trackerHours(9.5)).toBe('9.5')
  })
})
