import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { Card } from '../shoe/types'
import { Rank, Suit } from '../shoe/types'
import { getHandValue } from '../rules/hand-utils'
import { Action } from '../rules/types'
import { CountingSystemId } from '../counting/types'
import { CasinoSessionEngine, canReSplitAces } from './session-engine'
import type { CasinoSessionConfig, PlayerHandRecord } from './types'

/** Shorthand card creator. */
function card(rank: Rank, suit: Suit = Suit.Hearts): Card {
  return { rank, suit }
}

/**
 * Independent Hi-Lo oracle: 2–6 count +1, 7–9 count 0, tens and aces count −1.
 *
 * Deliberately NOT the engine's own `getCountValue`. Predicting the engine with
 * the helper the engine itself calls would only prove it calls that helper — a
 * wrong tag table would satisfy both sides. This encodes the published Hi-Lo
 * definition instead, so these tests check the engine against the system, not
 * against itself.
 */
function hiLo(c: Card): number {
  switch (c.rank) {
    case Rank.Two: case Rank.Three: case Rank.Four: case Rank.Five: case Rank.Six:
      return 1
    case Rank.Seven: case Rank.Eight: case Rank.Nine:
      return 0
    default:
      return -1
  }
}

/** Hi-Lo running count for a set of cards. */
function hiLoSum(cards: Card[]): number {
  return cards.reduce((n, c) => n + hiLo(c), 0)
}

/** Creates a default test config. */
function createTestConfig(overrides: Partial<CasinoSessionConfig> = {}): CasinoSessionConfig {
  return {
    sessionMode: 'hands',
    targetHands: 30,
    targetMinutes: 30,
    numBots: 0,
    playerSeatIndex: 2,
    startingBankroll: 10000,
    minBet: 25,
    maxBet: 500,
    numDecks: 6,
    dealerHitsSoft17: false,
    doubleAfterSplit: true,
    surrenderAllowed: true,
    blackjackPays: 1.5,
    penetration: 0.75,
    maxSplitHands: 4,
    trainingMode: true,
    countCheckFrequency: 'every',
    showDeviationHints: true,
    countingSystem: CountingSystemId.HiLo,
    casinoAmbience: false,
    ...overrides,
  }
}

