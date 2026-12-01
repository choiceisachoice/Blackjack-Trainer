import { describe, it, expect } from 'vitest'
import {
  WITHDRAWAL_LOCALES, contractLine, daysUsed, formatUtcIso, isWithinWithdrawalPeriod, normalizeLocale,
  ownerEmail, parseWithdrawalInput, planFromInterval, receiptEmail, refundMinor, termDays,
  withdrawalDeadline, type WithdrawalRecord,
} from './withdrawal'

/**
 * The withdrawal rules. Each of these decides money or a legal deadline, so
 * each has a case that fails if the rule is loosened or tightened.
 */

const at = (iso: string) => Date.parse(iso)

describe('the 14-day period', () => {
  // Concluded 28 Nov 2026, 10:00 Zurich (09:00 UTC). The day of conclusion
  // does not count; the period ends at the end of 12 Dec 2026.
  const concluded = at('2026-11-28T09:00:00Z')

  it('is open on the 14th day after conclusion, late in the evening in Zurich', () => {
    expect(isWithinWithdrawalPeriod(concluded, at('2026-12-12T22:30:00Z'))).toBe(true)
  })

  it('is open until midnight in the latest EU/EEA time zone, never closing early for anyone', () => {
    // 23:30 in Lisbon/Azores (UTC+0 / UTC−1) on the 12th is still the 12th there.
    expect(isWithinWithdrawalPeriod(concluded, at('2026-12-13T00:30:00Z'))).toBe(true)
    // French Guiana (UTC−3), Guadeloupe (UTC−4): still the 12th until 04:00 UTC.
    expect(isWithinWithdrawalPeriod(concluded, at('2026-12-13T03:59:00Z'))).toBe(true)
  })

  it('is closed once the 12th has ended everywhere in the EU/EEA', () => {
    expect(isWithinWithdrawalPeriod(concluded, at('2026-12-13T04:00:00Z'))).toBe(false)
    expect(isWithinWithdrawalPeriod(concluded, at('2026-12-20T12:00:00Z'))).toBe(false)
  })

  it('in a single zone, ends exactly at local midnight after the 14th day', () => {
    expect(new Date(withdrawalDeadline(concluded, ['Europe/Berlin'])).toISOString()).toBe('2026-12-12T23:00:00.000Z')
    // Summer time: concluded 1 Jul 2026 in Berlin → ends 15 Jul 24:00 CEST = 22:00 UTC.
    expect(new Date(withdrawalDeadline(at('2026-07-01T08:00:00Z'), ['Europe/Berlin'])).toISOString()).toBe('2026-07-15T22:00:00.000Z')
  })

  it('takes the conclusion date where it was already the next day', () => {
    // 23:30 UTC on the 27th is the 28th in Berlin — the later of the two dates wins.
    const deadline = withdrawalDeadline(at('2026-11-27T23:30:00Z'), ['Europe/Lisbon', 'Europe/Berlin'])
    expect(new Date(deadline).toISOString()).toBe('2026-12-12T23:00:00.000Z')
  })

  it('does not count a "receipt" before the contract existed', () => {
    expect(isWithinWithdrawalPeriod(concluded, concluded - 1)).toBe(false)
  })
})

describe('days used and the term', () => {
  it('counts every started day', () => {
    const start = at('2026-11-28T09:00:00Z')
    expect(daysUsed(start, start)).toBe(0)
    expect(daysUsed(start, start + 1)).toBe(1)
    expect(daysUsed(start, at('2026-12-11T08:59:00Z'))).toBe(13)
    expect(daysUsed(start, at('2026-12-11T09:01:00Z'))).toBe(14)
    expect(daysUsed(start, start - 5000)).toBe(0)
  })

  it('measures a year as 365 or 366 days and a month as 28–31', () => {
    expect(termDays(at('2026-11-28T09:00:00Z'), at('2027-11-28T09:00:00Z'))).toBe(365)
    expect(termDays(at('2027-11-28T09:00:00Z'), at('2028-11-28T09:00:00Z'))).toBe(366)
    expect(termDays(at('2027-02-01T09:00:00Z'), at('2027-03-01T09:00:00Z'))).toBe(28)
    expect(termDays(at('2026-12-01T09:00:00Z'), at('2027-01-01T09:00:00Z'))).toBe(31)
  })
})

describe('the refund', () => {
  it('is the worked example: yearly 69 CHF, 13 days used → 66.54 CHF', () => {
    expect(refundMinor(6900, 13, 365, true)).toBe(6654)
  })

  it('monthly 8.90 CHF, 5 of 30 days used → 7.42 CHF', () => {
    // 890 × 25/30 = 741.67 → 742
    expect(refundMinor(890, 5, 30, true)).toBe(742)
  })

  it('is the full amount when the customer did not request an immediate start', () => {
    expect(refundMinor(6900, 13, 365, false)).toBe(6900)
  })

  it('is the full amount on the day of purchase', () => {
    expect(refundMinor(6900, 0, 365, true)).toBe(6900)
  })

  it('never goes below zero nor above what was paid', () => {
    expect(refundMinor(890, 45, 30, true)).toBe(0)
    expect(refundMinor(890, -3, 30, true)).toBe(890)
    expect(refundMinor(0, 3, 30, true)).toBe(0)
    expect(refundMinor(Number.NaN, 3, 30, true)).toBe(0)
  })
})

