import { Action } from '../rules/types'
import type { StrategyTable } from './types'
import { S17_STRATEGY, H17_STRATEGY } from './basic-strategy-tables'
import type { Deviation } from '../counting/types'
import { deviationNamed, deviationsFor, handKindOf, isNoSurrenderIndex, lookupBasicAction } from './table-deviations'

export { deviationHoldsOn, handKindOf, lookupBasicAction, resolveStrategyAction } from './table-deviations'

/**
 * Flashcard training levels.
 * - `basic`      — Basic Strategy only (no counting): what to do at every hand.
 * - `deviations` — Count-based deviations only (harder): given a True Count, deviate or not.
 * - `mixed`      — A blend of both.
 */
export type FlashLevel = 'basic' | 'deviations' | 'mixed'

/**
 * The answer that declines the insurance side bet.
 *
 * It exists only on a flashcard: at the table, declining insurance is not a
 * play (the game engine's `Action` has no member for it, and gets none). The
 * insurance flashcard asks one yes/no question — take the side bet or not —
 * and this is its "no".
 */
export const NO_INSURANCE = 'NoInsurance' as const

/** What a flashcard can be answered with: a play, or declining insurance. */
export type FlashAnswer = Action | typeof NO_INSURANCE

/** A single flashcard question. */
export interface FlashQuestion {
  /** Whether the hand is a hard total, soft total, or pair. */
  handKind: 'hard' | 'soft' | 'pair'
  /** Display hand, e.g. "16", "A,7", "8,8", or "*" for Insurance. */
  hand: string
  /** Dealer upcard: "2".."10" or "A". */
  dealer: string
  /** True Count for deviation questions; `null` for basic-strategy questions. */
  trueCount: number | null
  /** The correct answer: a play, or — on the insurance card — taking or declining the side bet. */
  correctAction: FlashAnswer
  /** The plain Basic-Strategy answer (what you'd do without counting). */
  basicAction: FlashAnswer
  /** True when this is a count-based deviation question. */
  isDeviation: boolean
  /**
   * True when the question is set at a table without surrender. The stand
   * indices for 15 v 10, 16 v 10 and 16 v 9 only exist there: where late
   * surrender is offered, surrendering beats standing at every count.
   */
  noSurrender: boolean
  /** Internal name of the deviation (not shown to the user; used only for keys). */
  deviationName?: string
}

const DEALERS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'] as const

/**
 * Meaningful Basic-Strategy hands to drill. Trivial always-hit (5–8) and
 * always-stand (18–21) hard totals are excluded so every question is a real decision.
 */
const HARD_HANDS = ['9', '10', '11', '12', '13', '14', '15', '16', '17']
const SOFT_HANDS = ['A,2', 'A,3', 'A,4', 'A,5', 'A,6', 'A,7', 'A,8', 'A,9']
const PAIR_HANDS = ['2,2', '3,3', '4,4', '5,5', '6,6', '7,7', '8,8', '9,9', '10,10', 'A,A']

function rand(): number { return Math.random() }
function pick<T>(arr: readonly T[]): T { return arr[Math.floor(rand() * arr.length)] }

/**
 * Whether a question is the insurance card: any hand against an ace, where
 * the only decision is whether to take the side bet.
 */
export function isInsuranceQuestion(q: Pick<FlashQuestion, 'hand'>): boolean {
  return q.hand === '*'
}

/**
 * Which answers are offered as buttons for a given question.
 *
 * The insurance card offers its two answers and nothing else: no play can be
 * right or wrong for two cards nobody has seen. A count question about a
 * *play* against an ace does not offer insurance: at +3 and above taking it
 * is right as well, and a button that is graded wrong there would teach the
 * opposite. A basic-strategy hand against an ace keeps it, as the one thing
 * basic strategy never does.
 */
export function enabledActions(q: FlashQuestion): Record<FlashAnswer, boolean> {
  if (isInsuranceQuestion(q)) {
    return {
      [Action.Hit]: false,
      [Action.Stand]: false,
      [Action.Double]: false,
      [Action.Split]: false,
      [Action.Surrender]: false,
      [Action.Insurance]: true,
      [NO_INSURANCE]: true,
    }
  }
  const isPair = q.handKind === 'pair'
  const dealerAce = q.dealer === 'A'
  return {
    [Action.Hit]: true,
    [Action.Stand]: true,
    [Action.Double]: true,
    [Action.Split]: isPair,
    [Action.Surrender]: !q.noSurrender,
    [Action.Insurance]: dealerAce && q.trueCount === null,
    [NO_INSURANCE]: false,
  }
}

function makeBasicQuestion(table: StrategyTable): FlashQuestion {
  const kind = pick(['hard', 'soft', 'pair'] as const)
  const hand = kind === 'hard' ? pick(HARD_HANDS) : kind === 'soft' ? pick(SOFT_HANDS) : pick(PAIR_HANDS)
  const dealer = pick(DEALERS)
  const action = lookupBasicAction(hand, dealer, table)
  return { handKind: kind, hand, dealer, trueCount: null, correctAction: action, basicAction: action, isDeviation: false, noSurrender: false }
}

/**
 * Which of these names are deviations the flashcards can drill.
 *
 * The Analytics panel hands over the names it ranked; they came from earlier
 * sessions, so a name from a deviation that has since been renamed or removed
 * is possible and is simply dropped rather than failing the whole request.
 *
 * @param names - Deviation names as recorded in a session's `perDeviation`
 * @returns The subset that can be drilled, in the order given, without duplicates
 */
