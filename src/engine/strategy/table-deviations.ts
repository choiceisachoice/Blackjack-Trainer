import { Action } from '../rules/types'
import type { StrategyAction, StrategyTable } from './types'
import { S17_STRATEGY } from './basic-strategy-tables'
import { ILLUSTRIOUS_18, FAB_4 } from '../counting/deviations'
import type { Deviation } from '../counting/types'

/**
 * Which count deviations apply at a table, given its basic strategy.
 *
 * The one place for that rule: the flashcards ask by it and the casino table
 * grades by it, so neither can contradict the chart.
 */

/** Every deviation the engine knows, Illustrious 18 first. All are S17 indices. */
export const ALL_DEVIATIONS: readonly Deviation[] = [...ILLUSTRIOUS_18, ...FAB_4]

/** Resolves a conditional strategy code to the primary flashcard action. */
export function resolveStrategyAction(a: StrategyAction): Action {
  switch (a) {
    case 'H': return Action.Hit
    case 'S': return Action.Stand
    case 'D':
    case 'Ds': return Action.Double
    case 'P': return Action.Split
    case 'Rh':
    case 'Rs':
    case 'Rp': return Action.Surrender
  }
}

/** Classifies a hand string as hard total, soft total, or pair. */
export function handKindOf(hand: string): 'hard' | 'soft' | 'pair' {
  if (hand.includes(',')) {
    const [a, b] = hand.split(',')
    return a === b ? 'pair' : 'soft'
  }
  return 'hard'
}

/**
 * Looks up the Basic-Strategy action for a hand vs a dealer upcard.
 *
 * @param surrender - Whether the table offers late surrender; without it a
 *   surrender cell falls back to its second choice (Rh → Hit, Rs → Stand)
 */
export function lookupBasicAction(hand: string, dealer: string, table: StrategyTable, surrender = true): Action {
  const kind = handKindOf(hand)
  const sub = kind === 'pair' ? table.pairs : kind === 'soft' ? table.softTotals : table.hardTotals
  const raw = sub[hand]?.[dealer]
  if (!raw) return Action.Hit
  if (!surrender && raw === 'Rh') return Action.Hit
  if (!surrender && raw === 'Rs') return Action.Stand
  if (!surrender && raw === 'Rp') return Action.Split
  return resolveStrategyAction(raw)
}

/**
 * Whether a play index is set at a no-surrender table: an Illustrious 18 index
 * on a hand that basic strategy surrenders (see `FlashQuestion.noSurrender`).
 */
export function isNoSurrenderIndex(dev: Deviation, table: StrategyTable): boolean {
  return dev.playerHand !== '*' && dev.isIllustrious18
    && lookupBasicAction(dev.playerHand, dev.dealerUpcard, table) === Action.Surrender
}

/**
 * Whether a deviation's index holds on this strategy table.
 *
 * The indices are the S17 ones. An index says "below it, play basic strategy"
 * (or, for an index under zero, "from it on"), so it only applies where
 * the table's own chart agrees with that side of it. Under H17 the chart
 * already doubles 11 v A and surrenders 15 v A: used there with the S17
 * index, a flashcard and the casino table both graded "Hit" at a true count
 * of 0, against the chart shown beside it. Those indices are left out under
 * H17 — the chart's play stands at every count — rather than used wrongly. An
 * index of exactly 0 is the chart's own tipping point and fits either way.
 */
export function deviationHoldsOn(dev: Deviation, table: StrategyTable): boolean {
  if (dev.playerHand === '*') return true
  if (dev.trueCountThreshold === 0) return true
  const basic = lookupBasicAction(dev.playerHand, dev.dealerUpcard, table, !isNoSurrenderIndex(dev, table))
  return basic === (dev.trueCountThreshold > 0 ? dev.actionBelow : dev.actionAbove)
}

/**
 * The deviations that apply at a table with this strategy: every one under
 * S17, and under H17 those its chart agrees with (`deviationHoldsOn`).
 *
 * @param table - The table's own basic strategy
 */
export function deviationsFor(table: StrategyTable): readonly Deviation[] {
  return table === S17_STRATEGY ? ALL_DEVIATIONS : ALL_DEVIATIONS.filter(d => deviationHoldsOn(d, table))
}
