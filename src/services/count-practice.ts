import { Shoe } from '../engine/shoe/shoe'
import { CountingEngine } from '../engine/counting/counting-engine'
import { Rank, Suit, type Card } from '../engine/shoe/types'
import { HI_LO, getCountValue } from '../engine/counting/counting-systems'

/**
 * The public running-count drill (`/card-counting-practice`), apart from the
 * screen: which round sizes and speeds it offers, the round itself, and the
 * grade.
 *
 * The round is dealt from the real shoe and counted by the real engine —
 * the same two classes the Speed Drill uses — so the count the page calls
 * right is the count the trainer would call right. Nothing here records
 * anything: no session, no XP, no request. The page is for strangers.
 */

/** Cards per round, as the page offers them. Short on purpose: a first try, not a session. */
export const PRACTICE_CARD_COUNTS = [15, 20, 30] as const

/** The round size a visitor gets without choosing. */
export const PRACTICE_DEFAULT_CARDS = 20

/** Decks in the shoe the round is dealt from — the trainer's default table. */
export const PRACTICE_DECKS = 6

/** One dealt round, with the count after every card. */
export interface PracticeRound {
  /** The cards, in dealing order. */
  cards: Card[]
  /** The Hi-Lo running count after each card. */
  runningAfter: number[]
  /** The running count before the first card (0: Hi-Lo is balanced). */
  startCount: number
  /** The running count after the last card — the answer. */
  finalCount: number
}

/**
 * Deal one round from a freshly shuffled six-deck shoe and count it with Hi-Lo.
 *
 * @param count - Cards in the round, 1 to 312; anything else is clamped
 * @returns The cards and the engine's running count after each
 */
export function dealPracticeRound(count: number): PracticeRound {
  const n = Math.max(1, Math.min(PRACTICE_DECKS * 52, Math.floor(Number.isFinite(count) ? count : PRACTICE_DEFAULT_CARDS)))
  const shoe = new Shoe({ numDecks: PRACTICE_DECKS, penetration: 0.75 })
  const engine = new CountingEngine(HI_LO, PRACTICE_DECKS)
  const startCount = engine.getRunningCount()
  const cards: Card[] = []
  const runningAfter: number[] = []
  for (let i = 0; i < n; i++) {
    const card = shoe.deal()
    cards.push(card)
    engine.processCard(card)
    runningAfter.push(engine.getRunningCount())
  }
  return { cards, runningAfter, startCount, finalCount: engine.getRunningCount() }
}

/** The most digits an answer may have: a round of 30 cards cannot leave ±30, and "999999" is a slip. */
export const PRACTICE_ANSWER_DIGITS = 3

/**
 * What the answer field keeps of what was typed, on this page: a Hi-Lo count
 * is a whole number, so a leading minus and up to
 * {@link PRACTICE_ANSWER_DIGITS} digits — nothing from a decimal mark on.
 *
 * The field is the Speed Drill's, which lets a decimal mark through for Wong
 * Halves; here "1.5" was accepted and graded ("you said +1.5 · 3.5 too low").
 *
 * @param raw - The field's text, cleaned by the drill's own filter or not
 * @returns The text to show: "", "−", "12", "−4"
 */
export function practiceDraft(raw: string): string {
  const text = raw.replace(/\s/g, '')
  const negative = /^[-−–]/.test(text)
  const digits = text.replace(/[.,].*$/, '').replace(/\D/g, '').slice(0, PRACTICE_ANSWER_DIGITS)
  return (negative ? '−' : '') + digits
}

/** The grade of one answer. */
export interface PracticeGrade {
  correct: boolean
  /** The answer minus the right count: positive is too high. */
  diff: number
}

/**
 * Grade an answer against the round's count. Hi-Lo counts are whole
 * numbers, so only the exact count is right.
 *
 * @param answer - What the visitor entered
 * @param round - The round they counted
 */
export function gradePracticeAnswer(answer: number, round: Pick<PracticeRound, 'finalCount'>): PracticeGrade {
  const diff = answer - round.finalCount
  return { correct: diff === 0, diff }
}

/** One card of the start screen's example, with its Hi-Lo value. */
export interface PracticeSample {
  card: Card
  /** The card's Hi-Lo value, read from the engine. */
  value: number
}

/**
 * The three cards the start screen shows before a round: one of each Hi-Lo
 * group, low, neutral and high, with the value the engine gives it.
 */
export const PRACTICE_SAMPLE: readonly PracticeSample[] = [
  { rank: Rank.Five, suit: Suit.Hearts },
  { rank: Rank.Eight, suit: Suit.Clubs },
  { rank: Rank.King, suit: Suit.Spades },
].map(card => ({ card, value: getCountValue(card, HI_LO) }))
