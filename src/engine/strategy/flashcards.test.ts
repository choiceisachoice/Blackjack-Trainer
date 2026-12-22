import { describe, it, expect } from 'vitest'
import { Action } from '../rules/types'
import { S17_STRATEGY, H17_STRATEGY } from './basic-strategy-tables'
import {
  resolveStrategyAction,
  handKindOf,
  lookupBasicAction,
  enabledActions,
  buildFlashSession,
  buildFocusFlashSession,
  buildRedoFlashSession,
  drillableDeviationNames,
  makeDeviationQuestion,
  isInsuranceQuestion,
  NO_INSURANCE,
  type FlashQuestion,
} from './flashcards'
import { deviationsFor } from './table-deviations'
import { ILLUSTRIOUS_18, FAB_4 } from '../counting/deviations'
import type { Deviation } from '../counting/types'
import type { StrategyTable } from './types'

describe('flashcards engine', () => {
  it('resolveStrategyAction maps conditional codes to primary actions', () => {
    expect(resolveStrategyAction('H')).toBe(Action.Hit)
    expect(resolveStrategyAction('S')).toBe(Action.Stand)
    expect(resolveStrategyAction('D')).toBe(Action.Double)
    expect(resolveStrategyAction('Ds')).toBe(Action.Double)
    expect(resolveStrategyAction('P')).toBe(Action.Split)
    expect(resolveStrategyAction('Rh')).toBe(Action.Surrender)
    expect(resolveStrategyAction('Rs')).toBe(Action.Surrender)
  })

  it('handKindOf classifies hard / soft / pair', () => {
    expect(handKindOf('16')).toBe('hard')
    expect(handKindOf('A,7')).toBe('soft')
    expect(handKindOf('8,8')).toBe('pair')
    expect(handKindOf('10,10')).toBe('pair')
    expect(handKindOf('A,A')).toBe('pair')
  })

  it('lookupBasicAction matches the S17 basic strategy table', () => {
    expect(lookupBasicAction('16', '10', S17_STRATEGY)).toBe(Action.Surrender) // Rh
    expect(lookupBasicAction('8,8', '10', S17_STRATEGY)).toBe(Action.Split)
    expect(lookupBasicAction('A,7', '9', S17_STRATEGY)).toBe(Action.Hit)
    expect(lookupBasicAction('11', '6', S17_STRATEGY)).toBe(Action.Double)
    expect(lookupBasicAction('13', '5', S17_STRATEGY)).toBe(Action.Stand)
    expect(lookupBasicAction('10,10', '6', S17_STRATEGY)).toBe(Action.Stand)
  })

  it('enabledActions offers split only for pairs and insurance only vs an Ace', () => {
    const pair: FlashQuestion = { handKind: 'pair', hand: '8,8', dealer: '10', trueCount: null, correctAction: Action.Split, basicAction: Action.Split, isDeviation: false, noSurrender: false }
    const hardVsAce: FlashQuestion = { handKind: 'hard', hand: '16', dealer: 'A', trueCount: null, correctAction: Action.Hit, basicAction: Action.Hit, isDeviation: false, noSurrender: false }
    expect(enabledActions(pair)[Action.Split]).toBe(true)
    expect(enabledActions(pair)[Action.Insurance]).toBe(false)
    expect(enabledActions(hardVsAce)[Action.Split]).toBe(false)
    expect(enabledActions(hardVsAce)[Action.Insurance]).toBe(true)
  })

  it('enabledActions hides surrender at a no-surrender table', () => {
    const q: FlashQuestion = { handKind: 'hard', hand: '16', dealer: '10', trueCount: 1, correctAction: Action.Stand, basicAction: Action.Hit, isDeviation: true, noSurrender: true }
    expect(enabledActions(q)[Action.Surrender]).toBe(false)
    expect(enabledActions({ ...q, noSurrender: false })[Action.Surrender]).toBe(true)
  })

  it('lookupBasicAction without surrender falls back to the second choice', () => {
    expect(lookupBasicAction('16', '10', S17_STRATEGY, false)).toBe(Action.Hit) // Rh → H
    expect(lookupBasicAction('15', '10', S17_STRATEGY, false)).toBe(Action.Hit)
    expect(lookupBasicAction('16', '9', S17_STRATEGY, false)).toBe(Action.Hit)
    expect(lookupBasicAction('13', '5', S17_STRATEGY, false)).toBe(Action.Stand) // untouched
  })

  it('sets the no-surrender stand indices at a no-surrender table, and only those', () => {
    // 15 v 10, 16 v 10 and 16 v 9 are surrendered by basic strategy; their
    // stand indices hold only where surrender is not offered.
    const session = buildFlashSession('deviations', 400)
    for (const q of session) {
      const standIndex = ['16 vs 10', '15 vs 10', '16 vs 9'].includes(q.deviationName!)
      expect(q.noSurrender).toBe(standIndex)
      if (standIndex) {
        expect(q.basicAction).toBe(Action.Hit)
        expect(q.correctAction).not.toBe(Action.Surrender)
      }
    }
    // The Fab 4 surrender plays stay at a table that offers surrender.
    expect(session.some(q => q.deviationName === '15 vs 10 (surrender)' && q.correctAction === Action.Surrender)).toBe(true)
  })

  it('buildFlashSession (basic) has no True Count and no consecutive repeats', () => {
    const session = buildFlashSession('basic', 25)
    expect(session).toHaveLength(25)
    for (const q of session) {
      expect(q.trueCount).toBeNull()
      expect(q.isDeviation).toBe(false)
    }
    for (let i = 1; i < session.length; i++) {
      const a = session[i], b = session[i - 1]
      expect(`${a.hand}|${a.dealer}`).not.toBe(`${b.hand}|${b.dealer}`)
    }
  })

  it('buildFlashSession (deviations) always includes a True Count', () => {
    const session = buildFlashSession('deviations', 20)
    expect(session).toHaveLength(20)
    for (const q of session) {
      expect(q.trueCount).not.toBeNull()
      expect(q.isDeviation).toBe(true)
    }
  })

  it('buildFlashSession (mixed) yields both kinds over a large sample', () => {
    const session = buildFlashSession('mixed', 50)
    expect(session).toHaveLength(50)
    expect(session.some(q => q.isDeviation)).toBe(true)
    expect(session.some(q => !q.isDeviation)).toBe(true)
  })

  describe('focus drill (the Analytics hand-off)', () => {
    it('drillableDeviationNames keeps known names, drops the rest, and dedupes', () => {
      expect(drillableDeviationNames(['16 vs 10', 'no such hand', 'Insurance', '16 vs 10']))
        .toEqual(['16 vs 10', 'Insurance'])
    })

    it('asks only the named hands, and each of them', () => {
      const names = ['16 vs 10', '15 vs 10', 'Insurance', '12 vs 3']
      const session = buildFocusFlashSession(names, 20)
      expect(session).toHaveLength(20)
      const asked = new Set<string>()
      for (const q of session) {
        expect(q.isDeviation).toBe(true)
        expect(q.trueCount).not.toBeNull()
        expect(names).toContain(q.deviationName)
        asked.add(q.deviationName!)
      }
      // A round-robin over 4 hands in 20 questions asks each exactly 5 times.
      expect(asked.size).toBe(4)
      for (const n of names) {
        expect(session.filter(q => q.deviationName === n)).toHaveLength(5)
      }
    })

    it('with a single hand, consecutive questions still differ by count', () => {
      const session = buildFocusFlashSession(['16 vs 10'], 12)
      expect(session).toHaveLength(12)
      for (let i = 1; i < session.length; i++) {
        expect(session[i].trueCount).not.toBe(session[i - 1].trueCount)
      }
    })

    it('a round of misses is those questions, each once, and nothing else', () => {
      const round = buildFlashSession('mixed', 20)
      const missed = [round[3], round[7], round[7], round[12], round[19]]
      const redo = buildRedoFlashSession(missed)
      // round[7] was missed twice and is asked once.
      const key = (q: typeof round[number]) => `${q.hand}|${q.dealer}|${q.trueCount ?? 'b'}`
      const expected = new Set(missed.map(key))
      expect(redo).toHaveLength(expected.size)
      expect(new Set(redo.map(key))).toEqual(expected)
      // The same questions, not look-alikes: same answer, same count.
      for (const q of redo) expect(missed).toContain(q)
      expect(buildRedoFlashSession([])).toEqual([])
    })

    it('is empty when nothing drillable was named, so the caller can fall back', () => {
      expect(buildFocusFlashSession(['no such hand'], 10)).toEqual([])
      expect(buildFocusFlashSession([], 10)).toEqual([])
    })

    it('grades the hand against the real deviation index', () => {
      // 16 vs 10 without surrender: stand at TC >= 0, otherwise hit.
      const session = buildFocusFlashSession(['16 vs 10'], 30)
      for (const q of session) {
        const expected = q.trueCount! >= 0 ? Action.Stand : Action.Hit
        expect(q.correctAction).toBe(expected)
        expect(q.basicAction).toBe(Action.Hit)
        expect(q.noSurrender).toBe(true)
      }
    })
  })
})

