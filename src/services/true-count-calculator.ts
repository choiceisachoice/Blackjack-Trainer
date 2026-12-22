import { calculateTrueCount } from '../engine/counting/counting-engine'
import { BET_RAMP, rampStepIndex } from '../engine/betting/bet-ramp'

/**
 * The public true-count calculator (`/true-count-calculator`), apart from
 * the screen.
 *
 * The arithmetic is the engine's, not a copy: `calculateTrueCount` divides
 * the running count by the decks left and rounds to the nearest half — the
 * convention the trainer grades with everywhere — and the bet is read off
 * the one bet ramp the chapter, the drill and the table share
 * (`engine/betting/bet-ramp.ts`), which floors the true count first. What
 * this module adds is what a form needs: reading what was typed, refusing
 * what cannot be a shoe (less than a quarter of a deck left, more cards seen
 * than that leaves), and turning cards seen into decks left.
 */

/** The most decks a shoe in the calculator may hold: eight is the largest shoe dealt. */
export const MAX_DECKS = 8

/** The largest running count accepted, either sign; past this the input is a typo. */
export const MAX_RUNNING_COUNT = 200

/**
 * The fewest decks left the calculator divides by: a quarter of a deck, 13
 * cards. Below it the engine's own true count is zero
 * (`CasinoSessionEngine.getTrueCount`, `tableTrueCount`) because the quotient
 * stops meaning anything — with one card left a running count of +6 came out
 * as a true count of +312 and an "edge" of +155 %. No casino deals that deep.
 */
export const MIN_DECKS_LEFT = 0.25

/**
 * The true count, either sign, up to which the edge is stated. Half a percent
 * a point is a rule of thumb for the counts a shoe really reaches; past this
 * it would print edges nobody has.
 */
export const MAX_EDGE_TRUE_COUNT = 10

/**
 * The most cards that can have been dealt from a shoe and still leave
 * {@link MIN_DECKS_LEFT} to divide by.
 *
 * @param decksInShoe - Decks the shoe started with
 */
export function maxCardsSeen(decksInShoe: number): number {
  return Math.floor((decksInShoe - MIN_DECKS_LEFT) * 52)
}

/**
 * Whose game it is at the count, read off the edge the page prints — so the
 * sentence and the number under it cannot disagree: the house's below zero,
 * the player's once the ramp raises the bet, and about even in between (a
 * true count of +1 to +1.5: no longer the house's, not yet worth a raise).
 */
export type TrueCountLean = 'house' | 'even' | 'player'

/** The house edge off the top at a true count of 0, in percent, for the ramp's rules. */
const BASE_EDGE = -0.5
/** What each point of true count is worth, in percent. */
const EDGE_PER_POINT = 0.5

/** What the calculator is asked. */
export type TrueCountInput =
  | { mode: 'decks'; runningCount: number | null; decksRemaining: number | null }
  | { mode: 'cards'; runningCount: number | null; decksInShoe: number | null; cardsSeen: number | null }

/** The field a refused input is about. */
export type TrueCountField = 'runningCount' | 'decksRemaining' | 'decksInShoe' | 'cardsSeen'

/** Why an input was refused. */
export type TrueCountProblem = 'missing' | 'notWhole' | 'tooSmall' | 'tooLarge'

/** The calculator's answer. */
export type TrueCountResult =
  | {
    ok: true
    /** The true count, rounded to the nearest half — the trainer's convention. */
    trueCount: number
    /** Running count ÷ decks remaining, unrounded. */
    exact: number
    /** The decks left in the shoe the division used. */
    decksRemaining: number
    /** Index of the bet-ramp step the true count falls on (`BET_RAMP`). */
    rampStep: number
    /** Units of the table minimum the ramp bets. */
    units: number
    /**
     * The player's approximate edge in percent: −0.5 % plus 0.5 % per point of
     * true count. Null past ±{@link MAX_EDGE_TRUE_COUNT}, where the rule does not hold.
     */
    edgePercent: number | null
    /** Whose game it is, by the sign of that edge and the ramp. */
    lean: TrueCountLean
  }
  | { ok: false; field: TrueCountField; problem: TrueCountProblem }

/**
 * Read a number as a person types it: "2.5", "2,5", "−3" (a real minus),
 * "+4". Empty is null — not zero, so a cleared field is not a count of 0.
 *
 * @param text - What is in the field
 * @returns The number, or null for empty or unreadable text
 */
export function parseDecimal(text: string): number | null {
  if (isBlankNumber(text)) return null
  const n = Number(clean(text))
  return Number.isFinite(n) ? n : null
}

/** A typed number with the app's minus and a decimal comma made plain. */
function clean(text: string): string {
  return text.trim().replace(/[−–]/g, '-').replace(',', '.')
}

