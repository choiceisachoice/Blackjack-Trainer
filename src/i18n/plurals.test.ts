import { afterEach, describe, expect, it } from 'vitest'
import i18next, { setLocale } from '.'
import { LOCALES } from './locales'

/**
 * A count of one reads as one, in every language.
 *
 * These were single strings filled with a bare number, and one is their most
 * common value — the day after the first challenge, the first casino session:
 * "1 Tage in Folge", "série de 1 jours", "1 sessions · 39 hands".
 */
const at = (key: string, n: number) => i18next.t(key, { n, count: n })

describe('counts of one', () => {
  afterEach(() => setLocale('en'))

  it.each([
    ['en', '1 session', '1 day streak', '1 hand'],
    ['de', '1 Durchgang', '1 Tag in Folge', '1 Hand'],
    ['fr', '1 session', 'série de 1 jour', '1 main'],
    ['es', '1 sesión', 'racha de 1 día', '1 mano'],
    ['it', '1 sessione', 'serie di 1 giorno', '1 mano'],
    ['pt', '1 sessão', 'sequência de 1 dia', '1 mão'],
    ['tr', '1 tur', '1 günlük seri', '1 el'],
  ] as const)('are singular in %s', async (locale, session, streak, hand) => {
    await setLocale(locale)
    expect(at('analytics.edgeSessions', 1)).toBe(session)
    expect(at('chal.dayStreak', 1)).toBe(streak)
    expect(at('tracker.nHands', 1)).toBe(hand)
  })

  it.each(LOCALES)('resolve to a sentence, never to a key, in %s', async locale => {
    await setLocale(locale)
    for (const key of ['chal.dayStreak', 'chal.weekStreak', 'home.stat.streak', 'tracker.nSessions', 'tracker.nHands',
      'sim.nSessions', 'analytics.edgeSessions', 'analytics.edgeHands', 'analytics.streakDaysShort', 'adminAnalytics.sessionsCount']) {
      for (const n of [1, 5]) {
        expect(at(key, n), `${key} ${n}`).toContain(String(n))
        expect(at(key, n)).not.toContain(key)
      }
    }
  })
})
