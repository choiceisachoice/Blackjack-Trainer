import { describe, it, expect } from 'vitest'
import { BET_CAP, BET_CHIPS, betReason, chipForKey, cleanTcInput, money, parseTcInput, rampStepOfBet, rampStepOfTc, signed, tcFieldText } from './bet-model'
import { BET_SPREAD, REMAINING_DECKS_OPTIONS, decksWithExactCount } from './bet-spread-math'
import { calculateTrueCount } from '../../engine/counting/counting-engine'

describe('the chip rack', () => {
  it('builds every bet the drill asks for, at every table, from its chips', () => {
    for (const min of [5, 10, 15, 25, 50, 100]) {
      for (const step of BET_SPREAD) {
        let left = step.multiplier * min
        let chips = 0
        for (const c of [...BET_CHIPS].reverse()) {
          while (left >= c) { left -= c; chips++ }
        }
        expect(left).toBe(0)
        // Never more than six clicks for a right answer.
        expect(chips).toBeLessThanOrEqual(6)
      }
    }
  })

  it('caps the felt far above every right answer, the same at every table', () => {
    expect(BET_CAP).toBeGreaterThan(16 * 100)
  })

  it('maps 1–5 to the chips, smallest first, and nothing else', () => {
    expect(['1', '2', '3', '4', '5'].map(chipForKey)).toEqual([5, 25, 100, 500, 1000])
    expect(chipForKey('6')).toBeNull()
    expect(chipForKey('a')).toBeNull()
  })
})

describe('ramp steps', () => {
  it('finds the step of a bet, or none for a bet off the ramp', () => {
    expect(rampStepOfBet(25, 25)).toBe(0)
    expect(rampStepOfBet(100, 25)).toBe(2)
    expect(rampStepOfBet(400, 25)).toBe(4)
    expect(rampStepOfBet(35, 25)).toBe(-1)
  })

  it('floors a fractional true count onto its step', () => {
    expect(rampStepOfTc(-1)).toBe(0)
    expect(rampStepOfTc(1.5)).toBe(0)
    expect(rampStepOfTc(2)).toBe(1)
    expect(rampStepOfTc(3.5)).toBe(2)
    expect(rampStepOfTc(7)).toBe(4)
  })
})

describe('betReason', () => {
  it('names the step when the count alone does not say it', () => {
    const r = betReason({ tc: 3.5, tableMin: 50, correctBet: 200 })
    expect(r.key).toBe('training.bet.reason')
    expect(r.values).toMatchObject({ tc: 'TC +3.5', step: 'TC +3', count: 4, min: '$50', bet: '$200' })
    expect(betReason({ tc: 0, tableMin: 25, correctBet: 25 }).values.step).toBe('TC ≤ +1')
  })

  it('leaves the step out when it is the count itself', () => {
    const r = betReason({ tc: 3, tableMin: 25, correctBet: 100 })
    expect(r.key).toBe('training.bet.reasonPlain')
    expect(r.values.count).toBe(4)
  })
})

describe('formats', () => {
  it('writes counts with an ASCII sign the tests and demo scripts can read back', () => {
    expect(signed(3)).toBe('+3')
    expect(signed(0)).toBe('+0')
    expect(signed(-1)).toBe('-1')
    expect(money(1600)).toBe('$1,600')
  })
})

describe('the true-count field', () => {
  it('reads a negative count — the sign in every form a keyboard or a paste gives it', () => {
    // "-1" arrived as "01" and was graded as +1 until 12 Dec 2026.
    expect(parseTcInput('-1')).toBe(-1)
    expect(parseTcInput('−1')).toBe(-1) // U+2212, the typographic minus
    expect(parseTcInput('–2')).toBe(-2) // en dash, what a phone turns "--" into
    expect(parseTcInput('—2')).toBe(-2)
    expect(parseTcInput('-2.5')).toBe(-2.5)
    expect(parseTcInput('−0,5')).toBe(-0.5)
    expect(parseTcInput(' - 3 ')).toBe(-3)
  })

  it('reads positive counts, a decimal comma and a leading plus', () => {
    expect(parseTcInput('3')).toBe(3)
    expect(parseTcInput('+3')).toBe(3)
    expect(parseTcInput('3.5')).toBe(3.5)
    expect(parseTcInput('3,5')).toBe(3.5)
    expect(parseTcInput('.5')).toBe(0.5)
    expect(parseTcInput('0')).toBe(0)
    expect(parseTcInput('12')).toBe(12)
  })

  it('is no answer while what is typed is not a number yet', () => {
    for (const text of ['', ' ', '-', '+', '−', '.', '-.', '1e3', 'abc', '1-2', '--1']) {
      expect(parseTcInput(text), JSON.stringify(text)).toBeNull()
    }
  })

  it('keeps a typed minus in the field, and turns a typographic one into a plain one', () => {
    expect(cleanTcInput('-')).toBe('-')
    expect(cleanTcInput('-1')).toBe('-1')
    expect(cleanTcInput('−1')).toBe('-1')
    expect(cleanTcInput('–2,5')).toBe('-2,5')
    expect(cleanTcInput('3.5')).toBe('3.5')
    expect(cleanTcInput('12')).toBe('12')
    // Letters, a second sign and a second decimal mark are dropped.
    expect(cleanTcInput('1a2')).toBe('12')
    expect(cleanTcInput('-1-')).toBe('-1')
    expect(cleanTcInput('1.2.3')).toBe('1.23')
  })

  it('every cleaned text parses to the number it shows, for every count a question can have', () => {
    for (let n = -3; n <= 8; n += 0.5) {
      expect(parseTcInput(cleanTcInput(String(n)))).toBe(n)
      expect(parseTcInput(tcFieldText(n))).toBe(n)
    }
  })
})

describe('decks a question can state', () => {
  it('only pairs a count with decks at which a whole running count gives it exactly', () => {
    // RC +5 ÷ 1.5 decks was shown as "= +3.5"; the quotient is 3.33.
    for (let tc = -1; tc <= 8; tc++) {
      const decks = decksWithExactCount(tc)
      expect(decks.length).toBeGreaterThanOrEqual(5)
      for (const d of decks) {
        const rc = tc * d
        expect(Number.isInteger(rc), `TC ${tc} at ${d} decks`).toBe(true)
        expect(calculateTrueCount(rc, d)).toBe(tc)
        expect(rc / d).toBe(tc)
      }
    }
    expect(decksWithExactCount(3)).toEqual([1, 2, 3, 4, 5])
    expect(decksWithExactCount(4)).toEqual([...REMAINING_DECKS_OPTIONS])
  })
})