export function drillableDeviationNames(names: readonly string[]): string[] {
  return Array.from(new Set(names.filter(n => deviationNamed(n, false) !== undefined)))
}

/**
 * One deviation as a question, at a true count on either side of its index.
 *
 * The insurance card is a question about the side bet alone: its two answers
 * are taking it (from the index on) and declining it (below). It used to be
 * graded as a play — "Hit" was the only right answer below +3, for a hand of
 * two face-down cards.
 *
 * @param table - The strategy table the round is set on
 * @param dev - The deviation; a random one of the table's by default
 */
export function makeDeviationQuestion(table: StrategyTable, dev: Deviation = pick(deviationsFor(table))): FlashQuestion {
  const above = rand() < 0.5
  const tc = above
    ? dev.trueCountThreshold + Math.floor(rand() * 5)
    : dev.trueCountThreshold - 1 - Math.floor(rand() * 4)

  const isInsurance = dev.playerHand === '*'
  const hand = dev.playerHand
  const play = tc >= dev.trueCountThreshold ? dev.actionAbove : dev.actionBelow
  const correct: FlashAnswer = isInsurance ? (tc >= dev.trueCountThreshold ? Action.Insurance : NO_INSURANCE) : play
  const noSurrender = isNoSurrenderIndex(dev, table)
  const basic: FlashAnswer = isInsurance ? NO_INSURANCE : lookupBasicAction(hand, dev.dealerUpcard, table, !noSurrender)

  return {
    handKind: isInsurance ? 'hard' : handKindOf(hand),
    hand,
    dealer: dev.dealerUpcard,
    trueCount: tc,
    correctAction: correct,
    basicAction: basic,
    isDeviation: true,
    deviationName: dev.name,
    noSurrender,
  }
}

/** A stable key used to avoid two identical questions in a row. */
function questionKey(q: FlashQuestion): string {
  return `${q.hand}|${q.dealer}|${q.trueCount ?? 'b'}`
}

/**
 * Builds a finite flashcard session of the given length with no two identical
 * questions in a row.
 *
 * @param level - basic / deviations / mixed
 * @param count - number of questions
 * @param dealerHitsSoft17 - use the H17 strategy table when true
 */
export function buildFlashSession(level: FlashLevel, count: number, dealerHitsSoft17 = false): FlashQuestion[] {
  const table = dealerHitsSoft17 ? H17_STRATEGY : S17_STRATEGY
  const questions: FlashQuestion[] = []
  let prevKey = ''
  let guard = 0

  while (questions.length < count && guard < count * 50) {
    guard++
    const useDeviation = level === 'deviations' ? true : level === 'basic' ? false : rand() < 0.4
    const q = useDeviation ? makeDeviationQuestion(table) : makeBasicQuestion(table)
    const key = questionKey(q)
    if (key === prevKey) continue
    questions.push(q)
    prevKey = key
  }
  return questions
}

/**
 * Builds a session drilling only the named deviations.
 *
 * This is what "Drill these hands" on the Analytics page starts. The button
 * used to open the ordinary flashcards, which drew from every hand at random —
 * so a person who came to fix their 16 vs 10 saw it perhaps once in twenty
 * questions. Here every question is one of the named hands, with the count
 * sometimes above and sometimes below the index, and the hands take turns in
 * a shuffled cycle so a session of 20 over 5 hands asks each of them 4 times
 * rather than leaving one to chance.
 *
 * Names that are not drillable are ignored (see `drillableDeviationNames`). If
 * none remain, the session is empty and the caller should fall back to the
 * ordinary drill rather than start a session with nothing in it.
 *
 * @param names - Deviation names to drill, e.g. `['16 vs 10', 'Insurance']`
 * @param count - Number of questions
 * @param dealerHitsSoft17 - Use the H17 strategy table when true
 */
export function buildFocusFlashSession(names: readonly string[], count: number, dealerHitsSoft17 = false): FlashQuestion[] {
  const table = dealerHitsSoft17 ? H17_STRATEGY : S17_STRATEGY
  const devs = drillableDeviationNames(names).map(n => deviationNamed(n, dealerHitsSoft17)!)
  if (devs.length === 0) return []

  const questions: FlashQuestion[] = []
  let cycle: typeof devs = []
  let prevKey = ''
  let guard = 0

  while (questions.length < count && guard < count * 50) {
    guard++
    if (cycle.length === 0) cycle = shuffled(devs)
    const q = makeDeviationQuestion(table, cycle[cycle.length - 1])
    const key = questionKey(q)
    // With a single hand every question shares hand and dealer; only the count
    // can differ, and the retry below is what makes it differ.
    if (key === prevKey) continue
    cycle.pop()
    questions.push(q)
    prevKey = key
  }
  return questions
}

/**
 * Builds the round "Drill these hands" starts from a round's summary: the
 * questions that were missed, each once, in a new order.
 *
 * Exactly those — the same hand, dealer card and count — and no more. The
 * button used to start a whole new round of the chosen length on the missed
 * deviations (twenty questions for four misses), and offered nothing at all
 * for a missed basic-strategy hand. A learner who presses it wants to put
 * right what just went wrong, and then be done.
 *
 * A hand missed twice in the round is asked once.
 *
 * @param missed - The questions answered wrongly, in any order
 */
export function buildRedoFlashSession(missed: readonly FlashQuestion[]): FlashQuestion[] {
  const seen = new Set<string>()
  const unique = missed.filter(q => {
    const key = questionKey(q)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  return shuffled(unique)
}

/** A shuffled copy (Fisher–Yates). */
function shuffled<T>(arr: readonly T[]): T[] {
  const out = [...arr]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
