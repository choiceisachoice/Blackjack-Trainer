import { describe, it, expect } from 'vitest'
import { composeFailureAlert, placeLabel, type FailureRow } from './failure-alert'

const row = (place: string, at: string, message = 'TypeError: Failed to fetch', path: string | null = '/app'): FailureRow =>
  ({ place, occurred_at: at, message, path })

const ADMIN = 'https://black-jack-training.com/admin/analytics'

describe('composeFailureAlert', () => {
  it('sends nothing when there is nothing to report', () => {
    expect(composeFailureAlert([], ADMIN)).toBeNull()
  })

  it('names the failure and the count in the subject', () => {
    const mail = composeFailureAlert([row('checkout', '2026-12-03T10:00:00Z'), row('checkout', '2026-12-03T10:05:00Z')], ADMIN)!
    expect(mail.subject).toBe('Blackjack Trainer: Kasse (Go Pro) fehlgeschlagen (2×)')
  })

  it('puts a money failure first even when another place failed more often', () => {
    const rows = [
      row('profile-name', '2026-12-03T10:00:00Z'), row('profile-name', '2026-12-03T10:01:00Z'), row('profile-name', '2026-12-03T10:02:00Z'),
      row('billing-portal', '2026-12-03T09:00:00Z'),
    ]
    const mail = composeFailureAlert(rows, ADMIN)!
    expect(mail.subject).toBe('Blackjack Trainer: Kundenportal (Kündigen/Ändern) fehlgeschlagen (1×) und 3 weitere')
    expect(mail.text.indexOf('Kundenportal')).toBeLessThan(mail.text.indexOf('Namen speichern'))
  })

  it('shows the latest message and page for each place, and the link to the list', () => {
    const mail = composeFailureAlert([
      row('checkout', '2026-12-03T10:00:00Z', 'old', '/'),
      row('checkout', '2026-12-03T11:00:00Z', 'FunctionsHttpError: 500', '/de/app'),
    ], ADMIN)!
    expect(mail.text).toContain('zuletzt 2026-12-03T11:00:00Z auf /de/app\n  FunctionsHttpError: 500')
    expect(mail.text).toContain(ADMIN)
  })

  it('lists at most 30 rows', () => {
    const rows = Array.from({ length: 45 }, (_, i) => row('data-export', `2026-12-03T10:${String(i).padStart(2, '0')}:00Z`))
    const mail = composeFailureAlert(rows, ADMIN)!
    expect(mail.text.split('\n').filter(l => l.startsWith('2026-12-03T')).length).toBe(30)
    expect(mail.text).toContain('45 seit der letzten Meldung')
  })

  it('keeps an unknown place readable', () => {
    expect(placeLabel('something-new')).toBe('something-new')
  })
})
