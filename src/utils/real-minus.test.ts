import { describe, expect, it } from 'vitest'
import { MINUS, realMinus } from './real-minus'

describe('realMinus', () => {
  it('turns the hyphen of a formatted number into U+2212 and leaves the rest', () => {
    expect(MINUS.codePointAt(0)).toBe(0x2212)
    expect(realMinus('-$25')).toBe('\u2212$25')
    expect(realMinus('-1,5')).toBe('\u22121,5')
    expect(realMinus('+3')).toBe('+3')
    expect(realMinus('0')).toBe('0')
  })

  it.each(['en', 'de', 'es', 'fr', 'it', 'pt', 'tr'])('leaves no hyphen in a negative number in %s', locale => {
    expect(realMinus(new Intl.NumberFormat(locale).format(-1234.5))).not.toContain('-')
    expect(realMinus(new Intl.NumberFormat(locale, { style: 'percent' }).format(-0.12))).toContain(MINUS)
  })
})
