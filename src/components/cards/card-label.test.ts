import { afterEach, describe, expect, it } from 'vitest'
import { setLocale } from '../../i18n'
import { cardBackLabel, cardLabel } from './card-label'

describe('the card names a screen reader hears', () => {
  afterEach(() => setLocale('en'))

  it('are written in English', () => {
    expect(cardLabel('K', 'Hearts')).toBe('K Hearts')
    expect(cardBackLabel()).toBe('Face-down card')
  })

  // Every language heard "K Hearts" and "Face-down card".
  it.each([
    ['de', 'Herz K', 'Verdeckte Karte'],
    ['fr', 'K de cœur', 'Carte face cachée'],
    ['it', 'K di cuori', 'Carta coperta'],
    ['tr', 'Kupa K', 'Kapalı kart'],
  ] as const)('are written in %s', async (locale, king, back) => {
    await setLocale(locale)
    expect(cardLabel('K', 'Hearts')).toBe(king)
    expect(cardBackLabel()).toBe(back)
  })
})