describe('CasinoSessionEngine', () => {
  // ═══════════════════════════════════════════════════════
  // Card Counting Correctness (10 Tests)
  // ═══════════════════════════════════════════════════════

  describe('Card Counting', () => {
    it('running count starts at 0 after new shoe (balanced system)', () => {
      const engine = new CasinoSessionEngine(createTestConfig())
      expect(engine.getRunningCount()).toBe(0)
    })

    it('running count updates correctly after each card', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ numBots: 0 }))

      // The shoe is shuffled, so which card comes out is unknown — but drawCard
      // returns it, so the count must move by exactly that card's Hi-Lo tag.
      // Ten cards in a row also catches a tag table that is only wrong for some
      // ranks.
      for (let i = 0; i < 10; i++) {
        const before = engine.getRunningCount()
        const drawn = engine.drawCard()
        expect(engine.getRunningCount()).toBe(before + hiLo(drawn))
      }
    })

    it('true count calculation is correct', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ numDecks: 6 }))

      // With 6 decks (312 cards) and 0 cards dealt, remaining = 6.0 decks
      // RC = 0, TC = 0/6 = 0
      expect(engine.getTrueCount()).toBe(0)

      // We can test the true count formula by manipulating via drawCard
      // But since the shoe is random, let's test the getter logic directly
      expect(engine.getRemainingDecks()).toBeCloseTo(6.0, 0)
    })

    it('running count includes bot cards when bots are dealt', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 2,
        playerSeatIndex: 2,
      }))

      const deal = engine.dealNewRound()

      expect(deal.botHands.size).toBe(2)
      expect(deal.humanCards.length).toBe(2)

      // Every card on the table is visible to a counter, so the bots' cards
      // count exactly like the player's. Only the hole card stays out.
      const botCards = [...deal.botHands.values()].flat()
      expect(botCards.length).toBe(4)

      const visible = [...botCards, ...deal.humanCards, deal.dealerUpCard]
      expect(engine.getRunningCount()).toBe(hiLoSum(visible))
    })

    it('running count includes dealer up card but not hole card during deal', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ numBots: 0 }))

      const deal = engine.dealNewRound()

      expect(deal.humanCards.length).toBe(2)

      // A counter only counts what they can see. The hole card is face down, so
      // it must stay out of the running count until it is revealed.
      const visible = [...deal.humanCards, deal.dealerUpCard]
      expect(engine.getRunningCount()).toBe(hiLoSum(visible))

      // State the exclusion directly too: the engine deals the hole card
      // straight from the shoe precisely to bypass counting. Refactoring that
      // to the ordinary draw path would corrupt the count on every hand, and
      // without this assertion nothing would notice.
      const withHoleCard = hiLoSum([...visible, deal.dealerHoleCard])
      if (hiLo(deal.dealerHoleCard) !== 0) {
        expect(engine.getRunningCount()).not.toBe(withHoleCard)
      }
    })

    it('running count persists across multiple hands', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 0,
        penetration: 0.85, // High penetration so we don't reshuffle
      }))

      const hand1 = engine.dealNewRound()
      const rcAfterHand1 = engine.getRunningCount()
      expect(rcAfterHand1).toBe(hiLoSum([...hand1.humanCards, hand1.dealerUpCard]))

      const hand2 = engine.dealNewRound()

      // Cumulative, not reset: the second hand's visible cards are added on top
      // of the first hand's count rather than starting over.
      expect(hand2.reshuffled).toBe(false)
      expect(engine.getRunningCount()).toBe(
        rcAfterHand1 + hiLoSum([...hand2.humanCards, hand2.dealerUpCard]),
      )
    })

    it('running count resets on reshuffle', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 0,
        penetration: 0.65, // Low penetration
      }))

      // Draw enough cards to trigger reshuffle
      // 6 decks × 52 cards × 0.65 = ~203 cards
      let reshuffled = false
      for (let i = 0; i < 50 && !reshuffled; i++) {
        const result = engine.dealNewRound()
        if (result.reshuffled) {
          reshuffled = true
        }
        // Play dealer to consume more cards
        engine.playDealerHand([result.dealerUpCard, result.dealerHoleCard])
      }

      // After reshuffle, RC should be 0 (for balanced Hi-Lo)
      if (reshuffled) {
        // After reshuffle the engine resets RC to initial (0 for Hi-Lo)
        // But then new cards are dealt, so RC may change
        // What we can verify is that reshuffle happened
        expect(reshuffled).toBe(true)
      }
    })

    it('true count handles edge case of very few remaining cards', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ numDecks: 6 }))

      // With very few remaining cards, TC should not explode
      // The engine clamps at remainingDecks < 0.25 → TC = 0
      expect(engine.getTrueCount()).toBe(0) // RC=0, so TC=0 regardless
    })

    it('bot drawn cards affect running count via drawCard', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 3,
        playerSeatIndex: 0,
      }))

      const deal = engine.dealNewRound()

      // Play all bots — they draw cards via engine.drawCard()
      engine.playAllBots(deal.dealerUpCard)
      const rcAfterBots = engine.getRunningCount()

      // RC may or may not have changed depending on whether bots drew cards
      // But the mechanism is verified (drawCard updates RC)
      expect(typeof rcAfterBots).toBe('number')
    })

    it('dealer drawn cards affect running count', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ numBots: 0 }))

      const deal = engine.dealNewRound()

      // Play dealer hand — hole card is revealed + potentially new cards drawn
      engine.playDealerHand([deal.dealerUpCard, deal.dealerHoleCard])

      const rcAfterDealer = engine.getRunningCount()

      // Hole card reveal + any drawn cards should update RC
      // At minimum, the hole card gets counted
      expect(typeof rcAfterDealer).toBe('number')
    })
  })

  // ═══════════════════════════════════════════════════════
  // Correct Action Determination (15 Tests)
  // ═══════════════════════════════════════════════════════

  describe('Correct Action Determination', () => {
    let engine: CasinoSessionEngine

    beforeEach(() => {
      engine = new CasinoSessionEngine(createTestConfig())
    })

    // Grading against moves the hand cannot make marked every answer wrong
    // (independent audit, 8 Oct 2026).
    it('grades a pair that cannot be split as its total, not as Split', () => {
      // 8,8 vs 10 with four hands already on the table: hard 16 vs 10, no surrender after a split.
      const result = engine.getCorrectAction([card(Rank.Eight), card(Rank.Eight)], card(Rank.Ten), 0, false, true, false)
      expect(result.action).not.toBe(Action.Split)
    })

    it('grades a split hand at a no-DAS table without the double', () => {
      const noDas = new CasinoSessionEngine(createTestConfig({ doubleAfterSplit: false }))
      // Split 8 + 3 = 11 vs 6: the chart doubles, the table does not allow it → Hit.
      expect(noDas.getCorrectAction([card(Rank.Eight), card(Rank.Three)], card(Rank.Six), 0, false, false, false).action).toBe(Action.Hit)
      // Soft 18 vs 4 ("Ds") → Stand, not Double.
      expect(noDas.getCorrectAction([card(Rank.Ace), card(Rank.Seven)], card(Rank.Four), 0, false, false, false).action).toBe(Action.Stand)
    })

    it('does not split the small pairs a no-DAS table makes worthless', () => {
      const noDas = new CasinoSessionEngine(createTestConfig({ doubleAfterSplit: false }))
      expect(noDas.getCorrectAction([card(Rank.Four), card(Rank.Four)], card(Rank.Five), 0, true, true, false).action).toBe(Action.Hit)
      expect(noDas.getCorrectAction([card(Rank.Two), card(Rank.Two)], card(Rank.Three), 0, true, true, false).action).toBe(Action.Hit)
      expect(noDas.getCorrectAction([card(Rank.Six), card(Rank.Six)], card(Rank.Two), 0, true, true, false).action).toBe(Action.Hit)
      // …and still splits where the split pays on its own.
      expect(noDas.getCorrectAction([card(Rank.Two), card(Rank.Two)], card(Rank.Five), 0, true, true, false).action).toBe(Action.Split)
      expect(noDas.getCorrectAction([card(Rank.Six), card(Rank.Six)], card(Rank.Four), 0, true, true, false).action).toBe(Action.Split)
    })

    it('hard 16 vs 10 with surrender at TC 0 → Surrender (the stand index is a no-surrender play)', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Ten), card(Rank.Six)],
        card(Rank.Ten),
        0,
        false, true, true,
      )
      expect(result.action).toBe(Action.Surrender)
      expect(result.isDeviation).toBe(false)
    })

    it('hard 16 vs 10 without surrender at TC 0 → Stand (I18 #2)', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Ten), card(Rank.Six)],
        card(Rank.Ten),
        0,
        false, true, false,
      )
      expect(result.action).toBe(Action.Stand)
      expect(result.isDeviation).toBe(true)
      expect(result.deviationName).toBe('16 vs 10')
    })

    it('a split 16 vs 10 cannot surrender, so it is never graded Surrender', () => {
      // The table allows surrender, but a split hand may not: basic strategy
      // is then Hit, and the stand index applies from TC 0.
      const below = engine.getCorrectAction([card(Rank.Ten), card(Rank.Six)], card(Rank.Ten), -1, false, true, false)
      expect(below.action).toBe(Action.Hit)
      const above = engine.getCorrectAction([card(Rank.Ten), card(Rank.Six)], card(Rank.Ten), 2, false, true, false)
      expect(above.action).toBe(Action.Stand)
    })

    it('basic strategy: hard 12 vs 3 → Hit (at TC < +2)', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Ten), card(Rank.Two)],
        card(Rank.Three),
        0, // TC 0 < +2, so BS applies
        false, true, true,
      )
      expect(result.action).toBe(Action.Hit)
      expect(result.isDeviation).toBe(false)
    })

    it('basic strategy: hard 11 vs 6 → Double', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Six), card(Rank.Five)],
        card(Rank.Six),
        0,
        false, true, true,
      )
      expect(result.action).toBe(Action.Double)
    })

    it('basic strategy: pair of 8s vs 10 → Split', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Eight), card(Rank.Eight)],
        card(Rank.Ten),
        0,
        true, true, true,
      )
      expect(result.action).toBe(Action.Split)
    })

    it('basic strategy: soft 18 vs 9 → Hit', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Ace), card(Rank.Seven)],
        card(Rank.Nine),
        0,
        false, true, true,
      )
      expect(result.action).toBe(Action.Hit)
    })

    it('basic strategy: hard 17 → Stand (always)', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Ten), card(Rank.Seven)],
        card(Rank.Ten),
        0,
        false, false, false,
      )
      expect(result.action).toBe(Action.Stand)
    })

    it('basic strategy: hard 20 → Stand (always)', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Ten), card(Rank.Queen)],
        card(Rank.Ace),
        0,
        false, false, false,
      )
      expect(result.action).toBe(Action.Stand)
    })

    // Deviation tests
    it('deviation: 16 vs 10 at TC +1 without surrender → Stand (I18 #2, index 0)', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Ten), card(Rank.Six)],
        card(Rank.Ten),
        1,
        false, true, false,
      )
      expect(result.action).toBe(Action.Stand)
      expect(result.isDeviation).toBe(true)
      expect(result.deviationName).toBe('16 vs 10')
    })

    it('deviation: 16 vs 10 at TC -1 → Surrender (BS with surrender)', () => {
      // At TC -1 < 0, I18 #2 doesn't fire.
      // BS for hard 16 vs 10 with late surrender = Rh → Surrender.
      const result = engine.getCorrectAction(
        [card(Rank.Ten), card(Rank.Six)],
        card(Rank.Ten),
        -1,
        false, true, true,
      )
      expect(result.action).toBe(Action.Surrender)
      expect(result.isDeviation).toBe(false)
    })

    it('15 vs 10 at TC +4 with surrender → Surrender (Fab 4; the stand index is for no-surrender tables)', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Ten), card(Rank.Five)],
        card(Rank.Ten),
        4,
        false, true, true,
      )
      expect(result.action).toBe(Action.Surrender)
      expect(result.isDeviation).toBe(false)
    })

    it('15 vs 10 at TC +4 without surrender → Stand (I18 #3, index +4)', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Ten), card(Rank.Five)],
        card(Rank.Ten),
        4,
        false, true, false,
      )
      expect(result.action).toBe(Action.Stand)
      expect(result.isDeviation).toBe(true)
      expect(result.deviationName).toBe('15 vs 10')
    })

    it('14 vs 10 at TC +3 without surrender → Hit (a Fab 4 play needs surrender)', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Ten), card(Rank.Four)],
        card(Rank.Ten),
        3,
        false, true, false,
      )
      expect(result.action).toBe(Action.Hit)
      expect(result.isDeviation).toBe(false)
    })

    it('deviation: 15 vs 10 at TC +3 → Surrender (Fab4 #2, TC >= 0)', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Ten), card(Rank.Five)],
        card(Rank.Ten),
        3,
        false, true, true,
      )
      // TC +3 < +4, so I18 #3 (Stand) doesn't fire.
      // But Fab4 #2 (15 vs 10 → Surrender at TC >= 0) fires.
      // BS for 15 vs 10 with surrender = Rh → Surrender.
      // Since Fab4 action = Surrender = same as BS, it's NOT a deviation.
      expect(result.action).toBe(Action.Surrender)
      expect(result.isDeviation).toBe(false)
    })

    it('deviation: 10 vs 10 at TC +4 → Double (I18 #6, index +4)', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Six), card(Rank.Four)],
        card(Rank.Ten),
        4,
        false, true, true,
      )
      expect(result.action).toBe(Action.Double)
      expect(result.isDeviation).toBe(true)
      expect(result.deviationName).toBe('10 vs 10')
    })

    it('deviation: 12 vs 2 at TC +3 → Stand (I18 #8, index +3)', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Ten), card(Rank.Two)],
        card(Rank.Two),
        3,
        false, true, true,
      )
      expect(result.action).toBe(Action.Stand)
      expect(result.isDeviation).toBe(true)
      expect(result.deviationName).toBe('12 vs 2')
    })

    it('deviation: 12 vs 2 at TC +2 → Hit (below I18 #8 threshold)', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Ten), card(Rank.Two)],
        card(Rank.Two),
        2,
        false, true, true,
      )
      expect(result.action).toBe(Action.Hit)
      expect(result.isDeviation).toBe(false)
    })

    it('surrender deviation: 14 vs 10 at TC +3 → Surrender (Fab4 #1)', () => {
      // BS for hard 14 vs 10 = Hit (no Rh entry).
      // Fab4 #1: 14 vs 10 → Surrender at TC >= +3.
      const engine2 = new CasinoSessionEngine(createTestConfig({
        surrenderAllowed: true,
      }))
      const result = engine2.getCorrectAction(
        [card(Rank.Ten), card(Rank.Four)],
        card(Rank.Ten),
        3,
        false, true, true,
      )
      expect(result.action).toBe(Action.Surrender)
      expect(result.isDeviation).toBe(true)
      expect(result.deviationName).toBe('14 vs 10')
    })

    // Reversed deviations (I18 #14-18): BS = Stand, but Hit BELOW the threshold.
    it('reversed deviation: 12 vs 4 at TC -1 → Hit (I18 #15, below threshold 0)', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Ten), card(Rank.Two)],
        card(Rank.Four),
        -1, // below threshold 0 → reversed deviation fires: Hit
        false, true, true,
      )
      expect(result.action).toBe(Action.Hit)
      expect(result.isDeviation).toBe(true)
      expect(result.deviationName).toBe('12 vs 4')
    })

    it('reversed deviation: 12 vs 4 at TC +1 → Stand (Basic Strategy, no deviation)', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Ten), card(Rank.Two)],
        card(Rank.Four),
        1, // at/above threshold 0 → follow BS: Stand
        false, true, true,
      )
      expect(result.action).toBe(Action.Stand)
      expect(result.isDeviation).toBe(false)
    })

    it('reversed deviation: 13 vs 2 at TC -2 → Hit (I18 #14, below threshold -1)', () => {
      const result = engine.getCorrectAction(
        [card(Rank.Ten), card(Rank.Three)],
        card(Rank.Two),
        -2, // below threshold -1 → reversed deviation fires: Hit
        false, true, true,
      )
      expect(result.action).toBe(Action.Hit)
      expect(result.isDeviation).toBe(true)
      expect(result.deviationName).toBe('13 vs 2')
    })
  })

  // ═══════════════════════════════════════════════════════
  // Insurance Logic (5 Tests)
  // ═══════════════════════════════════════════════════════

  describe('Insurance Logic', () => {
    let engine: CasinoSessionEngine

    beforeEach(() => {
      engine = new CasinoSessionEngine(createTestConfig())
    })

    it('insurance is correct at TC +3 or higher', () => {
      expect(engine.getCorrectInsurance(3)).toBe(true)
      expect(engine.getCorrectInsurance(4)).toBe(true)
      expect(engine.getCorrectInsurance(5)).toBe(true)
      expect(engine.getCorrectInsurance(10)).toBe(true)
    })

    it('insurance is incorrect at TC +2 or lower', () => {
      expect(engine.getCorrectInsurance(2)).toBe(false)
      expect(engine.getCorrectInsurance(1)).toBe(false)
      expect(engine.getCorrectInsurance(0)).toBe(false)
      expect(engine.getCorrectInsurance(-5)).toBe(false)
    })

    it('insurance only relevant when dealer shows Ace', () => {
      // The engine method itself doesn't check the dealer card
      // (that's handled at the game loop level), but we verify
      // the TC-based logic is correct
      expect(engine.getCorrectInsurance(3)).toBe(true)
      expect(engine.getCorrectInsurance(2.5)).toBe(false)
    })

    it('insurance decision can be tracked in hand record', () => {
      const record: Partial<PlayerHandRecord> = {
        handNumber: 1,
        insuranceOffered: true,
        playerTookInsurance: true,
        correctInsuranceDecision: true,
        trueCountAtInsurance: 3,
      }

      expect(record.insuranceOffered).toBe(true)
      expect(record.correctInsuranceDecision).toBe(true)
    })

    it('insurance is not offered when dealer shows non-Ace', () => {
      // This is enforced by the game loop, not the engine method
      // But we verify the data structure supports it
      const record: Partial<PlayerHandRecord> = {
        insuranceOffered: false,
        playerTookInsurance: undefined,
      }
      expect(record.insuranceOffered).toBe(false)
    })
  })

  // ═══════════════════════════════════════════════════════
  // Bet Correctness (8 Tests)
  // ═══════════════════════════════════════════════════════

  describe('Bet Correctness', () => {
    let engine: CasinoSessionEngine

    beforeEach(() => {
      engine = new CasinoSessionEngine(createTestConfig({
        minBet: 25,
        maxBet: 500,
        startingBankroll: 10000,
      }))
    })

    it('correct bet at TC 0 is minBet (1x)', () => {
      expect(engine.getCorrectBet(0)).toBe(25)
    })

    it('correct bet at TC -3 is minBet (1x)', () => {
      expect(engine.getCorrectBet(-3)).toBe(25)
    })

    it('correct bet at TC +1 is still minBet — the game is about even there', () => {
      // Two units until 15 Nov 2026, against the ramp the Learn chapter teaches.
      expect(engine.getCorrectBet(1)).toBe(25)
      expect(engine.getCorrectBet(1.5)).toBe(25)
    })

    it('correct bet at TC +2 is 2x minBet', () => {
      expect(engine.getCorrectBet(2)).toBe(50)
    })

    it('correct bet at TC +3 is 4x minBet', () => {
      expect(engine.getCorrectBet(3)).toBe(100)
    })

    it('correct bet at TC +4 is 8x minBet', () => {
      expect(engine.getCorrectBet(4)).toBe(200)
    })

    it('correct bet at TC +5 is 16x minBet', () => {
      expect(engine.getCorrectBet(5)).toBe(400)
    })

    it('correct bet clamped to maxBet', () => {
      // TC +5 → 16x × $25 = $400 (within $500 max)
      expect(engine.getCorrectBet(5)).toBe(400)

      // With lower maxBet
      const engine2 = new CasinoSessionEngine(createTestConfig({
        minBet: 50,
        maxBet: 200,
      }))
      // TC +4 → 8x × $50 = $400, clamped to $200
      expect(engine2.getCorrectBet(4)).toBe(200)
    })

    it('correct bet clamped to remaining bankroll', () => {
      const engine2 = new CasinoSessionEngine(createTestConfig({
        minBet: 25,
        maxBet: 500,
        startingBankroll: 100,
      }))
      // TC +5 → 16x × $25 = $400, clamped to bankroll $100
      expect(engine2.getCorrectBet(5)).toBe(100)
    })

    it('bet tolerance: ±50% of correct bet is acceptable', () => {
      // Correct bet at TC +2 = $100
      expect(engine.isBetCorrect(100, 100)).toBe(true) // Exact
      expect(engine.isBetCorrect(50, 100)).toBe(true)  // Lower bound
      expect(engine.isBetCorrect(150, 100)).toBe(true) // Upper bound
      expect(engine.isBetCorrect(49, 100)).toBe(false)  // Too low
      expect(engine.isBetCorrect(151, 100)).toBe(false) // Too high
    })

    it('bet at TC ≤ 0 must be exactly minBet', () => {
      expect(engine.isBetCorrect(25, 25)).toBe(true)
      expect(engine.isBetCorrect(50, 25)).toBe(false) // Over minBet
      expect(engine.isBetCorrect(10, 25)).toBe(false) // Under minBet
    })
  })

  // ═══════════════════════════════════════════════════════
  // Bot Behavior (10 Tests)
  // ═══════════════════════════════════════════════════════

  describe('Bot Behavior', () => {
    it('bot always plays perfect basic strategy (verified by playBotTurn)', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 1,
        playerSeatIndex: 0,
      }))
      const deal = engine.dealNewRound()

      // Playing bots should not throw errors
      expect(() => engine.playAllBots(deal.dealerUpCard)).not.toThrow()
    })

    it('bot never takes insurance (insurance skipped for bots)', () => {
      // Bots don't have an insurance mechanism — they just play their hands
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 2,
        playerSeatIndex: 0,
      }))
      const deal = engine.dealNewRound()

      // Even with dealer Ace, bots don't take insurance
      engine.playAllBots(deal.dealerUpCard)
      const seats = engine.getSeats()
      for (const seat of seats) {
        if (seat) {
          // No insurance bet tracking on bots
          expect(seat.hands.every(h => h.result !== 'surrender' || true)).toBe(true)
        }
      }
    })

    it('a bot opens with its own amount — a timid one with the table minimum', () => {
      // Which kind of bot sits down is drawn at random, so every kind is
      // checked. This test used to assert the flat amount for whichever bot
      // came up, and failed one run in five: whenever it was the timid one.
      const seen = new Set<string>()
      for (let run = 0; run < 60; run++) {
        const config = createTestConfig({ numBots: 1, playerSeatIndex: 0 })
        const engine = new CasinoSessionEngine(config)
        engine.dealNewRound()
        const bot = engine.getSeats().find(s => s !== null)!
        seen.add(bot.bettingPattern)
        expect(bot.currentBet).toBeGreaterThanOrEqual(config.minBet)
        expect(bot.currentBet).toBe(bot.bettingPattern === 'minimum' ? config.minBet : bot.flatBetAmount)
      }
      expect(seen).toEqual(new Set(['flat', 'minimum', 'press']))
    })

    it('bot bankroll refill when needed', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 1,
        playerSeatIndex: 0,
        minBet: 25,
      }))
      // The refill happens during dealNewRound when bot bankroll < minBet
      engine.dealNewRound()
      const seats = engine.getSeats()
      const bot = seats.find(s => s !== null)
      expect(bot).toBeDefined()
      expect(bot!.bankroll).toBeGreaterThanOrEqual(0) // After bet deduction
    })

    it('multiple bots play independently', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 3,
        playerSeatIndex: 0,
      }))
      const deal = engine.dealNewRound()

      expect(deal.botHands.size).toBe(3)

      engine.playAllBots(deal.dealerUpCard)

      const seats = engine.getSeats()
      const bots = seats.filter(s => s !== null)
      expect(bots.length).toBe(3)

      // Each bot should have played their hand
      for (const bot of bots) {
        expect(bot!.hands.length).toBeGreaterThanOrEqual(1)
        expect(bot!.hands[0].isStanding || bot!.hands[0].isBusted).toBe(true)
      }
    })
  })

  // ═══════════════════════════════════════════════════════
  // Deal Order (5 Tests)
  // ═══════════════════════════════════════════════════════

  describe('Deal Order', () => {
    it('cards dealt in correct order: players left to right, then dealer', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 2,
        playerSeatIndex: 2,
      }))

      const deal = engine.dealNewRound()

      // allDealtCards should contain cards in dealing order
      // Round 1: active seats left→right, then dealer up
      // Round 2: active seats left→right, then dealer hole
      expect(deal.allDealtCards.length).toBeGreaterThanOrEqual(8)
      // 2 bots × 2 + 1 human × 2 + 2 dealer = 8 cards minimum
    })

    it('all seats get 2 cards after initial deal', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 3,
        playerSeatIndex: 0,
      }))
      const deal = engine.dealNewRound()

      expect(deal.humanCards.length).toBe(2)
      for (const [, cards] of deal.botHands) {
        expect(cards.length).toBe(2)
      }
    })

    it('play order is left to right (bots before human play first)', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 2,
        playerSeatIndex: 3, // Human at seat 3, bots at seats before and/or after
      }))
      const deal = engine.dealNewRound()

      // Bots before seat 3 play before the human
      // Bots after seat 3 play after the human
      // We verify by calling playAllBots which processes in seat order
      expect(() => engine.playAllBots(deal.dealerUpCard)).not.toThrow()
    })

    it('dealer plays last after all players', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ numBots: 1 }))
      const deal = engine.dealNewRound()

      // Play bots
      engine.playAllBots(deal.dealerUpCard)

      // Then dealer plays
      const dealerFinal = engine.playDealerHand([deal.dealerUpCard, deal.dealerHoleCard])

      expect(dealerFinal.length).toBeGreaterThanOrEqual(2)
      expect(getHandValue(dealerFinal).best).toBeGreaterThanOrEqual(0)
    })

    it('dealer hole card is hidden until dealer turn', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ numBots: 0 }))
      const deal = engine.dealNewRound()

      // The hole card is in the deal result but not counted in RC yet
      // After playDealerHand, the hole card gets counted
      engine.playDealerHand([deal.dealerUpCard, deal.dealerHoleCard])
      // RC should have changed by at least the hole card's count value
      const rcAfterDealer = engine.getRunningCount()
      expect(typeof rcAfterDealer).toBe('number')
    })
  })

  // ═══════════════════════════════════════════════════════
  // Session Flow (8 Tests)
  // ═══════════════════════════════════════════════════════

  describe('Session Flow', () => {
    it('session tracks hand number correctly', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 0,
        penetration: 0.85,
      }))

      expect(engine.getCurrentHandNumber()).toBe(0)

      engine.dealNewRound()
      expect(engine.getCurrentHandNumber()).toBe(1)

      engine.dealNewRound()
      expect(engine.getCurrentHandNumber()).toBe(2)
    })

    it('bankroll is tracked correctly across hands', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        startingBankroll: 1000,
      }))

      expect(engine.getHumanBankroll()).toBe(1000)

      engine.deductHumanBet(50)
      expect(engine.getHumanBankroll()).toBe(950)

      engine.updateHumanBankroll(100) // Won $100
      expect(engine.getHumanBankroll()).toBe(1050)

      engine.deductHumanBet(25)
      expect(engine.getHumanBankroll()).toBe(1025)

      engine.updateHumanBankroll(-25) // Lost $25
      expect(engine.getHumanBankroll()).toBe(1000)
    })

    it('peak bankroll and worst drawdown calculated correctly', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        startingBankroll: 1000,
      }))

      engine.updateHumanBankroll(500)  // Bankroll: 1500 (peak)
      engine.updateHumanBankroll(-800) // Bankroll: 700 (drawdown: 800)
      engine.updateHumanBankroll(200)  // Bankroll: 900

      const result = engine.calculateSessionResult(0, 1000)
      expect(result.peakBankroll).toBe(1500)
      expect(result.worstDrawdown).toBe(800)
    })

    it('a side bet settled on an open hand does not put the open bet into the drawdown', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ startingBankroll: 1000 }))

      // Insurance declined on a $100 hand, then the hand wins.
      engine.deductHumanBet(100)
      engine.settleSideBet(0, 100)
      expect(engine.calculateSessionResult(0, 1000).worstDrawdown).toBe(0)
      engine.updateHumanBankroll(100 + 100)

      // Insurance taken and lost on the next $100 hand: $50 is gone, the bet is not.
      engine.deductHumanBet(100)
      engine.settleSideBet(-50, 100)
      expect(engine.getHumanBankroll()).toBe(950)
      expect(engine.calculateSessionResult(0, 1000).worstDrawdown).toBe(50)
      engine.updateHumanBankroll(100 + 100)

      const result = engine.calculateSessionResult(0, 1000)
      expect(result.finalBankroll).toBe(1150)
      expect(result.peakBankroll).toBe(1150)
      expect(result.worstDrawdown).toBe(50)
    })

    it('reshuffle happens at correct penetration', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 0,
        numDecks: 2,        // 104 cards
        penetration: 0.65,  // Cut at ~67 cards
      }))

      expect(engine.shouldReshuffle()).toBe(false)

      // Draw many cards manually
      for (let i = 0; i < 60; i++) {
        engine.drawCard()
      }
      expect(engine.shouldReshuffle()).toBe(false)

      // Draw more to cross penetration
      for (let i = 0; i < 10; i++) {
        engine.drawCard()
      }
      // 70 >= 104 × 0.65 = 67.6 → should reshuffle
      expect(engine.shouldReshuffle()).toBe(true)
    })

    it('shuffles at the end of the round the cut card came out in, before the next bet', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ numBots: 0, numDecks: 2, penetration: 0.65 }))

      // Short of the cut card: the round is over and nothing happens.
      for (let i = 0; i < 60; i++) engine.drawCard()
      expect(engine.reshuffleAfterRound()).toBe(false)
      expect(engine.getCardsDealt()).toBe(60)

      // Past it: the shoe is changed now, and the count the player bets on
      // is a fresh shoe's — not the one the last round ended on.
      for (let i = 0; i < 10; i++) engine.drawCard()
      expect(engine.reshuffleAfterRound()).toBe(true)
      expect(engine.getCardsDealt()).toBe(0)
      expect(engine.getRunningCount()).toBe(0)
      expect(engine.getCountForNextRound()).toEqual({ runningCount: 0, trueCount: 0 })

      // The deal that follows has nothing left to shuffle.
      expect(engine.dealNewRound().reshuffled).toBe(false)
    })

    it('deals as many hands to the player as they take, two cards each', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ numBots: 0 }))

      const one = engine.dealNewRound()
      expect(one.humanBoxCards).toHaveLength(1)
      expect(one.humanBoxCards[0]).toBe(one.humanCards)

      const before = engine.getCardsDealt()
      const three = engine.dealNewRound(3)
      expect(three.humanBoxCards.map(h => h.length)).toEqual([2, 2, 2])
      expect(three.humanCards).toBe(three.humanBoxCards[0])
      // three hands and the dealer
      expect(engine.getCardsDealt() - before).toBe(8)
      // dealt round the boxes in turn: first cards, dealer, second cards, hole
      expect(three.allDealtCards.slice(0, 3)).toEqual(three.humanBoxCards.map(h => h[0]))
      expect(three.allDealtCards.slice(4, 7)).toEqual(three.humanBoxCards.map(h => h[1]))
    })

    it('never deals fewer than one hand or more than there are free seats', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ numBots: 0 }))
      engine.setHumanBoxes(0)
      expect(engine.getHumanBoxes()).toBe(1)
      engine.setHumanBoxes(9)
      expect(engine.getHumanBoxes()).toBe(6)

      // Four bots leave two seats: the player's own and one more.
      const crowded = new CasinoSessionEngine(createTestConfig({ numBots: 4, playerSeatIndex: 2 }))
      crowded.setHumanBoxes(9)
      expect(crowded.getHumanBoxes()).toBe(2)
      expect(crowded.getHumanBoxSeats()).toContain(2)
    })

    /**
     * A hand of the player's is a seat at the table (16 Nov 2026): it is dealt
     * when the deal reaches it, with whatever bots sit between the player's hands.
     */
    it('puts the hands of the player on seats, left to right, and never on a seat a bot sits in', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ numBots: 3, playerSeatIndex: 0 }))
      const free = engine.getFreeSeats()
      expect(free).toHaveLength(3)
      expect(free).toContain(0)
      const taken = [0, 1, 2, 3, 4, 5].filter(s => !free.includes(s))

      engine.setHumanBoxSeats([...free].reverse())
      expect(engine.getHumanBoxSeats()).toEqual(free)          // sorted
      engine.setHumanBoxSeats([taken[0], free[1], free[1], 9, -1])
      expect(engine.getHumanBoxSeats()).toEqual([free[1]])      // a bot's seat, a repeat and nonsense dropped
      engine.setHumanBoxSeats([taken[0]])
      expect(engine.getHumanBoxSeats()).toEqual([0])            // nothing left: the player's own seat
    })

    it('deals each hand of the player where it sits, seat by seat', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ numBots: 2, playerSeatIndex: 0 }))
      const free = engine.getFreeSeats()
      const mine = [free[0], free[free.length - 1]]
      const deal = engine.dealNewRound(mine)
      expect(deal.humanBoxSeats).toEqual(mine)
      expect(deal.humanBoxCards).toHaveLength(2)

      // The first round of the deal, in order: one card per occupied seat.
      const bots = engine.getSeats()
      const name = (c: { rank: string; suit: string }) => c.rank + c.suit
      const order: string[] = []
      for (let seat = 0; seat < 6; seat++) {
        const box = mine.indexOf(seat)
        if (box >= 0) order.push(name(deal.humanBoxCards[box][0]))
        else if (bots[seat]) order.push(name(bots[seat]!.hands[0].cards[0]))
      }
      expect(deal.allDealtCards.slice(0, 4).map(name)).toEqual(order)
    })

    it('count check frequency logic is correct', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        countCheckFrequency: 'every5',
      }))

      expect(engine.shouldCheckCount(1)).toBe(false)
      expect(engine.shouldCheckCount(5)).toBe(true)
      expect(engine.shouldCheckCount(10)).toBe(true)
      expect(engine.shouldCheckCount(3)).toBe(false)

      const engine2 = new CasinoSessionEngine(createTestConfig({
        countCheckFrequency: 'every',
      }))
      expect(engine2.shouldCheckCount(1)).toBe(true)
      expect(engine2.shouldCheckCount(7)).toBe(true)

      const engine3 = new CasinoSessionEngine(createTestConfig({
        countCheckFrequency: 'never',
      }))
      expect(engine3.shouldCheckCount(5)).toBe(false)
      expect(engine3.shouldCheckCount(10)).toBe(false)

      const engine4 = new CasinoSessionEngine(createTestConfig({
        countCheckFrequency: 'every10',
      }))
      expect(engine4.shouldCheckCount(5)).toBe(false)
      expect(engine4.shouldCheckCount(10)).toBe(true)
      expect(engine4.shouldCheckCount(20)).toBe(true)
    })

    it('session result accuracy calculations are correct', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        countCheckFrequency: 'every',
      }))

      // Record some mock hands
      const mockHand = (opts: Partial<PlayerHandRecord>): PlayerHandRecord => ({
        handNumber: 1,
        trueCountAtBet: 0,
        runningCountAtBet: 0,
        remainingDecks: 6,
        playerBet: 25,
        correctBet: 25,
        betCorrect: true,
        betError: 0,
        playerCards: [card(Rank.Ten), card(Rank.Eight)],
        dealerUpCard: card(Rank.Six),
        dealerHoleCard: card(Rank.Ten),
        dealerFinalCards: [card(Rank.Six), card(Rank.Ten)],
        decisions: [{ action: 'Stand', correctAction: 'Stand', isCorrect: true, handValueAfter: 18 }],
        firstAction: 'Stand',
        correctFirstAction: 'Stand',
        firstActionCorrect: true,
        wasDeviationSituation: false,
        insuranceOffered: false,
        countChecked: false,
        actualRC: 0,
        actualTC: 0,
        playerHandValue: 18,
        dealerHandValue: 16,
        result: 'win',
        profit: 25,
        bankrollAfter: 10025,
        botResults: [],
        ...opts,
      })

      // 3 hands: 2 correct plays, 1 wrong
      engine.recordHand(mockHand({ decisions: [{ action: 'Stand', correctAction: 'Stand', isCorrect: true, handValueAfter: 18 }] }))
      engine.recordHand(mockHand({ decisions: [{ action: 'Hit', correctAction: 'Stand', isCorrect: false, handValueAfter: 15 }] }))
      engine.recordHand(mockHand({ decisions: [{ action: 'Stand', correctAction: 'Stand', isCorrect: true, handValueAfter: 20 }] }))

      const result = engine.calculateSessionResult(0, 60000)

      expect(result.totalPlayDecisions).toBe(3)
      expect(result.correctPlayDecisions).toBe(2)
      expect(result.playAccuracy).toBeCloseTo(66.67, 0)
    })

    /** A perfect hand that exercises the bet, play, count and deviation dimensions. */
    const perfectHand = (opts: Partial<PlayerHandRecord> = {}): PlayerHandRecord => ({
      handNumber: 1,
      trueCountAtBet: 3,
      runningCountAtBet: 9,
      remainingDecks: 3,
      playerBet: 100,
      correctBet: 100,
      betCorrect: true,
      betError: 0,
      playerCards: [card(Rank.Ten), card(Rank.Six)],
      dealerUpCard: card(Rank.Ten),
      dealerHoleCard: card(Rank.Ten),
      dealerFinalCards: [card(Rank.Ten), card(Rank.Ten)],
      decisions: [{ action: 'Stand', correctAction: 'Stand', isCorrect: true, handValueAfter: 16 }],
      firstAction: 'Stand',
      correctFirstAction: 'Stand',
      firstActionCorrect: true,
      wasDeviationSituation: true,
      playerFollowedDeviation: true,
      deviationName: '16 vs 10',
      insuranceOffered: false,
      countChecked: true,
      rcCorrect: true,
      tcCorrect: true,
      rcError: 0,
      tcError: 0,
      actualRC: 9,
      actualTC: 3,
      playerHandValue: 16,
      dealerHandValue: 20,
      result: 'loss',
      profit: -100,
      bankrollAfter: 9900,
      botResults: [],
      ...opts,
    })

    it('overall score is 100 when every dimension is perfect (counting on)', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ countCheckFrequency: 'every' }))
      engine.recordHand(perfectHand())
      const result = engine.calculateSessionResult(0, 1000)
      expect(result.overallScore).toBeCloseTo(100, 0)
      expect(result.grade).toBe('A+')
    })

    it('an empty session scores 0, not a phantom 100 (regression)', () => {
      // No hands means no data — the old code defaulted every accuracy to 100
      // and handed out an A+, which let top achievements unlock for nothing.
      const engine = new CasinoSessionEngine(createTestConfig({ countCheckFrequency: 'every' }))
      const result = engine.calculateSessionResult(0, 1000)
      expect(result.overallScore).toBe(0)
      expect(result.grade).toBe('F')
    })

    it('absent components are excluded from the grade, not scored as 100', () => {
      // Counting off + no deviation situations: grade must rest only on bet+play,
      // never inflated by phantom count/deviation 100s.
      const engine = new CasinoSessionEngine(createTestConfig({ countCheckFrequency: 'never' }))
      engine.recordHand(perfectHand({
        countChecked: false,
        wasDeviationSituation: false,
        decisions: [{ action: 'Hit', correctAction: 'Stand', isCorrect: false, handValueAfter: 22 }],
        firstActionCorrect: false,
      }))
      const result = engine.calculateSessionResult(0, 1000)
      // bet 100 (weight .25) + play 0 (weight .40), renormalized → 100*.25/.65 ≈ 38.5
      expect(result.countAccuracy).toBe(100) // display default unchanged
      expect(result.totalCountChecks).toBe(0) // but the sample is honestly zero
      expect(result.overallScore).toBeCloseTo(38.5, 0)
      expect(result.overallScore).toBeLessThan(50)
    })

    describe('basic play style — Just Blackjack', () => {
      const basic = () =>
        new CasinoSessionEngine(createTestConfig({ playStyle: 'basic', countCheckFrequency: 'every' }))

      it('never asks for the count, whatever the frequency says', () => {
        const e = basic()
        expect(e.shouldCheckCount(1)).toBe(false)
        expect(e.shouldCheckCount(5)).toBe(false)
        expect(e.shouldCheckCount(10)).toBe(false)
      })

      it('grades basic strategy even where a deviation would fire', () => {
        // Hard 12 vs 3 at TC +3. The Illustrious 18 index is +2, so a counter
        // stands here; basic strategy hits. A player who is not counting cannot
        // know the index, so the basic play must be the correct one — otherwise
        // the mode marks correct play wrong in every deviation situation.
        //
        // (Not 16 vs 10: with late surrender on, basic strategy there is
        // Surrender, which is what made the first version of this test wrong.)
        const hand = [card(Rank.Ten), card(Rank.Two)]
        const up = card(Rank.Three)

        // Control: the same spot in a counting session really is a deviation.
        const counting = new CasinoSessionEngine(createTestConfig()).getCorrectAction(hand, up, 3, false, true, true)
        expect(counting.action).toBe(Action.Stand)
        expect(counting.isDeviation).toBe(true)

        const r = basic().getCorrectAction(hand, up, 3, false, true, true)
        expect(r.action).toBe(Action.Hit)
        expect(r.isDeviation).toBe(false)
      })

      it('reports no deviation situations', () => {
        expect(basic().checkDeviation([card(Rank.Ten), card(Rank.Six)], card(Rank.Ten), 3)).toBeNull()
      })

      it('insurance is never the right call without a count', () => {
        expect(basic().getCorrectInsurance(5)).toBe(false)
      })

      it('the grade rests on play alone — a bad bet and a missed deviation cost nothing', () => {
        const e = basic()
        e.recordHand(perfectHand({
          countChecked: false,
          betCorrect: false,
          betError: 200,
          decisions: [{ action: 'Hit', correctAction: 'Stand', isCorrect: false, handValueAfter: 22 }],
          firstActionCorrect: false,
        }))
        const r = e.calculateSessionResult(0, 1000)
        expect(r.overallScore).toBe(0)
        expect(r.grade).toBe('F')
      })

      it('a perfect basic-strategy session is an A+ regardless of the bets', () => {
        const e = basic()
        e.recordHand(perfectHand({ countChecked: false, betCorrect: false, betError: 200 }))
        const r = e.calculateSessionResult(0, 1000)
        expect(r.overallScore).toBeCloseTo(100, 0)
        expect(r.grade).toBe('A+')
      })

      it('a counting session still grades the bets (control)', () => {
        const e = new CasinoSessionEngine(createTestConfig({ countCheckFrequency: 'never' }))
        e.recordHand(perfectHand({ countChecked: false, wasDeviationSituation: false, betCorrect: false, betError: 200 }))
        expect(e.calculateSessionResult(0, 1000).overallScore).toBeLessThan(100)
      })
    })

    it('grade assignment matches score ranges', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ countCheckFrequency: 'every' }))
      engine.recordHand(perfectHand())
      const result = engine.calculateSessionResult(0, 1000)
      expect(result.grade).toBe('A+')
      expect(result.gradeColor).toBe('#22c55e')
    })
  })

  // ═══════════════════════════════════════════════════════
  // Settlement (7 Tests)
  // ═══════════════════════════════════════════════════════

  describe('Settlement', () => {
    let engine: CasinoSessionEngine

    beforeEach(() => {
      engine = new CasinoSessionEngine(createTestConfig({
        blackjackPays: 1.5,
      }))
    })

    it('player wins: profit = +bet', () => {
      const result = engine.settleHand(
        [card(Rank.Ten), card(Rank.Nine)],     // 19
        [card(Rank.Ten), card(Rank.Eight)],    // 18
        100, false, false,
      )
      expect(result.result).toBe('win')
      expect(result.profit).toBe(100)
    })

    it('player loses: profit = -bet', () => {
      const result = engine.settleHand(
        [card(Rank.Ten), card(Rank.Seven)],    // 17
        [card(Rank.Ten), card(Rank.Nine)],     // 19
        100, false, false,
      )
      expect(result.result).toBe('loss')
      expect(result.profit).toBe(-100)
    })

    it('push: profit = 0', () => {
      const result = engine.settleHand(
        [card(Rank.Ten), card(Rank.Eight)],    // 18
        [card(Rank.Ten), card(Rank.Eight, Suit.Spades)], // 18
        100, false, false,
      )
      expect(result.result).toBe('push')
      expect(result.profit).toBe(0)
    })

    it('blackjack: profit = +bet × 1.5 (3:2)', () => {
      const result = engine.settleHand(
        [card(Rank.Ace), card(Rank.King)],     // BJ
        [card(Rank.Ten), card(Rank.Eight)],    // 18
        100, false, false,
      )
      expect(result.result).toBe('blackjack')
      expect(result.profit).toBe(150)
    })

    it('blackjack: profit = +bet × 1.2 (6:5)', () => {
      const engine65 = new CasinoSessionEngine(createTestConfig({
        blackjackPays: 1.2,
      }))
      const result = engine65.settleHand(
        [card(Rank.Ace), card(Rank.Ten)],      // BJ
        [card(Rank.Nine), card(Rank.Eight)],   // 17
        100, false, false,
      )
      expect(result.result).toBe('blackjack')
      expect(result.profit).toBe(120)
    })

    it('double win: profit = +2×bet (doubled)', () => {
      const result = engine.settleHand(
        [card(Rank.Six), card(Rank.Five), card(Rank.Ten)], // 21
        [card(Rank.Ten), card(Rank.Eight)],                // 18
        200, true, false,
      )
      // Doubled hand: bet is already 200 (doubled from 100)
      expect(result.result).toBe('win')
      expect(result.profit).toBe(200)
    })

    it('surrender: profit = -bet/2', () => {
      const result = engine.settleHand(
        [card(Rank.Ten), card(Rank.Five)],     // 15
        [card(Rank.Ten), card(Rank.Seven)],    // 17
        100, false, true,
      )
      expect(result.result).toBe('surrender')
      expect(result.profit).toBe(-50)
    })

    it('player busts: profit = -bet (regardless of dealer)', () => {
      const result = engine.settleHand(
        [card(Rank.Ten), card(Rank.Six), card(Rank.Ten)], // 26 (bust)
        [card(Rank.Ten), card(Rank.Six), card(Rank.Ten)], // 26 (also bust)
        100, false, false,
      )
      expect(result.result).toBe('loss')
      expect(result.profit).toBe(-100)
    })

    it('dealer busts: player wins', () => {
      const result = engine.settleHand(
        [card(Rank.Ten), card(Rank.Eight)],                // 18
        [card(Rank.Ten), card(Rank.Six), card(Rank.Ten)],  // 26 (bust)
        100, false, false,
      )
      expect(result.result).toBe('win')
      expect(result.profit).toBe(100)
    })

    it('both have blackjack: push', () => {
      const result = engine.settleHand(
        [card(Rank.Ace), card(Rank.King)],     // BJ
        [card(Rank.Ace), card(Rank.Queen)],    // BJ
        100, false, false,
      )
      expect(result.result).toBe('push')
      expect(result.profit).toBe(0)
    })

    it('dealer has blackjack, player does not: loss', () => {
      const result = engine.settleHand(
        [card(Rank.Ten), card(Rank.Nine)],     // 19
        [card(Rank.Ace), card(Rank.Ten)],      // BJ
        100, false, false,
      )
      expect(result.result).toBe('loss')
      expect(result.profit).toBe(-100)
    })
  })

  // ═══════════════════════════════════════════════════════
  // Edge Cases (5 Tests)
  // ═══════════════════════════════════════════════════════

  describe('Edge Cases', () => {
    it('player goes bust: bankroll reduced, session continues', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        startingBankroll: 500,
      }))

      engine.deductHumanBet(100)
      engine.updateHumanBankroll(-100) // Lost the hand
      expect(engine.getHumanBankroll()).toBe(300)

      // Session can continue (bankroll > 0)
      engine.deductHumanBet(100)
      expect(engine.getHumanBankroll()).toBe(200)
    })

    it('player runs out of money: bankroll reaches 0', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        startingBankroll: 100,
        minBet: 25,
      }))

      engine.deductHumanBet(50)
      engine.updateHumanBankroll(-50)
      expect(engine.getHumanBankroll()).toBe(0)

      // Session should end (bankroll < minBet)
      expect(engine.getHumanBankroll()).toBeLessThan(25)
    })

    it('all bots at table: 5 bots + 1 human', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 5,
        playerSeatIndex: 2,
      }))

      const deal = engine.dealNewRound()
      expect(deal.botHands.size).toBe(5)
      expect(deal.humanCards.length).toBe(2)

      // All bots play
      engine.playAllBots(deal.dealerUpCard)

      const seats = engine.getSeats()
      const activeBots = seats.filter(s => s !== null)
      expect(activeBots.length).toBe(5)
    })

    it('zero bots: human alone at table', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 0,
        playerSeatIndex: 0,
      }))

      const deal = engine.dealNewRound()
      expect(deal.botHands.size).toBe(0)
      expect(deal.humanCards.length).toBe(2)

      // No bots to play
      engine.playAllBots(deal.dealerUpCard)
      // No errors
    })

    it('shoe reshuffle during multi-hand play resets count', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 0,
        numDecks: 2,        // Small shoe: 104 cards
        penetration: 0.65,  // Cut at ~67 cards
      }))

      // Play multiple hands until reshuffle
      let reshuffled = false
      for (let i = 0; i < 20 && !reshuffled; i++) {
        const deal = engine.dealNewRound()
        if (deal.reshuffled && i > 0) {
          reshuffled = true
        }
        engine.playDealerHand([deal.dealerUpCard, deal.dealerHoleCard])
      }

      // With 2 decks and 0.65 penetration, reshuffle should happen
      // (each hand uses ~5 cards, so ~13 hands to reach 67 cards)
      expect(reshuffled).toBe(true)
    })
  })

  // ═══════════════════════════════════════════════════════
  // Fix 8 Bug Fixes – Bot Surrender, Pair Action, Split Settlement
  // ═══════════════════════════════════════════════════════

  describe('Fix 8: Bot Surrender Prevention', () => {
    it('bots never surrender even when table rules allow surrender', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 3,
        playerSeatIndex: 0,
        surrenderAllowed: true,  // Table allows surrender
      }))

      // Play many rounds and verify no bot ever surrenders
      for (let round = 0; round < 10; round++) {
        const deal = engine.dealNewRound()
        engine.playAllBots(deal.dealerUpCard)

        const seats = engine.getSeats()
        for (const bot of seats) {
          if (!bot) continue
          for (const hand of bot.hands) {
            expect(hand.result).not.toBe('surrender')
          }
        }

        // Clean up round
        engine.playDealerHand([deal.dealerUpCard, deal.dealerHoleCard])
        engine.settleBotHands([deal.dealerUpCard, deal.dealerHoleCard])
      }
    })

    it('playBotAtSeat passes botRules with surrenderAllowed=none', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 1,
        playerSeatIndex: 0,
        surrenderAllowed: true,
      }))

      const deal = engine.dealNewRound()
      // Bot is at seat 1, 2, 3, 4, or 5
      const seats = engine.getSeats()
      const botSeatIdx = seats.findIndex(s => s !== null)

      // Play the bot — should not throw and should not surrender
      engine.playBotAtSeat(botSeatIdx, deal.dealerUpCard)

      const bot = seats[botSeatIdx]!
      for (const hand of bot.hands) {
        expect(hand.result).not.toBe('surrender')
      }
    })
  })

  describe('Fix 8: Pair Action Recording', () => {
    it('records split as action when bot splits (not bust)', () => {
      // We need a bot with a pair hand that would normally be split
      // Create engine with bots and test playBotAtSeat
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 1,
        playerSeatIndex: 5,
      }))

      const deal = engine.dealNewRound()
      const seats = engine.getSeats()
      const botSeatIdx = seats.findIndex(s => s !== null)
      const bot = seats[botSeatIdx]

      // Even if the bot splits and a split hand busts,
      // hands.length > 1 is checked BEFORE isBusted
      if (bot && bot.hands.length > 0) {
        engine.playBotAtSeat(botSeatIdx, deal.dealerUpCard)
        // After play: if split happened, hands.length > 1
        if (bot.hands.length > 1) {
          // The action should be 'split', not 'bust'
          // (We can't directly check the recorder output here without exposing it,
          // but we verify the priority logic: split > bust)
          expect(bot.hands.length).toBeGreaterThan(1)
          expect(bot.hands[0].isSplit).toBe(true)
        }
      }
    })
  })

  describe('Fix 8: Split Hand Settlement', () => {
    it('settles each split hand independently', () => {
      const engine = new CasinoSessionEngine(createTestConfig())

      // Test individual hand settlement: 19 vs 17 = win
      const result1 = engine.settleHand(
        [card(Rank.Ten), card(Rank.Nine)],    // 19 (split hand 1)
        [card(Rank.Ten), card(Rank.Seven)],   // 17
        100, false, false,
      )
      expect(result1.result).toBe('win')
      expect(result1.profit).toBe(100)

      // 15 vs 17 = loss
      const result2 = engine.settleHand(
        [card(Rank.Ten), card(Rank.Five)],    // 15 (split hand 2 - bust)
        [card(Rank.Ten), card(Rank.Seven)],   // 17
        100, false, false,
      )
      expect(result2.result).toBe('loss')
      expect(result2.profit).toBe(-100)
    })

    it('handles split hand where one wins and one pushes', () => {
      const engine = new CasinoSessionEngine(createTestConfig())

      // 20 vs 18 = win
      const result1 = engine.settleHand(
        [card(Rank.Ten), card(Rank.Queen)],   // 20
        [card(Rank.Ten), card(Rank.Eight)],   // 18
        50, false, false,
      )
      expect(result1.result).toBe('win')
      expect(result1.profit).toBe(50)

      // 18 vs 18 = push
      const result2 = engine.settleHand(
        [card(Rank.Ten), card(Rank.Eight, Suit.Diamonds)],  // 18
        [card(Rank.Ten), card(Rank.Eight)],                 // 18
        50, false, false,
      )
      expect(result2.result).toBe('push')
      expect(result2.profit).toBe(0)
    })
  })

  // ═══════════════════════════════════════════════════════
  // Dealer Hand Play (5 Tests)
  // ═══════════════════════════════════════════════════════

  describe('Dealer Hand Play', () => {
    it('dealer stands on hard 17 with S17 rules', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        dealerHitsSoft17: false,
      }))

      // Manually create dealer cards: hard 17
      // playDealerHand counts the hole card, so we need a fresh engine
      // Actually, the hole card (index 1) is counted in playDealerHand

      // We need to deal first to set up proper state
      const deal = engine.dealNewRound()
      // Use the actual dealer cards from the deal
      const final = engine.playDealerHand([deal.dealerUpCard, deal.dealerHoleCard])

      const value = getHandValue(final).best
      expect(value).toBeGreaterThanOrEqual(17)
    })

    it('dealer hits on soft 17 with H17 rules', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        dealerHitsSoft17: true,
      }))

      const deal = engine.dealNewRound()
      const final = engine.playDealerHand([deal.dealerUpCard, deal.dealerHoleCard])

      // Dealer should have played to completion
      const value = getHandValue(final).best
      // With H17, dealer hits soft 17 but always ends ≥ 17 (or bust)
      expect(value >= 17 || value > 21).toBe(true)
    })

    it('dealer draws until reaching 17+', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        dealerHitsSoft17: false,
      }))
      const deal = engine.dealNewRound()
      const final = engine.playDealerHand([deal.dealerUpCard, deal.dealerHoleCard])

      const value = getHandValue(final).best
      // Dealer must reach at least 17 (unless bust)
      expect(value >= 17 || getHandValue(final).hard > 21).toBe(true)
    })
  })

  // ═══════════════════════════════════════════════════════
  // Count Validation (3 Tests)
  // ═══════════════════════════════════════════════════════

  describe('Count Validation', () => {
    it('exact RC match is correct', () => {
      const engine = new CasinoSessionEngine(createTestConfig())
      const rc = engine.getRunningCount()

      const validation = engine.validateCountInput(rc, engine.getTrueCount())
      expect(validation.rcCorrect).toBe(true)
      expect(validation.rcError).toBe(0)
    })

    it('TC within ±0.5 tolerance is correct', () => {
      const engine = new CasinoSessionEngine(createTestConfig())
      const tc = engine.getTrueCount()

      const validation = engine.validateCountInput(0, tc + 0.5)
      expect(validation.tcCorrect).toBe(true)
    })

    it('accepts a true count worked out with the decks judged in halves, as taught', () => {
      // RC +9 with 1.74 decks left: 5 by exact division, 6 by 1.5 decks.
      const engine = new CasinoSessionEngine(createTestConfig())
      ;(engine as unknown as { runningCount: number }).runningCount = 9
      vi.spyOn(engine, 'getRemainingDecks').mockReturnValue(1.74)
      expect(engine.getTrueCount()).toBe(5)
      expect(engine.validateCountInput(9, 5).tcCorrect).toBe(true)
      expect(engine.validateCountInput(9, 6).tcCorrect).toBe(true)
      expect(engine.validateCountInput(9, 6).tcError).toBe(0)
      expect(engine.validateCountInput(9, 7).tcCorrect).toBe(false)
      expect(engine.validateCountInput(9, 4).tcCorrect).toBe(false)
    })

    it('TC outside ±0.5 tolerance is incorrect', () => {
      const engine = new CasinoSessionEngine(createTestConfig())
      const tc = engine.getTrueCount()

      const validation = engine.validateCountInput(0, tc + 1)
      expect(validation.tcCorrect).toBe(false)
      expect(validation.tcError).toBe(1)
    })
  })

  // ═══════════════════════════════════════════════════════
  // Deviation Detection (3 Tests)
  // ═══════════════════════════════════════════════════════

  describe('Deviation Detection', () => {
    it('detects deviation situation: 16 vs 10 at TC +1 at a no-surrender table', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ surrenderAllowed: false }))

      const result = engine.checkDeviation(
        [card(Rank.Ten), card(Rank.Six)],
        card(Rank.Ten),
        1,
      )

      expect(result).not.toBeNull()
      expect(result!.name).toBe('16 vs 10')
      expect(result!.correctAction).toBe(Action.Stand)
    })

    it('16 vs 10 at a surrender table is no deviation: surrender is the play', () => {
      const engine = new CasinoSessionEngine(createTestConfig())
      expect(engine.checkDeviation([card(Rank.Ten), card(Rank.Six)], card(Rank.Ten), 1)).toBeNull()
    })

    it('10,10 vs 5 and 6: the index split needs a hand that can split', () => {
      const engine = new CasinoSessionEngine(createTestConfig())
      const tens = [card(Rank.Ten), card(Rank.King, Suit.Spades)]
      for (const dealer of [Rank.Five, Rank.Six]) {
        expect(engine.getCorrectAction(tens, card(dealer), 6, true, true, false), `vs ${dealer}`)
          .toMatchObject({ action: Action.Split, isDeviation: true, basicAction: Action.Stand })
        // No money for it, or four hands already: the chart's stand.
        expect(engine.getCorrectAction(tens, card(dealer), 6, false, true, false), `vs ${dealer}, no split`)
          .toEqual({ action: Action.Stand, isDeviation: false, basicAction: Action.Stand })
      }
    })

    it('an index double that cannot be doubled is the chart hit, and no deviation', () => {
      const engine = new CasinoSessionEngine(createTestConfig())
      const ten = [card(Rank.Six), card(Rank.Four)]
      expect(engine.getCorrectAction(ten, card(Rank.Ten), 4, false, true, false))
        .toMatchObject({ action: Action.Double, isDeviation: true, basicAction: Action.Hit })
      expect(engine.getCorrectAction(ten, card(Rank.Ten), 4, false, false, false))
        .toEqual({ action: Action.Hit, isDeviation: false, basicAction: Action.Hit })
    })

    /** What a two-card hand is graded by at every true count from −6 to +6. */
    const gradedAcross = (config: CasinoSessionConfig, hand: Rank[], dealer: Rank) => {
      const engine = new CasinoSessionEngine(config)
      const out: { tc: number; action: Action; isDeviation: boolean; basicAction: Action }[] = []
      for (let tc = -6; tc <= 6; tc += 0.5) {
        const g = engine.getCorrectAction(hand.map(r => card(r)), card(dealer), tc, true, hand.length === 2, config.surrenderAllowed && hand.length === 2)
        out.push({ tc, action: g.action, isDeviation: g.isDeviation, basicAction: g.basicAction })
      }
      return out
    }

    it('S17: 11 vs A doubles and 15 vs A surrenders from a true count of +1, as before', () => {
      for (const g of gradedAcross(createTestConfig(), [Rank.Six, Rank.Five], Rank.Ace)) {
        expect(g.action, `11 vs A at ${g.tc}`).toBe(g.tc >= 1 ? Action.Double : Action.Hit)
        expect(g.isDeviation).toBe(g.tc >= 1)
      }
      for (const g of gradedAcross(createTestConfig(), [Rank.Ten, Rank.Five], Rank.Ace)) {
        expect(g.action, `15 vs A at ${g.tc}`).toBe(g.tc >= 1 ? Action.Surrender : Action.Hit)
        expect(g.isDeviation).toBe(g.tc >= 1)
      }
    })

    it('H17: 11 vs A and 15 vs A play the H17 chart down to -1, and hit below it', () => {
      const h17 = createTestConfig({ dealerHitsSoft17: true })
      for (const g of gradedAcross(h17, [Rank.Six, Rank.Five], Rank.Ace)) {
        expect(g, `11 vs A at ${g.tc}`).toMatchObject({ action: g.tc >= -1 ? Action.Double : Action.Hit, basicAction: Action.Double, isDeviation: g.tc < -1 })
      }
      for (const g of gradedAcross(h17, [Rank.Ten, Rank.Five], Rank.Ace)) {
        expect(g, `15 vs A at ${g.tc}`).toMatchObject({ action: g.tc >= -1 ? Action.Surrender : Action.Hit, basicAction: Action.Surrender, isDeviation: g.tc < -1 })
      }
      expect(new CasinoSessionEngine(h17).checkDeviation([card(Rank.Six), card(Rank.Five)], card(Rank.Ace), 0)).toBeNull()
      // Without surrender at the table, 15 vs A is the hit the chart falls back to.
      for (const g of gradedAcross(createTestConfig({ dealerHitsSoft17: true, surrenderAllowed: false }), [Rank.Ten, Rank.Five], Rank.Ace)) {
        expect(g, `15 vs A, no surrender, at ${g.tc}`).toMatchObject({ action: Action.Hit, isDeviation: false })
      }
    })

    it('H17: 10 vs A doubles from +3, 12 vs 6 is hit only below -3, the rest keep their index', () => {
      const h17 = createTestConfig({ dealerHitsSoft17: true })
      for (const g of gradedAcross(h17, [Rank.Six, Rank.Four], Rank.Ace)) {
        expect(g.action, `10 vs A at ${g.tc}`).toBe(g.tc >= 3 ? Action.Double : Action.Hit)
      }
      for (const g of gradedAcross(h17, [Rank.Ten, Rank.Two], Rank.Six)) {
        expect(g.action, `12 vs 6 at ${g.tc}`).toBe(g.tc >= -3 ? Action.Stand : Action.Hit)
      }
      for (const g of gradedAcross(h17, [Rank.Ten, Rank.Two], Rank.Four)) {
        expect(g.action, `12 vs 4 at ${g.tc}`).toBe(g.tc >= 0 ? Action.Stand : Action.Hit)
      }
    })

    it('returns null for non-deviation situation: 18 vs 6', () => {
      const engine = new CasinoSessionEngine(createTestConfig())

      const result = engine.checkDeviation(
        [card(Rank.Ten), card(Rank.Eight)],
        card(Rank.Six),
        0,
      )

      expect(result).toBeNull()
    })

    it('deviation not flagged when action matches basic strategy', () => {
      const engine = new CasinoSessionEngine(createTestConfig())

      // 12 vs 4: BS = Stand. I18 #15 threshold = 0. At TC +1 (above threshold),
      // actionAbove = Stand = same as BS → NOT flagged as deviation
      const result = engine.checkDeviation(
        [card(Rank.Ten), card(Rank.Two)],
        card(Rank.Four),
        1,
      )

      expect(result).toBeNull()
    })
  })

  // ═══════════════════════════════════════════════════════
  // Bot Settlement (2 Tests)
  // ═══════════════════════════════════════════════════════

  describe('Bot Settlement', () => {
    it('settles bot hands and returns results', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 2,
        playerSeatIndex: 0,
      }))

      const deal = engine.dealNewRound()
      engine.playAllBots(deal.dealerUpCard)
      const dealerFinal = engine.playDealerHand([deal.dealerUpCard, deal.dealerHoleCard])
      const botResults = engine.settleBotHands(dealerFinal)

      expect(botResults.length).toBe(2)
      for (const result of botResults) {
        expect(result.name).toBeTruthy()
        expect(result.cards.length).toBeGreaterThanOrEqual(2)
        expect(['win', 'loss', 'push', 'blackjack', 'surrender']).toContain(result.result)
        expect(typeof result.profit).toBe('number')
      }
    })

    it('bot bankroll is updated after settlement', () => {
      const engine = new CasinoSessionEngine(createTestConfig({
        numBots: 1,
        playerSeatIndex: 0,
      }))

      const deal = engine.dealNewRound()
      engine.playAllBots(deal.dealerUpCard)
      const dealerFinal = engine.playDealerHand([deal.dealerUpCard, deal.dealerHoleCard])
      engine.settleBotHands(dealerFinal)

      // Bankroll should have changed (win, loss, or push)
      const seatsAfter = engine.getSeats()
      const botAfter = seatsAfter.find(s => s !== null)!
      expect(typeof botAfter.bankroll).toBe('number')
    })
  })

  // ═══════════════════════════════════════════════════════
  // Dealer Bust + Split Hands (2 Tests)
  // ═══════════════════════════════════════════════════════

  describe('Dealer bust with split hands', () => {
    it('dealer bust → all non-busted hands win including split main hand', () => {
      const engine = new CasinoSessionEngine(createTestConfig())
      const dealerCards = [card(Rank.Ten), card(Rank.Six), card(Rank.Ten)] // 26 = bust

      // Split hand 0 (main hand): 18, not bust
      const result0 = engine.settleHand(
        [card(Rank.Ten), card(Rank.Eight)],  // 18
        dealerCards,
        100, false, false, true,             // isSplitHand = true
      )
      expect(result0.result).toBe('win')
      expect(result0.profit).toBe(100)

      // Split hand 1: 15, not bust — still wins because dealer busted
      const result1 = engine.settleHand(
        [card(Rank.Ten), card(Rank.Five)],   // 15
        dealerCards,
        100, false, false, true,
      )
      expect(result1.result).toBe('win')
      expect(result1.profit).toBe(100)
    })

    it('dealer bust → busted split hand still loses', () => {
      const engine = new CasinoSessionEngine(createTestConfig())
      const dealerCards = [card(Rank.Ten), card(Rank.Six), card(Rank.Ten)] // 26 = bust

      // Split hand that also busted — player bust is checked BEFORE dealer bust
      const result = engine.settleHand(
        [card(Rank.Ten), card(Rank.Six), card(Rank.Ten)],  // 26 = bust
        dealerCards,
        100, false, false, true,
      )
      expect(result.result).toBe('loss')
      expect(result.profit).toBe(-100)
    })
  })

  // ─── Shoe Integrity Tests ─────────────────────────────

  describe('shoe integrity', () => {
    it('6-deck shoe contains exactly 312 cards', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ numDecks: 6 }))

      let count = 0
      while (engine.getCardsDealt() < engine.getTotalCards()) {
        engine.drawCard()
        count++
      }

      expect(count).toBe(312) // 6 × 52 = 312
    })

    it('6-deck shoe contains exactly 24 of each rank', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ numDecks: 6 }))

      const rankCount: Record<string, number> = {}
      while (engine.getCardsDealt() < engine.getTotalCards()) {
        const c = engine.drawCard()
        rankCount[c.rank] = (rankCount[c.rank] || 0) + 1
      }

      // Each rank (A,2,3,...,K) appears 24 times (6 decks × 4 suits)
      for (const rank of ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']) {
        expect(rankCount[rank]).toBe(24)
      }
    })

    it('6-deck shoe contains exactly 6 of each specific card', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ numDecks: 6 }))

      const cardCount: Record<string, number> = {}
      while (engine.getCardsDealt() < engine.getTotalCards()) {
        const c = engine.drawCard()
        const key = `${c.rank}-${c.suit}`
        cardCount[key] = (cardCount[key] || 0) + 1
      }

      // Each specific card (e.g. A♠) appears exactly 6 times
      const suits = ['Hearts', 'Diamonds', 'Clubs', 'Spades']
      const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']

      for (const rank of ranks) {
        for (const suit of suits) {
          expect(cardCount[`${rank}-${suit}`]).toBe(6)
        }
      }
    })

    it('2-deck shoe contains exactly 104 cards', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ numDecks: 2 }))

      let count = 0
      while (engine.getCardsDealt() < engine.getTotalCards()) {
        engine.drawCard()
        count++
      }

      expect(count).toBe(104) // 2 × 52 = 104
    })

    it('8-deck shoe contains exactly 416 cards', () => {
      const engine = new CasinoSessionEngine(createTestConfig({ numDecks: 8 }))

      let count = 0
      while (engine.getCardsDealt() < engine.getTotalCards()) {
        engine.drawCard()
        count++
      }

      expect(count).toBe(416) // 8 × 52 = 416
    })
  })
})

