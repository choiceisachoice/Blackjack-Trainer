import { describe, it, expect } from 'vitest'
import { CHECKOUT_LOCALES, CUSTOM_TEXT_MAX, checkoutLocale, consentMessage, termsUrl } from './checkout-consent'

/**
 * The consent text at Stripe Checkout. It is the customer's express request
 * for an immediate start; without it the value compensation on withdrawal
 * does not apply, so its wording and its reach are pinned here.
 */

const APP = 'https://black-jack-training.com/'

describe('checkout consent', () => {
  it('allowlists the locale and falls back to English', () => {
    expect(CHECKOUT_LOCALES.map(checkoutLocale)).toEqual([...CHECKOUT_LOCALES])
    expect(checkoutLocale('ja')).toBe('en')
    expect(checkoutLocale(undefined)).toBe('en')
    expect(checkoutLocale({})).toBe('en')
  })

  it('links the Terms in the reader’s language', () => {
    expect(termsUrl(APP, 'en')).toBe('https://black-jack-training.com/terms')
    expect(termsUrl(APP, 'de')).toBe('https://black-jack-training.com/de/terms')
  })

  it('is the agreed German text', () => {
    expect(consentMessage(APP, 'de')).toBe(
      'Ich verlange, dass mein Pro-Zugang sofort beginnt. Mir ist bekannt, dass ich bei einem Widerruf (Kunden mit Wohnsitz in der EU/im EWR) den Anteil für die bis dahin genutzte Zeit bezahle. Es gelten die [Nutzungsbedingungen (AGB)](https://black-jack-training.com/de/terms) mit der Widerrufsbelehrung.',
    )
  })

  it.each(CHECKOUT_LOCALES)('%s: fits Stripe’s limit, names Pro, scopes to the EU/EEA and links the Terms', locale => {
    const m = consentMessage(APP, locale)
    expect(m.length).toBeLessThanOrEqual(CUSTOM_TEXT_MAX)
    expect(m).toMatch(/\bPro\b/)
    expect(m).toMatch(/\]\(https:\/\/black-jack-training\.com\/(?:[a-z]{2}\/)?terms\)/)
    expect(m).toMatch(/EU|UE|AB/)
    // No bare English left behind in a translation.
    if (locale !== 'en') expect(m).not.toMatch(/\b(the|I request|withdraw)\b/)
  })

  it('is worded differently in every language', () => {
    expect(new Set(CHECKOUT_LOCALES.map(l => consentMessage(APP, l))).size).toBe(CHECKOUT_LOCALES.length)
  })
})
