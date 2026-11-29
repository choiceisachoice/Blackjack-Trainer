import { describe, expect, it } from 'vitest'
import { calculateTrueCount } from '../engine/counting/counting-engine'
import { BET_RAMP, computeTrueCount, decksLeft, formatDecimal, parseDecimal, MAX_DECKS } from './true-count-calculator'

const decks = (runningCount: number | null, decksRemaining: number | null) =>
  computeTrueCount({ mode: 'decks', runningCount, decksRemaining })
const cards = (runningCount: number | null, decksInShoe: number | null, cardsSeen: number | null) =>
  computeTrueCount({ mode: 'cards', runningCount, decksInShoe, cardsSeen })

describe('computeTrueCount — running count ÷ decks remaining', () => {
  it('divides and rounds to the nearest half, as the trainer does', () => {
    const r = decks(8, 4)
    expect(r).toMatchObject({ ok: true, trueCount: 2, exact: 2, decksRemaining: 4 })
    expect(decks(7, 3)).toMatchObject({ ok: true, trueCount: 2.5 })
    expect(decks(5, 3)).toMatchObject({ ok: true, trueCount: 1.5 })
    expect(decks(-9, 2)).toMatchObject({ ok: true, trueCount: -4.5 })
    expect(decks(0, 5)).toMatchObject({ ok: true, trueCount: 0 })
  })

  it('agrees with the engine on every count and every half deck', () => {
    for (let rc = -30; rc <= 30; rc++) {
      for (let d = 0.5; d <= 8; d += 0.5) {
        const r = decks(rc, d)
        expect(r.ok && r.trueCount).toBe(calculateTrueCount(rc, d))
      }
    }
  })

  it('bets off the shared ramp, flooring a half count first', () => {
    // +2.5 bets the +2 step, two units; +1.5 is not yet +2.
    expect(decks(5, 2)).toMatchObject({ ok: true, trueCount: 2.5, units: 2, rampStep: 1 })
    expect(decks(3, 2)).toMatchObject({ ok: true, trueCount: 1.5, units: 1, rampStep: 0 })
    expect(decks(12, 3)).toMatchObject({ ok: true, units: 8 })
    expect(decks(30, 2)).toMatchObject({ ok: true, units: BET_RAMP[BET_RAMP.length - 1].units })
    expect(decks(-6, 2)).toMatchObject({ ok: true, units: 1 })
  })

  it('states the rough edge: −0.5 % plus 0.5 % a point', () => {
    expect(decks(0, 6)).toMatchObject({ ok: true, edgePercent: -0.5 })
    expect(decks(6, 2)).toMatchObject({ ok: true, edgePercent: 1 })
  })

  it('refuses what is not a shoe — never a division by zero', () => {
    expect(decks(null, 4)).toEqual({ ok: false, field: 'runningCount', problem: 'missing' })
    expect(decks(Number.NaN, 4)).toEqual({ ok: false, field: 'runningCount', problem: 'missing' })
    expect(decks(500, 4)).toEqual({ ok: false, field: 'runningCount', problem: 'tooLarge' })
    expect(decks(4, null)).toEqual({ ok: false, field: 'decksRemaining', problem: 'missing' })
    expect(decks(4, 0)).toEqual({ ok: false, field: 'decksRemaining', problem: 'tooSmall' })
    expect(decks(4, -2)).toEqual({ ok: false, field: 'decksRemaining', problem: 'tooSmall' })
    expect(decks(4, MAX_DECKS + 0.5)).toEqual({ ok: false, field: 'decksRemaining', problem: 'tooLarge' })
    expect(decks(4, Number.POSITIVE_INFINITY)).toEqual({ ok: false, field: 'decksRemaining', problem: 'missing' })
  })

  it('takes a fraction of a deck', () => {
    expect(decks(3, 0.5)).toMatchObject({ ok: true, trueCount: 6 })
  })
})

describe('computeTrueCount — cards seen in a shoe of N decks', () => {
  it('turns cards seen into decks left', () => {
    expect(decksLeft(6, 104)).toBe(4)
    expect(cards(10, 6, 104)).toMatchObject({ ok: true, trueCount: 2.5, decksRemaining: 4 })
    expect(cards(-4, 2, 0)).toMatchObject({ ok: true, trueCount: -2 })
  })

  it('refuses a shoe that cannot exist', () => {
    expect(cards(4, null, 10)).toEqual({ ok: false, field: 'decksInShoe', problem: 'missing' })
    expect(cards(4, 0, 10)).toEqual({ ok: false, field: 'decksInShoe', problem: 'tooSmall' })
    expect(cards(4, 9, 10)).toEqual({ ok: false, field: 'decksInShoe', problem: 'tooLarge' })
    expect(cards(4, 1.5, 10)).toEqual({ ok: false, field: 'decksInShoe', problem: 'notWhole' })
    expect(cards(4, 6, null)).toEqual({ ok: false, field: 'cardsSeen', problem: 'missing' })
    expect(cards(4, 6, -1)).toEqual({ ok: false, field: 'cardsSeen', problem: 'tooSmall' })
    expect(cards(4, 6, 2.5)).toEqual({ ok: false, field: 'cardsSeen', problem: 'notWhole' })
    // Every card seen: nothing left to divide by.
    expect(cards(4, 6, 312)).toEqual({ ok: false, field: 'cardsSeen', problem: 'tooLarge' })
    expect(cards(4, 6, 311)).toMatchObject({ ok: true })
  })
})

describe('parseDecimal', () => {
  it('reads what people type', () => {
    expect(parseDecimal('2.5')).toBe(2.5)
    expect(parseDecimal('2,5')).toBe(2.5)
    expect(parseDecimal('−3')).toBe(-3)
    expect(parseDecimal('+4')).toBe(4)
    expect(parseDecimal(' 7 ')).toBe(7)
  })

  it('answers null for empty or unreadable text, never 0', () => {
    for (const s of ['', ' ', '-', '+', '.', 'abc', '1..2']) expect(parseDecimal(s), s).toBeNull()
  })
})

describe('formatDecimal', () => {
  it('uses the locale’s decimal mark and a real minus', () => {
    expect(formatDecimal(2.5, 'en')).toBe('2.5')
    expect(formatDecimal(2.5, 'de')).toBe('2,5')
    expect(formatDecimal(-1.333, 'en')).toBe('−1.33')
    expect(formatDecimal(-0.001, 'en')).toBe('0')
  })
})
