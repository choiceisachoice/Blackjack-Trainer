import { describe, expect, it } from 'vitest'
import { LOCALES } from '../../../src/i18n/locales'
import { LEGAL_META } from '../../../src/pages/legal/legal-meta'
import { composeReminder, REMINDER_LOCALES, reminderLocale, shouldRetry, stopTokenFrom, unsubscribeHeaders } from './practice-reminder'

const token = '3f2b8c1e-0000-4000-8000-1234567890ab'

describe('the reminder mail', () => {
  it('exists in every language of the site', () => {
    expect([...REMINDER_LOCALES].sort()).toEqual([...LOCALES].sort())
    expect(new Set(LOCALES.map(l => composeReminder({ locale: l, token, stage: 1 }).subject)).size).toBe(LOCALES.length)
  })

  it('always says who sends it, why, and how to stop it', () => {
    for (const locale of LOCALES) {
      for (const stage of [1, 2]) {
        const { text, subject } = composeReminder({ locale, token, stage })
        const prefix = locale === 'en' ? '' : `/${locale}`
        expect(text).toContain(LEGAL_META.operator)
        expect(text).toContain(LEGAL_META.operatorLocation)
        expect(text).toContain(`https://black-jack-training.com${prefix}/reminder-off#${token}`)
        expect(text).toContain(`https://black-jack-training.com${prefix}/app\n`)
        expect(subject.length).toBeLessThan(70)
      }
    }
  })

  it('says in the second one that it is the last', () => {
    expect(composeReminder({ locale: 'de', token, stage: 1 }).text).not.toContain('letzte Erinnerung')
    expect(composeReminder({ locale: 'de', token, stage: 2 }).text).toContain('letzte Erinnerung')
  })

  it('is written in Swiss spelling and falls back to English', () => {
    for (const stage of [1, 2]) expect(composeReminder({ locale: 'de', token, stage }).text).not.toContain('ß')
    expect(reminderLocale('xx')).toBe('en')
    expect(reminderLocale(null)).toBe('en')
  })
})

describe('one-click unsubscribe', () => {
  it('names an address this function understands again', () => {
    const h = unsubscribeHeaders('https://x.supabase.co/functions/v1/practice-reminder', token)
    expect(h['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
    expect(stopTokenFrom(h['List-Unsubscribe'].slice(1, -1))).toBe(token)
  })

  it('ignores anything that is not a token', () => {
    expect(stopTokenFrom('https://x.co/f')).toBeNull()
    expect(stopTokenFrom('https://x.co/f?stop=1%20or%201')).toBeNull()
  })
})

it('tries again when the service was down, not when it refused the mail', () => {
  for (const s of [null, 401, 429, 500, 503]) expect(shouldRetry(s), String(s)).toBe(true)
  for (const s of [400, 422]) expect(shouldRetry(s), String(s)).toBe(false)
})