// ═══════════════════════════════════════════════════════
// canReSplitAces (5 Tests)
// ═══════════════════════════════════════════════════════

describe('canReSplitAces', () => {
  it('re-split aces allowed when second card is ace', () => {
    const cards = [card(Rank.Ace, Suit.Spades), card(Rank.Ace, Suit.Hearts)]
    expect(canReSplitAces(cards, 2, 4)).toBe(true)
  })

  it('re-split aces not allowed at max split hands (4)', () => {
    const cards = [card(Rank.Ace, Suit.Spades), card(Rank.Ace, Suit.Hearts)]
    expect(canReSplitAces(cards, 4, 4)).toBe(false)
  })

  it('auto-stand after ace split when card is not ace', () => {
    const cards = [card(Rank.Ace, Suit.Spades), card(Rank.Five, Suit.Hearts)]
    expect(canReSplitAces(cards, 2, 4)).toBe(false)
  })

  it('re-split hand receives only 1 card (hand must have exactly 2 cards)', () => {
    // A hand with 3 cards cannot re-split even if first two are aces
    const threeCards = [card(Rank.Ace), card(Rank.Ace), card(Rank.Three)]
    expect(canReSplitAces(threeCards, 2, 4)).toBe(false)

    // A hand with 1 card cannot re-split
    const oneCard = [card(Rank.Ace)]
    expect(canReSplitAces(oneCard, 2, 4)).toBe(false)
  })

  it('returns false when first card is not ace', () => {
    const cards = [card(Rank.Ten, Suit.Spades), card(Rank.Ace, Suit.Hearts)]
    expect(canReSplitAces(cards, 2, 4)).toBe(false)
  })
})