describe('8,8 against an Ace when the dealer hits soft 17', () => {
  it('is a surrender where the table offers it', () => {
    expect(lookupBasicAction('8,8', 'A', H17_STRATEGY)).toBe(Action.Surrender)
  })

  it('falls back to the split, not to a hit or a stand, where it does not', () => {
    expect(lookupBasicAction('8,8', 'A', H17_STRATEGY, false)).toBe(Action.Split)
  })

  it('stays a split when the dealer stands on soft 17', () => {
    expect(lookupBasicAction('8,8', 'A', S17_STRATEGY)).toBe(Action.Split)
  })

  it('leaves soft 17 against a 2 a hit under both rule sets', () => {
    expect(lookupBasicAction('A,6', '2', S17_STRATEGY)).toBe(Action.Hit)
    expect(lookupBasicAction('A,6', '2', H17_STRATEGY)).toBe(Action.Hit)
  })
})

/**
 * Every deviation, on both strategy tables, at every true count a card can
 * carry. A wrong "correct answer" is the worst thing a trainer can print, so
 * this goes over all of them rather than a sample: the insurance card was
 * graded "Hit" for two face-down cards until 12 Dec 2026, and under H17 two
 * indices contradicted the chart row shown beside them.
 */
describe('every deviation question is graded by its own index', () => {
  const ALL = [...ILLUSTRIOUS_18, ...FAB_4]
  const TABLES = [['S17', S17_STRATEGY], ['H17', H17_STRATEGY]] as const

  /** Many questions of one deviation: both sides of the index come up. */
  function questionsOf(dev: Deviation, table: StrategyTable): FlashQuestion[] {
    return Array.from({ length: 80 }, () => makeDeviationQuestion(table, dev))
  }

  it('covers 22 deviations: the Illustrious 18 and the Fab 4', () => {
    expect(ALL).toHaveLength(22)
  })

  it('insurance is a yes/no on the side bet: taken from +3, declined below, never a play', () => {
    const ins = ALL.find(d => d.playerHand === '*')!
    for (const [, table] of TABLES) {
      const qs = questionsOf(ins, table)
      expect(qs.some(q => q.trueCount! >= 3)).toBe(true)
      expect(qs.some(q => q.trueCount! < 3)).toBe(true)
      for (const q of qs) {
        expect(isInsuranceQuestion(q)).toBe(true)
        expect(q.correctAction).toBe(q.trueCount! >= 3 ? Action.Insurance : NO_INSURANCE)
        expect(q.basicAction).toBe(NO_INSURANCE)
        expect(q.deviationName).toBe('Insurance')
        const offered = enabledActions(q)
        expect(Object.entries(offered).filter(([, on]) => on).map(([a]) => a).sort())
          .toEqual([Action.Insurance, NO_INSURANCE].sort())
      }
    }
  })

  it.each(TABLES)('%s: every play deviation is right on both sides of its index, and its answer is offered', (_name, table) => {
    for (const dev of deviationsFor(table).filter(d => d.playerHand !== '*')) {
      for (const q of questionsOf(dev, table)) {
        const above = q.trueCount! >= dev.trueCountThreshold
        expect(q.correctAction, `${dev.name} at TC ${q.trueCount}`).toBe(above ? dev.actionAbove : dev.actionBelow)
        // The right answer is a button the learner can press, and a play.
        expect(enabledActions(q)[q.correctAction], `${dev.name}: ${q.correctAction} offered`).toBe(true)
        expect(q.correctAction).not.toBe(NO_INSURANCE)
        expect(q.correctAction).not.toBe(Action.Insurance)
        // "No insurance" is the insurance card's alone; and a play question
        // against an ace does not grade insurance wrong at a count where
        // taking it is right.
        expect(enabledActions(q)[NO_INSURANCE]).toBe(false)
        expect(enabledActions(q)[Action.Insurance]).toBe(false)
        // The basic play named in the explanation is this table's chart cell.
        expect(q.basicAction).toBe(lookupBasicAction(dev.playerHand, dev.dealerUpcard, table, !q.noSurrender))
      }
    }
  })

  it.each(TABLES)('%s: away from the index, the answer on the basic-strategy side is the chart’s own play', (_name, table) => {
    // Below a positive index (or from a negative one on) the card says "basic
    // strategy" — so that answer has to be what the chart row beside it shows.
    for (const dev of deviationsFor(table).filter(d => d.playerHand !== '*' && d.trueCountThreshold !== 0)) {
      for (const q of questionsOf(dev, table)) {
        const onBasicSide = dev.trueCountThreshold > 0 ? q.trueCount! < dev.trueCountThreshold : q.trueCount! >= dev.trueCountThreshold
        if (onBasicSide) expect(q.correctAction, `${dev.name} at TC ${q.trueCount}`).toBe(q.basicAction)
        else expect(q.correctAction, `${dev.name} at TC ${q.trueCount}`).not.toBe(q.basicAction)
      }
    }
  })

  it('asks all 22 under either rule, with the index of that rule', () => {
    for (const h17 of [false, true]) {
      const asked = new Set(buildFlashSession('deviations', 1200, h17).map(q => q.deviationName))
      expect(asked.size).toBe(22)
    }
    const at = (h17: boolean, tc: number) =>
      buildFocusFlashSession(['11 vs A'], 400, h17).find(q => q.trueCount === tc)?.correctAction
    // True count 0: S17 still hits 11 against an ace, H17 doubles it.
    expect(at(false, 0)).toBe(Action.Hit)
    expect(at(true, 0)).toBe(Action.Double)
    expect(at(true, -2)).toBe(Action.Hit)
  })

  it('a basic-strategy hand against an ace still offers insurance — as the thing basic strategy never takes', () => {
    const q: FlashQuestion = { handKind: 'hard', hand: '16', dealer: 'A', trueCount: null, correctAction: Action.Hit, basicAction: Action.Hit, isDeviation: false, noSurrender: false }
    expect(enabledActions(q)[Action.Insurance]).toBe(true)
    expect(enabledActions(q)[NO_INSURANCE]).toBe(false)
  })
})
