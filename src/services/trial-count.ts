import type { Card } from '../engine/shoe/types'
import { HI_LO, getCountValue } from '../engine/counting/counting-systems'
import { rampUnits } from '../engine/betting/bet-ramp'

/**
 * The count of the trial round: what a Hi-Lo counter would have in their head
 * after the ten hands, worked out from the cards that were dealt.
 *
 * The guest table plays on basic strategy and shows no count (`trial-table.ts`),
 * but the engine keeps one all the same — it counts every card as it becomes
 * visible, the dealer's hole card when it is turned. At the settlement every
 * card of the hand lies face up, so the count after the round is the Hi-Lo sum
 * of every card in every settled hand, the dealer's included. This module
 * recomputes it from the cards, so the reveal can say how it is made up; a
 * test holds it to the engine's own number for a played round.
 *
 * The true count is the engine's too: the running count over the decks still
 * in the shoe, rounded to the nearest half, and zero once less than a quarter
 * of a deck is left (`CasinoSessionEngine.getTrueCount`). What a counter does
 * with it comes from the one bet ramp (`engine/betting/bet-ramp.ts`), which
 * the casino table grades bets against.
 *
 * Pure: no state, no side effects. The guest table records nothing, and
 * neither does this.
 */

/** One settled hand: the player's hands (several after a split) and the dealer's cards as they lay. */
export interface DealtHand {
  playerHands: readonly (readonly Card[])[]
  dealerCards: readonly Card[]
}

/** Where the cards left in the shoe put the game, by the bet ramp. */
export type CountEdge = 'house' | 'even' | 'player'

/** The round's count, and what a counter would do with it. */
export interface RoundCount {
  /** Hi-Lo running count of every card dealt. */
  runningCount: number
  /** Cards dealt in the round. */
  cards: number
  /** Cards 2–6, each +1. */
  low: number
  /** Cards 7–9, each 0. */
  neutral: number
  /** Tens, faces and aces, each −1. */
  high: number
  /** Cards still in the shoe. */
  cardsLeft: number
  /** Decks still in the shoe, as a decimal. */
  decksLeft: number
  /** True count, rounded to the nearest 0.5 as the engine does. */
  trueCount: number
  /** The bet the ramp makes at this true count, in units of the table minimum. */
  units: number
  /** Whose game it is now: the ramp's bottom step is the house's (or even, at +1); above it the player's. */
  edge: CountEdge
}

/**
 * The engine's true count: running count over the decks left, to the nearest
 * half; zero when a quarter deck or less is left.
 *
 * @param runningCount - The running count
 * @param decksLeft - Decks still in the shoe
 */
export function tableTrueCount(runningCount: number, decksLeft: number): number {
  if (decksLeft <= 0.25) return 0
  // `+ 0` turns a rounded −0 into 0, so it is never written "−0".
  return Math.round((runningCount / decksLeft) * 2) / 2 + 0
}

/**
 * Count a round of the guest table.
 *
 * @param hands - The settled hands, in any order
 * @param numDecks - Decks in the shoe the round was dealt from (one shoe, no shuffle within ten hands)
 * @returns The running count, its make-up, the true count and the counter's bet
 */
export function countRound(hands: readonly DealtHand[], numDecks: number): RoundCount {
  let runningCount = 0
  let low = 0
  let neutral = 0
  let high = 0
  for (const hand of hands) {
    for (const card of [...hand.playerHands.flat(), ...hand.dealerCards]) {
      const value = getCountValue(card, HI_LO)
      runningCount += value
      if (value > 0) low += 1
      else if (value < 0) high += 1
      else neutral += 1
    }
  }
  const cards = low + neutral + high
  const cardsLeft = Math.max(0, numDecks * 52 - cards)
  const decksLeft = cardsLeft / 52
  const trueCount = tableTrueCount(runningCount, decksLeft)
  const units = rampUnits(trueCount)
  const step = Math.floor(trueCount)
  const edge: CountEdge = units > 1 ? 'player' : step >= 1 ? 'even' : 'house'
  return { runningCount, cards, low, neutral, high, cardsLeft, decksLeft, trueCount, units, edge }
}

/**
 * What the count field keeps of what is typed: one leading sign and up to
 * three digits — exactly what {@link parseCountAnswer} reads, so the only
 * text the field can hold that is not an answer is an empty one or a lone
 * sign. The minus is shown as the real one the reveal prints ("−2"); a plus
 * stays, because the steppers write "+3".
 *
 * The field used to take anything ("abc", "1.5", "1234") and answer with a
 * dimmed button and no word of why.
 *
 * @param raw - The field's text after a keystroke or a paste
 * @returns The text to show
 */
export function cleanCountAnswer(raw: string): string {
  const text = raw.replace(/\s/g, '')
  const sign = /^[-−–]/.test(text) ? '−' : text.startsWith('+') ? '+' : ''
  // A pasted "1.5" is 1, not 15: nothing from a decimal mark on.
  return sign + text.replace(/[.,].*$/, '').replace(/\D/g, '').slice(0, 3)
}

/**
 * Read a number a visitor typed as their count: "3", "+3", "-3", "−3"
 * (a typographic minus), with spaces around. Anything else is not an answer.
 *
 * @param raw - What was typed
 * @returns The whole number, or null
 */
export function parseCountAnswer(raw: string): number | null {
  const text = raw.trim().replace(/^[−–]/, '-')
  if (!/^[+-]?\d{1,3}$/.test(text)) return null
  return Number(text) + 0
}
