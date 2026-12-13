import { afterEach, describe, expect, it } from 'vitest'
import { setLocale } from '../i18n'
import { durationText } from './duration'

describe('durationText', () => {
  afterEach(() => setLocale('en'))

  it('leaves out the units that are zero in front, not the ones in the middle', () => {
    expect(durationText({ minutes: 5 })).toBe('5m')
    expect(durationText({ hours: 2, minutes: 0 })).toBe('2h 0m')
    expect(durationText({ days: 1, hours: 0, minutes: 5 })).toBe('1d 0h 5m')
  })

  // The letters were typed into the code: every language read "1d 7h 37m".
  it.each([
    ['de', '1 T 7 Std 37 Min'],
    ['fr', '1 j 7 h 37 min'],
    ['it', '1 g 7 h 37 min'],
    ['tr', '1 g 7 sa 37 dk'],
  ] as const)('writes the units of %s', async (locale, text) => {
    await setLocale(locale)
    expect(durationText({ days: 1, hours: 7, minutes: 37 }).replaceAll(' ', ' ')).toBe(text)
  })
})