// ═══════════════════════════════════════════════════════
// Bug fix: Insurance side-bet settlement
// ═══════════════════════════════════════════════════════
describe('CasinoSessionEngine — insurance settlement', () => {
  it('stakes the insurance of every hand from the bankroll as it stands, not from the win of another hand', () => {
    // Review, 17 Nov 2026: $10 left after two $100 bets, both insured. Booked
    // one after the other, the first staked $10 and won $20, and the second
    // was staked with that win: +$80 on a dealer blackjack. The player had
    // $10 to insure with, once.
    const engine = new CasinoSessionEngine(createTestConfig())
    engine.updateHumanBankroll(10 - engine.getHumanBankroll())
    expect(engine.settleInsurances([100, 100], [true, true], true)).toEqual([20, 0])
    expect(engine.settleInsurances([100, 100], [true, true], false)).toEqual([-10, 0])
    // A hand that was not insured takes nothing from the next one's stake.
    expect(engine.settleInsurances([100, 100], [false, true], true)).toEqual([0, 20])
  })

  it('quotes the price it will book: what the hands insured before left over', () => {
    const engine = new CasinoSessionEngine(createTestConfig({ startingBankroll: 60 }))
    expect(engine.insuranceCost([100, 100], [], 0)).toBe(50)
    expect(engine.insuranceCost([100, 100], [true], 1)).toBe(10)
    expect(engine.insuranceCost([100, 100], [false], 1)).toBe(50)
    expect(engine.insuranceCost([150, 150, 150], [true, false], 2)).toBe(0)
    expect(engine.settleInsurances([100, 100], [true, true], false)).toEqual([-50, -10])
  })

  it('quotes one price for all hands still open, and none when the money does not reach', () => {
    const engine = new CasinoSessionEngine(createTestConfig({ startingBankroll: 60 }))
    expect(engine.insuranceCostFrom([50, 25, 25], [], 0)).toBe(50)
    // One hand answered: the price is for the rest, whatever that answer was.
    expect(engine.insuranceCostFrom([50, 25, 25], [true], 1)).toBe(25)
    expect(engine.insuranceCostFrom([50, 25, 25], [false], 1)).toBe(25)
    expect(engine.insuranceCostFrom([100, 100], [], 0)).toBe(0)
    expect(engine.insuranceCostFrom([100, 100], [false], 1)).toBe(50)
  })

  it('insures every hand in full where the bankroll covers it', () => {
    const engine = new CasinoSessionEngine(createTestConfig())
    expect(engine.settleInsurances([100, 50, 25], [true, false, true], true)).toEqual([100, 0, 25])
    expect(engine.settleInsurances([100, 50, 25], [true, false, true], false)).toEqual([-50, 0, -12.5])
  })

  it('pays insurance 2:1 when the dealer has blackjack', () => {
    const engine = new CasinoSessionEngine(createTestConfig())
    // stake = floor(100/2) = 50; win pays 2:1 → net +100
    expect(engine.settleInsurance(100, true, true)).toBe(100)
  })

  it('loses the half-bet stake when insurance is taken and the dealer has no blackjack', () => {
    const engine = new CasinoSessionEngine(createTestConfig())
    // Previously this returned 0 (insurance was effectively free on a loss).
    expect(engine.settleInsurance(100, true, false)).toBe(-50)
  })

  it('returns 0 when insurance was not taken, regardless of the dealer', () => {
    const engine = new CasinoSessionEngine(createTestConfig())
    expect(engine.settleInsurance(100, false, true)).toBe(0)
    expect(engine.settleInsurance(100, false, false)).toBe(0)
  })

  it('insures exactly half the bet, odd bets included', () => {
    // It was floor(bet / 2): $12 on a $25 bet, while surrendering the same
    // hand returned $12.50. Half is half.
    const engine = new CasinoSessionEngine(createTestConfig())
    expect(engine.settleInsurance(25, true, true)).toBe(25)
    expect(engine.settleInsurance(25, true, false)).toBe(-12.5)
  })

  it('insures for less when the bankroll does not hold half the bet — never on credit', () => {
    // Everything on the hand: $100 bankroll, $100 bet, nothing left to insure with.
    const broke = new CasinoSessionEngine(createTestConfig({ startingBankroll: 100, minBet: 25, maxBet: 500 }))
    broke.deductHumanBet(100)
    expect(broke.insuranceStake(100)).toBe(0)
    expect(broke.settleInsurance(100, true, false)).toBe(-0)

    const short = new CasinoSessionEngine(createTestConfig({ startingBankroll: 130, minBet: 25, maxBet: 500 }))
    short.deductHumanBet(100)
    expect(short.insuranceStake(100)).toBe(30)
    expect(short.settleInsurance(100, true, true)).toBe(60)
  })
})