describe('the request body', () => {
  it('accepts a name, an e-mail and a locale, trimmed', () => {
    expect(parseWithdrawalInput({ name: '  Anna   Muster ', email: ' anna@example.ch ', locale: 'de' }))
      .toEqual({ name: 'Anna Muster', email: 'anna@example.ch', locale: 'de' })
  })

  it('falls back to English for an unknown or missing locale', () => {
    expect(parseWithdrawalInput({ name: 'A', email: 'a@b.ch', locale: 'xx' })).toMatchObject({ locale: 'en' })
    expect(parseWithdrawalInput({ name: 'A', email: 'a@b.ch' })).toMatchObject({ locale: 'en' })
    expect(WITHDRAWAL_LOCALES.map(normalizeLocale)).toEqual([...WITHDRAWAL_LOCALES])
  })

  it('refuses an empty or overlong name', () => {
    expect(parseWithdrawalInput({ name: '   ', email: 'a@b.ch' })).toEqual({ error: 'invalid_name' })
    expect(parseWithdrawalInput({ name: 'x'.repeat(121), email: 'a@b.ch' })).toEqual({ error: 'invalid_name' })
    expect(parseWithdrawalInput(null)).toEqual({ error: 'invalid_name' })
  })

  it('refuses something that is not an e-mail address', () => {
    expect(parseWithdrawalInput({ name: 'A', email: 'not an email' })).toEqual({ error: 'invalid_email' })
    expect(parseWithdrawalInput({ name: 'A', email: 'a@b' })).toEqual({ error: 'invalid_email' })
  })

  it('strips control characters from the name (it goes into an e-mail header line)', () => {
    expect(parseWithdrawalInput({ name: 'Anna\r\nBcc: x@y.z', email: 'a@b.ch' })).toMatchObject({ name: 'Anna Bcc: x@y.z' })
  })
})

describe('the plan', () => {
  it('maps Stripe intervals', () => {
    expect(planFromInterval('month')).toBe('monthly')
    expect(planFromInterval('year')).toBe('yearly')
    expect(planFromInterval('week')).toBeNull()
    expect(planFromInterval(undefined)).toBeNull()
  })
})

const RECORD: WithdrawalRecord = {
  id: 'w-1',
  name: 'Anna Muster',
  email: 'anna@example.ch',
  contractRef: 'sub_123',
  plan: 'yearly',
  subscriptionStartedAtMs: at('2026-11-28T09:00:00Z'),
  receivedAtMs: at('2026-12-01T14:03:22Z'),
  locale: 'de',
}

describe('the confirmation of receipt', () => {
  it('states the content of the withdrawal, who, which contract, and the date and time of receipt', () => {
    const { subject, text } = receiptEmail(RECORD)
    expect(subject).toContain('Eingangsbestätigung')
    expect(text).toContain('Hiermit widerrufe ich den von mir abgeschlossenen Vertrag')
    expect(text).toContain('Anna Muster')
    expect(text).toContain('anna@example.ch')
    expect(text).toContain('Blackjack Trainer Pro, Jahresabo, seit 28. November 2026 (sub_123)')
    expect(text).toContain('2026-12-01 14:03:22 UTC')
    expect(text).toContain('1. Dezember 2026')
    expect(text).toContain('14 Tagen')
    expect(text).toContain('info@impact-consult.ch')
  })

  it('exists in every language, each different and each with the UTC time', () => {
    const texts = WITHDRAWAL_LOCALES.map(locale => receiptEmail({ ...RECORD, locale }).text)
    expect(new Set(texts).size).toBe(WITHDRAWAL_LOCALES.length)
    for (const t of texts) {
      expect(t).toContain('2026-12-01 14:03:22 UTC')
      expect(t).toContain('sub_123')
      expect(t).toContain('14')
    }
  })

  it('names the contract without a date when the start is unknown', () => {
    expect(contractLine({ plan: null, subscriptionStartedAtMs: null, locale: 'en' })).toBe('Blackjack Trainer Pro, subscription')
  })

  it('formats UTC unambiguously', () => {
    expect(formatUtcIso(at('2026-12-01T14:03:22.987Z'))).toBe('2026-12-01 14:03:22 UTC')
  })
})

describe('the owner notification', () => {
  it('carries the assessment the owner acts on', () => {
    const { subject, text } = ownerEmail(RECORD, {
      userId: 'u-1', withinPeriod: true, country: 'DE', consentedToImmediateStart: true,
      paidMinor: 6900, currency: 'chf', daysUsed: 4, daysInTerm: 365, refundMinor: 6824,
    })
    expect(subject).toContain('anna@example.ch')
    expect(subject).not.toContain('OUTSIDE')
    expect(text).toContain('Within 14 days:  yes')
    expect(text).toContain('Billing country: DE')
    expect(text).toContain('Paid:            69.00 CHF')
    expect(text).toContain('Refund (computed): 68.24 CHF')
    expect(text).toContain('sub_123')
  })

  it('flags a late withdrawal in the subject and says "unknown" for what is missing', () => {
    const { subject, text } = ownerEmail(RECORD, {
      userId: 'u-1', withinPeriod: false, country: null, consentedToImmediateStart: null,
      paidMinor: null, currency: null, daysUsed: null, daysInTerm: null, refundMinor: null,
    })
    expect(subject).toContain('[OUTSIDE 14 DAYS]')
    expect(text).toContain('Billing country: unknown')
    expect(text).toContain('Refund (computed): unknown')
  })
})
