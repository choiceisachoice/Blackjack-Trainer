import { describe, it, expect } from 'vitest'
import i18next from 'i18next'
import { pluralCount } from './plural-count'

const rules = (lang: string) => (n: number) => new Intl.PluralRules(lang).select(n)

describe('pluralCount', () => {
  it('passes a whole number through when no decimals are shown: "1 deck", "2 decks"', () => {
    expect(pluralCount(1, 2)).toBe(1)
    expect(rules('en')(pluralCount(1, 2))).toBe('one')
    expect(rules('en')(pluralCount(2, 2))).toBe('other')
  })

  it('rounds the way the display rounds', () => {
    expect(pluralCount(1.004, 2)).toBe(1)
    expect(pluralCount(2.456, 1)).toBe(2.5)
  })

  it('a printed "1,0" takes the plural in English and German, the singular in French', () => {
    const c = pluralCount(1, 1, 1)
    expect(rules('en')(c)).toBe('other')
    expect(rules('de')(c)).toBe('other')
    expect(rules('fr')(c)).toBe('one')
  })

  it('a fraction keeps each language’s own rule: "1.5 decks", "1,5 jeu"', () => {
    expect(rules('en')(pluralCount(1.5, 1, 1))).toBe('other')
    expect(rules('fr')(pluralCount(1.5, 1, 1))).toBe('one')
  })

  it('drives i18next’s _one / _other choice', async () => {
    const i = i18next.createInstance()
    await i.init({ lng: 'de', resources: { de: { translation: { d_one: '{{n}} Deck', d: '{{n}} Decks' } } } })
    expect(i.t('d', { n: '1', count: pluralCount(1, 2) })).toBe('1 Deck')
    expect(i.t('d', { n: '1,0', count: pluralCount(1, 1, 1) })).toBe('1,0 Decks')
    expect(i.t('d', { n: '2,5', count: pluralCount(2.5, 2) })).toBe('2,5 Decks')
  })
})