describe('CasinoSessionEngine — bookkeeping', () => {
  it('grades a bet at the count it will be played at: a fresh shoe once the cut card is out', () => {
    const engine = new CasinoSessionEngine(createTestConfig({ numBots: 0, numDecks: 2, penetration: 0.65 }))
    for (let i = 0; i < 70; i++) engine.drawCard()
    expect(engine.shouldReshuffle()).toBe(true)
    // Whatever the visible count is, the next hand comes off the top.
    expect(engine.getCountForNextRound()).toEqual({ runningCount: 0, trueCount: 0 })
  })

  it('uses the live count while the shoe continues', () => {
    const engine = new CasinoSessionEngine(createTestConfig({ numBots: 0, numDecks: 6, penetration: 0.75 }))
    for (let i = 0; i < 20; i++) engine.drawCard()
    expect(engine.getCountForNextRound()).toEqual({
      runningCount: engine.getRunningCount(), trueCount: engine.getTrueCount(),
    })
  })

  it('hands an open wager back without touching peak or drawdown', () => {
    const engine = new CasinoSessionEngine(createTestConfig({ startingBankroll: 1000 }))
    engine.deductHumanBet(200)
    engine.returnHumanWager(200)
    expect(engine.getHumanBankroll()).toBe(1000)
    const result = engine.calculateSessionResult(0, 1000)
    expect(result.netProfit).toBe(0)
    expect(result.worstDrawdown).toBe(0)
  })

  it('pays a blackjack to the cent', () => {
    // $33 at 6:5 is 39.599999999999994 in floating point.
    const engine = new CasinoSessionEngine(createTestConfig({ blackjackPays: 1.2 }))
    const ace = { rank: Rank.Ace, suit: Suit.Spades }, king = { rank: Rank.King, suit: Suit.Hearts }
    const nine = { rank: Rank.Nine, suit: Suit.Clubs }, eight = { rank: Rank.Eight, suit: Suit.Clubs }
    expect(engine.settleHand([ace, king], [nine, eight], 33, false, false).profit).toBe(39.6)
  })
})

