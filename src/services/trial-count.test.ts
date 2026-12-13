import { describe, it, expect } from 'vitest'
import { cleanCountAnswer, countRound, parseCountAnswer, tableTrueCount, type DealtHand } from './trial-count'
import { CasinoSessionEngine } from '../engine/casino-session/session-engine'
import { guestTableConfig } from '../components/casino-session/trial-table'
import { getHandValue } from '../engine/rules/hand-utils'
import { Rank, Suit, type Card } from '../engine/shoe/types'

const c = (rank: Rank, suit: Suit = Suit.Spades): Card => ({ rank, suit })

describe('countRound — the arithmetic', () => {
  it('sums Hi-Lo over every hand, split hands and the dealer included', () => {
    const hands: DealtHand[] = [
      { playerHands: [[c(Rank.Two), c(Rank.Three)], [c(Rank.Nine), c(Rank.King)]], dealerCards: [c(Rank.Ace), c(Rank.Six)] },
      { playerHands: [[c(Rank.Five), c(Rank.Four), c(Rank.Ten)]], dealerCards: [c(Rank.Seven), c(Rank.Queen)] },
    ]
    const count = countRound(hands, 6)
    // +1 +1 0 −1 | −1 +1 | +1 +1 −1 | 0 −1
    expect(count.runningCount).toBe(1)
    expect(count).toMatchObject({ cards: 11, low: 5, neutral: 2, high: 4, cardsLeft: 301 })
    expect(count.decksLeft).toBeCloseTo(301 / 52)
  })

  it('rounds the true count to the half as the engine does, and never writes −0', () => {
    expect(tableTrueCount(3, 5)).toBe(0.5)
    expect(tableTrueCount(7, 5)).toBe(1.5)
    expect(tableTrueCount(-1, 5)).toBe(0)
    expect(Object.is(tableTrueCount(-1, 5), -0)).toBe(false)
    expect(tableTrueCount(9, 0.2)).toBe(0)
  })

  it('bets by the one ramp: minimum to +1, two units at +2, four at +3', () => {
    const shoe = (rc: number): DealtHand[] => [{ playerHands: [Array.from({ length: Math.abs(rc) }, () => c(rc > 0 ? Rank.Five : Rank.King))], dealerCards: [] }]
    expect(countRound(shoe(-6), 6)).toMatchObject({ units: 1, edge: 'house' })
    expect(countRound(shoe(0), 6)).toMatchObject({ trueCount: 0, units: 1, edge: 'house' })
    // +7 over 305 cards (5.87 decks) is +1 (1.19 → 1): about even, still the minimum.
    expect(countRound(shoe(7), 6)).toMatchObject({ trueCount: 1, units: 1, edge: 'even' })
    // +12 over 300 cards (5.77 decks) is +2: two units.
    expect(countRound(shoe(12), 6)).toMatchObject({ trueCount: 2, units: 2, edge: 'player' })
    expect(countRound(shoe(17), 6)).toMatchObject({ trueCount: 3, units: 4, edge: 'player' })
  })
})

describe('countRound — against the engine', () => {
  /** A seeded generator, so the shoe and the plays are the same every run. */
  function mulberry32(seed: number) {
    let a = seed
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

  it.each([1, 7, 42, 2026])('equals the engine’s running and true count after ten hands (seed %i)', seed => {
    const random = Math.random
    Math.random = mulberry32(seed)
    try {
      const config = guestTableConfig()
      const engine = new CasinoSessionEngine(config)
      const hands: DealtHand[] = []
      for (let i = 0; i < 10; i++) {
        const deal = engine.dealNewRound()
        const player = [...deal.humanCards]
        // Draw to 13 or more, then stand — enough to vary how many cards a hand takes.
        while (getHandValue(player).best < 13) player.push(engine.drawCard())
        const dealer = engine.playDealerHand([deal.dealerUpCard, deal.dealerHoleCard], getHandValue(player).best <= 21)
        hands.push({ playerHands: [player], dealerCards: dealer })
      }
      const count = countRound(hands, config.numDecks)
      expect(count.runningCount).toBe(engine.getRunningCount())
      expect(count.trueCount).toBe(engine.getTrueCount() + 0)
      expect(count.cards).toBe(engine.getCardsDealt())
    } finally {
      Math.random = random
    }
  })
})

describe('cleanCountAnswer', () => {
  it('keeps one sign and three digits, with the real minus', () => {
    expect(cleanCountAnswer('3')).toBe('3')
    expect(cleanCountAnswer('+3')).toBe('+3')
    expect(cleanCountAnswer('-4')).toBe('−4')
    expect(cleanCountAnswer('–4')).toBe('−4')
    expect(cleanCountAnswer('−12')).toBe('−12')
    expect(cleanCountAnswer(' 7 ')).toBe('7')
  })

  it('drops letters, decimals and a fourth digit', () => {
    expect(cleanCountAnswer('abc')).toBe('')
    expect(cleanCountAnswer('lots')).toBe('')
    expect(cleanCountAnswer('1.5')).toBe('1')
    expect(cleanCountAnswer('1,5')).toBe('1')
    expect(cleanCountAnswer('1234')).toBe('123')
    expect(cleanCountAnswer('3+')).toBe('3')
    expect(cleanCountAnswer('++3')).toBe('+3')
    expect(cleanCountAnswer('--3')).toBe('−3')
  })

  it('leaves nothing the parser refuses but an empty field or a lone sign', () => {
    for (const raw of ['abc', '1.5', '1234', '3+', '-0', '+12', '−999', 'x-7y', '12e3', '٣']) {
      const kept = cleanCountAnswer(raw)
      if (kept === '' || kept === '−' || kept === '+') expect(parseCountAnswer(kept), raw).toBeNull()
      else expect(parseCountAnswer(kept), raw).not.toBeNull()
    }
  })
})

describe('parseCountAnswer', () => {
  it('reads signed whole numbers, a typographic minus included', () => {
    expect(parseCountAnswer('3')).toBe(3)
    expect(parseCountAnswer(' +3 ')).toBe(3)
    expect(parseCountAnswer('-4')).toBe(-4)
    expect(parseCountAnswer('−2')).toBe(-2)
    expect(parseCountAnswer('-0')).toBe(0)
    expect(Object.is(parseCountAnswer('-0'), -0)).toBe(false)
  })

  it('refuses what is not a count', () => {
    for (const raw of ['', ' ', 'abc', '1.5', '3+', '++3', '1234']) expect(parseCountAnswer(raw)).toBeNull()
  })
})
