import { afterEach, describe, expect, it, vi } from 'vitest'
import { Rank, type Card } from '../engine/shoe/types'
import {
  PRACTICE_CARD_COUNTS, PRACTICE_DECKS, PRACTICE_SAMPLE, PRACTICE_DEFAULT_CARDS, dealPracticeRound, gradePracticeAnswer,
} from './count-practice'

/** Hi-Lo written out independently of the engine, as the learn chapter teaches it. */
function hiLo(card: Card): number {
  if ([Rank.Two, Rank.Three, Rank.Four, Rank.Five, Rank.Six].includes(card.rank)) return 1
  if ([Rank.Seven, Rank.Eight, Rank.Nine].includes(card.rank)) return 0
  return -1
}

afterEach(() => { vi.restoreAllMocks() })

describe('dealPracticeRound', () => {
  it('deals the asked number of cards with a count after each', () => {
    for (const n of PRACTICE_CARD_COUNTS) {
      const round = dealPracticeRound(n)
      expect(round.cards).toHaveLength(n)
      expect(round.runningAfter).toHaveLength(n)
    }
  })

  it('counts every round right — checked against Hi-Lo written out by hand, over many rounds', () => {
    for (let r = 0; r < 200; r++) {
      const round = dealPracticeRound(PRACTICE_DEFAULT_CARDS)
      expect(round.startCount).toBe(0)
      let rc = 0
      round.cards.forEach((card, i) => {
        rc += hiLo(card)
        expect(round.runningAfter[i]).toBe(rc)
      })
      expect(round.finalCount).toBe(rc)
    }
  })

  it('deals from a six-deck shoe: a whole shoe counts back to zero', () => {
    const round = dealPracticeRound(PRACTICE_DECKS * 52)
    expect(round.cards).toHaveLength(312)
    expect(round.finalCount).toBe(0)
  })

  it('shuffles: the same seed deals the same round, another seed another', () => {
    let seed = 1
    const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    vi.spyOn(Math, 'random').mockImplementation(rng)
    const a = dealPracticeRound(20)
    seed = 1
    const b = dealPracticeRound(20)
    seed = 99
    const c = dealPracticeRound(20)
    expect(b.cards).toEqual(a.cards)
    expect(c.cards).not.toEqual(a.cards)
  })

  it('clamps a round size the page never offers', () => {
    expect(dealPracticeRound(0).cards).toHaveLength(1)
    expect(dealPracticeRound(10_000).cards).toHaveLength(312)
    expect(dealPracticeRound(Number.NaN).cards).toHaveLength(PRACTICE_DEFAULT_CARDS)
  })
})

describe('gradePracticeAnswer', () => {
  it('takes only the exact count', () => {
    expect(gradePracticeAnswer(3, { finalCount: 3 })).toEqual({ correct: true, diff: 0 })
    expect(gradePracticeAnswer(4, { finalCount: 3 })).toEqual({ correct: false, diff: 1 })
    expect(gradePracticeAnswer(-2, { finalCount: 1 })).toEqual({ correct: false, diff: -3 })
  })
})

describe('PRACTICE_SAMPLE', () => {
  it('shows one card of each Hi-Lo group, valued as the engine values it', () => {
    expect(PRACTICE_SAMPLE.map(s => s.value)).toEqual([1, 0, -1])
    for (const s of PRACTICE_SAMPLE) expect(s.value).toBe(hiLo(s.card))
  })
})