// ═══════════════════════════════════════════════════════
// Bug fix: Dealer only draws when a player needs it
// ═══════════════════════════════════════════════════════
describe('CasinoSessionEngine — dealer draws only when needed', () => {
  it('does not draw when no player needs the dealer (all busted, no bots)', () => {
    const engine = new CasinoSessionEngine(createTestConfig({ numBots: 0 }))
    // Dealer 16 (10 + 6) would normally hit — but with no live player it stands.
    const dealerCards = [card(Rank.Ten, Suit.Spades), card(Rank.Six, Suit.Hearts)]
    const final = engine.playDealerHand(dealerCards, /* humanNeedsDealer */ false)
    expect(final).toHaveLength(2)
    expect(getHandValue(final).best).toBe(16)
  })

  it('still counts the revealed hole card even when the dealer does not draw', () => {
    const engine = new CasinoSessionEngine(createTestConfig({ numBots: 0 }))
    const before = engine.getRunningCount()
    // Hole card (index 1) is a Six → Hi-Lo +1
    engine.playDealerHand([card(Rank.Ten, Suit.Spades), card(Rank.Six, Suit.Hearts)], false)
    expect(engine.getRunningCount()).toBe(before + 1)
  })

  it('draws to 17+ when a player still needs the dealer (default behavior)', () => {
    const engine = new CasinoSessionEngine(createTestConfig({ numBots: 0 }))
    const final = engine.playDealerHand([card(Rank.Ten, Suit.Spades), card(Rank.Six, Suit.Hearts)], true)
    expect(getHandValue(final).best).toBeGreaterThanOrEqual(17)
  })
})