/**
 * Whether a field holds no number yet: empty, or only the sign or mark a
 * number starts with. `parseDecimal` answers null for that and for text it
 * cannot read ("1.5.2") alike; this tells the two apart, so a count that is
 * typed but unreadable is not answered with "enter a running count".
 *
 * @param text - What is in the field
 */
export function isBlankNumber(text: string): boolean {
  const cleaned = clean(text)
  return cleaned === '' || cleaned === '-' || cleaned === '+' || cleaned === '.'
}

/**
 * The decks still in the shoe after some cards have been dealt.
 *
 * @param decksInShoe - Decks the shoe started with
 * @param cardsSeen - Cards dealt since the shuffle
 */
export function decksLeft(decksInShoe: number, cardsSeen: number): number {
  return (decksInShoe * 52 - cardsSeen) / 52
}

/**
 * The true count for a running count and a shoe, with what it means for the bet.
 *
 * Refuses, naming the field: a missing number; a running count past
 * ±{@link MAX_RUNNING_COUNT}; less than {@link MIN_DECKS_LEFT} decks left;
 * more than {@link MAX_DECKS} decks; a fractional deck count or card count
 * where a whole number is meant; more cards seen than leave that quarter deck
 * ({@link maxCardsSeen}).
 *
 * @param input - Running count and decks remaining, or running count, decks in the shoe and cards seen
 */
export function computeTrueCount(input: TrueCountInput): TrueCountResult {
  const rc = input.runningCount
  if (rc === null || !Number.isFinite(rc)) return { ok: false, field: 'runningCount', problem: 'missing' }
  if (Math.abs(rc) > MAX_RUNNING_COUNT) return { ok: false, field: 'runningCount', problem: 'tooLarge' }

  let decks: number
  if (input.mode === 'decks') {
    const d = input.decksRemaining
    if (d === null || !Number.isFinite(d)) return { ok: false, field: 'decksRemaining', problem: 'missing' }
    if (d < MIN_DECKS_LEFT) return { ok: false, field: 'decksRemaining', problem: 'tooSmall' }
    if (d > MAX_DECKS) return { ok: false, field: 'decksRemaining', problem: 'tooLarge' }
    decks = d
  } else {
    const shoe = input.decksInShoe
    if (shoe === null || !Number.isFinite(shoe)) return { ok: false, field: 'decksInShoe', problem: 'missing' }
    if (!Number.isInteger(shoe)) return { ok: false, field: 'decksInShoe', problem: 'notWhole' }
    if (shoe < 1) return { ok: false, field: 'decksInShoe', problem: 'tooSmall' }
    if (shoe > MAX_DECKS) return { ok: false, field: 'decksInShoe', problem: 'tooLarge' }
    const seen = input.cardsSeen
    if (seen === null || !Number.isFinite(seen)) return { ok: false, field: 'cardsSeen', problem: 'missing' }
    if (!Number.isInteger(seen)) return { ok: false, field: 'cardsSeen', problem: 'notWhole' }
    if (seen < 0) return { ok: false, field: 'cardsSeen', problem: 'tooSmall' }
    if (seen > maxCardsSeen(shoe)) return { ok: false, field: 'cardsSeen', problem: 'tooLarge' }
    decks = decksLeft(shoe, seen)
  }

  const exact = rc / decks
  const trueCount = calculateTrueCount(rc, decks)
  const rampStep = rampStepIndex(trueCount)
  // `+ 0`: a rounded −0 is 0, so "about even" is not read as the house's.
  const edge = Math.round((BASE_EDGE + EDGE_PER_POINT * exact) * 10) / 10 + 0
  const lean: TrueCountLean = rampStep > 0 ? 'player' : edge >= 0 ? 'even' : 'house'
  return {
    ok: true,
    trueCount,
    exact,
    decksRemaining: decks,
    rampStep,
    units: BET_RAMP[rampStep].units,
    edgePercent: Math.abs(exact) > MAX_EDGE_TRUE_COUNT ? null : edge,
    lean,
  }
}

/**
 * A number as the page prints it: at most `digits` decimals, the locale's
 * decimal mark, a real minus.
 *
 * @param n - The number
 * @param locale - The reader's language
 * @param digits - Decimals at most
 */
export function formatDecimal(n: number, locale: string, digits = 2): string {
  const abs = Math.abs(n)
  let text: string
  try {
    text = new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(abs)
  } catch {
    text = String(Math.round(abs * 10 ** digits) / 10 ** digits)
  }
  const rounded = Math.round(abs * 10 ** digits)
  return n < 0 && rounded !== 0 ? `−${text}` : text
}

/** Re-exported for the page: the ramp the bet is read from. */
export { BET_RAMP }
