import { Action } from '../rules/types'
import type { StrategyAction, StrategyTable } from './types'
import { H17_STRATEGY } from './basic-strategy-tables'
import { ILLUSTRIOUS_18, ILLUSTRIOUS_18_H17, FAB_4, FAB_4_H17 } from '../counting/deviations'
import type { Deviation } from '../counting/types'

/**
 * Which count deviations apply at a table, given its basic strategy.
 *
 * The one place for that rule: the flashcards ask by it and the casino table
 * grades by it, so neither can contradict the chart.
 */

/** Every deviation the engine knows, Illustrious 18 first, with its S17 index. */
export const ALL_DEVIATIONS: readonly Deviation[] = [...ILLUSTRIOUS_18, ...FAB_4]

/** The same deviations with their H17 indices. */
const ALL_DEVIATIONS_H17: readonly Deviation[] = [...ILLUSTRIOUS_18_H17, ...FAB_4_H17]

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
 * Whether a deviation's index agrees with this strategy table.
 *
 * An index says "below it, play basic strategy" (or, for an index under zero,
 * "from it on"), so it only applies where the table's own chart agrees with
 * that side of it. An S17 index used under H17 once graded 11 v A as "Hit" at
 * a true count of 0, against the chart shown beside it. Each rule now has its
 * own indices, and the tests hold every one of them against its chart with
 * this. An index of exactly 0 is the chart's own tipping point and fits either
 * way.
 */
export function deviationHoldsOn(dev: Deviation, table: StrategyTable): boolean {
  if (dev.playerHand === '*') return true
  if (dev.trueCountThreshold === 0) return true
  const basic = lookupBasicAction(dev.playerHand, dev.dealerUpcard, table, !isNoSurrenderIndex(dev, table))
  return basic === (dev.trueCountThreshold > 0 ? dev.actionBelow : dev.actionAbove)
}

/**
 * The deviations that apply at a table with this strategy, with the indices
 * of its soft-17 rule. The same 22 hands under both rules, in the same order.
 *
 * @param table - The table's own basic strategy
 */
export function deviationsFor(table: StrategyTable): readonly Deviation[] {
  return table === H17_STRATEGY ? ALL_DEVIATIONS_H17 : ALL_DEVIATIONS
}

/**
 * One deviation by name, with the index it has at this table.
 *
 * @param name - The deviation's name, e.g. `16 vs 10`
 * @param dealerHitsSoft17 - The table's soft-17 rule
 */
export function deviationNamed(name: string, dealerHitsSoft17: boolean): Deviation | undefined {
  return (dealerHitsSoft17 ? ALL_DEVIATIONS_H17 : ALL_DEVIATIONS).find(d => d.name === name)
}