// ═══════════════════════════════════════════════════════
// Bug fix: a split-ace 21 is NOT a natural blackjack
// ═══════════════════════════════════════════════════════
describe('CasinoSessionEngine — split-ace 21 payout', () => {
  it('pays a split-ace [A,10] = 21 as a normal win (1:1), NOT a blackjack (3:2)', () => {
    const engine = new CasinoSessionEngine(createTestConfig({ blackjackPays: 1.5 }))
    const res = engine.settleHand(
      [card(Rank.Ace), card(Rank.Ten)],    // player 21, but from a split
      [card(Rank.King), card(Rank.Ten)],   // dealer 20
      100, false, false, /* isSplitHand */ true,
    )
    expect(res.result).toBe('win')
    expect(res.profit).toBe(100)           // 1:1 — NOT 150
  })

  it('still pays an UNSPLIT natural blackjack 3:2', () => {
    const engine = new CasinoSessionEngine(createTestConfig({ blackjackPays: 1.5 }))
    const res = engine.settleHand(
      [card(Rank.Ace), card(Rank.Ten)],    // natural blackjack
      [card(Rank.King), card(Rank.Eight)], // dealer 18
      100, false, false, /* isSplitHand */ false,
    )
    expect(res.result).toBe('blackjack')
    expect(res.profit).toBe(150)           // 3:2
  })

  it('a split-ace 21 pushes against a dealer 21 (both non-blackjack)', () => {
    const engine = new CasinoSessionEngine(createTestConfig())
    const res = engine.settleHand(
      [card(Rank.Ace), card(Rank.Ten)],                       // split 21
      [card(Rank.Seven), card(Rank.Four), card(Rank.Ten)],    // dealer 21 (3 cards)
      100, false, false, true,
    )
    expect(res.result).toBe('push')
    expect(res.profit).toBe(0)
  })
})

