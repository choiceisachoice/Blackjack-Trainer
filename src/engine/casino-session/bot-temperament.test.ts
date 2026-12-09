import { describe, it, expect } from 'vitest'
import { BOT_PROFILES, botAction, createBot, nextBotBet, pickBotProfiles } from './bot-player'
import { Action } from '../rules/types'
import type { CasinoRules } from '../rules/types'
import { Rank, Suit, type Card } from '../shoe/types'
import { getOptimalAction } from '../strategy/basic-strategy'
import type { BotPlayer } from './types'

const c = (rank: Rank, suit: Suit = Suit.Spades): Card => ({ rank, suit })

const RULES: CasinoRules = {
  numDecks: 6,
  penetration: 0.75,
  dealerHitsSoft17: false,
  blackjackPayout: 1.5,
  doubleAfterSplit: true,
  resplitAllowed: true,
  maxSplitHands: 4,
  hitSplitAces: false,
  surrenderAllowed: 'none',
  insuranceAllowed: true,
}

const book = (cards: Card[], up: Rank, canSplit = true, canDouble = true) =>
  getOptimalAction(cards, c(up, Suit.Hearts), RULES, canSplit, canDouble)

/**
 * Every bot plays perfect basic strategy (Darius, 9 Dec 2026: a bot hit 10
 * against a 3 — "die Bots müssen nach perfekter Basic Strategy spielen").
 */
describe('botAction', () => {
  it('is basic strategy, hand for hand — 10 against a 3 is doubled', () => {
    expect(botAction([c(Rank.Four), c(Rank.Six)], c(Rank.Three, Suit.Hearts), RULES, true, true)).toBe(Action.Double)
    const HANDS: [Card[], Rank][] = [
      [[c(Rank.Ten), c(Rank.Six)], Rank.Ten],
      [[c(Rank.Ten), c(Rank.Two)], Rank.Five],
      [[c(Rank.Six), c(Rank.Five)], Rank.Six],
      [[c(Rank.Ace), c(Rank.Seven)], Rank.Nine],
      [[c(Rank.Nine), c(Rank.Nine)], Rank.Six],
      [[c(Rank.Ten), c(Rank.King)], Rank.Six],
    ]
    for (const [cards, up] of HANDS) expect(botAction(cards, c(up, Suit.Hearts), RULES, true, true)).toBe(book(cards, up))
  })

  it('without the money or the table to double, takes the chart’s play without one', () => {
    expect(botAction([c(Rank.Four), c(Rank.Six)], c(Rank.Three, Suit.Hearts), RULES, true, false)).toBe(Action.Hit)
  })

  it('every profile a table can seat plays by the book', () => {
    expect(BOT_PROFILES.every(p => p.skillLevel === 'basic_strategy')).toBe(true)
  })
})

describe('pickBotProfiles', () => {
  it('gives a small table different ways of betting', () => {
    for (let run = 0; run < 20; run++) {
      const four = pickBotProfiles(4)
      // five entries, flat three times: four seats hold at least two patterns
      expect(new Set(four.map(p => p.bettingPattern)).size).toBeGreaterThanOrEqual(2)
    }
  })

  it('fills any number of seats', () => {
    expect(pickBotProfiles(0)).toEqual([])
    expect(pickBotProfiles(7)).toHaveLength(7)
  })
})

describe('nextBotBet', () => {
  const bot = (profile: (typeof BOT_PROFILES)[number]): BotPlayer => {
    const b = createBot(0, 25, new Set(), 'b', profile)
    b.flatBetAmount = 50
    b.bankroll = 5000
    return b
  }

  it('a bot by the book bets its own amount, a timid one the minimum', () => {
    expect(nextBotBet(bot({ skillLevel: 'basic_strategy', bettingPattern: 'flat' }), 25, 500)).toBe(50)
    expect(nextBotBet(bot({ skillLevel: 'timid', bettingPattern: 'minimum' }), 25, 500)).toBe(25)
  })

  it('a pressing bot doubles after each winning round, three times at most, and drops back when it does not win', () => {
    const b = bot({ skillLevel: 'gambler', bettingPattern: 'press' })
    expect(nextBotBet(b, 25, 5000)).toBe(50)
    b.lastRoundNet = 50
    expect(nextBotBet(b, 25, 5000)).toBe(100)
    expect(nextBotBet(b, 25, 5000)).toBe(200)
    expect(nextBotBet(b, 25, 5000)).toBe(400)
    expect(nextBotBet(b, 25, 5000)).toBe(400)
    b.lastRoundNet = 0
    expect(nextBotBet(b, 25, 5000)).toBe(50)
    b.lastRoundNet = -50
    expect(nextBotBet(b, 25, 5000)).toBe(50)
  })

  it('never bets more than the table allows or the bot has', () => {
    const b = bot({ skillLevel: 'gambler', bettingPattern: 'press' })
    b.lastRoundNet = 50
    b.pressLevel = 3
    expect(nextBotBet(b, 25, 300)).toBe(300)
    b.bankroll = 120
    expect(nextBotBet(b, 25, 300)).toBe(120)
  })

  it('createBot without a profile is by the book, as before', () => {
    const b = createBot(0, 25, new Set(), 'b')
    expect(b.skillLevel).toBe('basic_strategy')
    expect(b.bettingPattern).toBe('flat')
  })
})