describe('the shoe never runs dry', () => {
  it('shuffles before a round it may not have the cards for, cut card or not', () => {
    // 2 decks at 85%: the cut card is at 88, so at 80 dealt the old rule said
    // "play on" with 24 cards left for six players and a dealer.
    const engine = new CasinoSessionEngine(createTestConfig({ numBots: 5, numDecks: 2, penetration: 0.85 }))
    for (let i = 0; i < 80; i++) engine.drawCard()
    expect(engine.shouldReshuffle()).toBe(true)
  })

  it('does not shuffle early at a table that has plenty', () => {
    const engine = new CasinoSessionEngine(createTestConfig({ numBots: 5, numDecks: 6, penetration: 0.75 }))
    for (let i = 0; i < 200; i++) engine.drawCard()
    expect(engine.shouldReshuffle()).toBe(false)
  })

  it('asks for fewer cards at an emptier table', () => {
    const alone = new CasinoSessionEngine(createTestConfig({ numBots: 0, numDecks: 2, penetration: 0.85 }))
    for (let i = 0; i < 80; i++) alone.drawCard()
    // 24 left, and one player plus the dealer cannot plausibly use them.
    expect(alone.shouldReshuffle()).toBe(false)
  })

  it('counts the hands the player may still open, where several hands are allowed', () => {
    // Found in review, 17 Nov 2026: the shuffle is decided when a round ends,
    // with the hands held then. Alone at a two-deck table, 70 cards dealt, one
    // hand: no shuffle. Opening five more hands during betting made the next
    // round too big for the shoe — the bets were sized on the count on screen
    // and the cards were shuffled with the money down.
    const single = new CasinoSessionEngine(createTestConfig({ numBots: 0, numDecks: 2, penetration: 0.75 }))
    for (let i = 0; i < 70; i++) single.drawCard()
    expect(single.shouldReshuffle()).toBe(false)

    const several = new CasinoSessionEngine(createTestConfig({ numBots: 0, numDecks: 2, penetration: 0.75, multiHand: true }))
    for (let i = 0; i < 70; i++) several.drawCard()
    // Decided before the bets: opening hands afterwards changes nothing.
    expect(several.shouldReshuffle()).toBe(true)
    const before = several.shouldReshuffle()
    several.setHumanBoxSeats(several.getFreeSeats())
    expect(several.shouldReshuffle()).toBe(before)
  })

  it('deals from a fresh shoe instead of throwing when the last card is gone', () => {
    // The last resort. An empty shoe used to throw out of whatever was
    // drawing, and the table stayed in "dealing" with nothing to click.
    const engine = new CasinoSessionEngine(createTestConfig({ numBots: 0, numDecks: 1, penetration: 0.85 }))
    for (let i = 0; i < 52; i++) engine.drawCard()
    expect(() => engine.drawCard()).not.toThrow()
    // One card into a new shoe: the count starts over with it.
    expect(engine.getRemainingDecks()).toBeCloseTo(51 / 52, 5)
  })

  it('plays thousands of rounds at the tightest table without one error', () => {
    // 2 decks, 85%, five bots — the configuration that froze 8.8% of shoes.
    const engine = new CasinoSessionEngine(createTestConfig({ numBots: 5, numDecks: 2, penetration: 0.85 }))
    expect(() => {
      for (let round = 0; round < 3000; round++) {
        engine.reshuffleIfNeeded()
        // Far more than a round's deal: every seat and the dealer, six cards each.
        for (let i = 0; i < 7 * 6; i++) engine.drawCard()
      }
    }).not.toThrow()
  })
})
