import type { TrainingSessionResult } from '../stats-types'

/**
 * What a challenge reads off one recorded session.
 *
 * Kept apart from the engines because both of them need the same answers, and
 * because each answer has to come from a field the app really writes. Two
 * challenges were unwinnable for exactly that reason: the speed challenge
 * divided the length of a sitting by its number of *rounds* and called the
 * result "milliseconds per card", and the casino streak read `bestStreak`,
 * which the table always records as 0.
 */

/** Rounds a Speed Drill sitting needs before its speed counts. Also the minimum the app records. */
export const CLEAN_SPEED_ROUNDS = 3

/**
 * The card speed of a clean Speed Drill sitting, in ms per card, or null.
 *
 * "Clean" is the app's own verdict: every count of the sitting was accepted
 * (`correctAnswers === totalQuestions`, which already allows the half-point
 * tolerance of the fractional systems). A sitting is one speed — the drill
 * closes the session before it steps the speed — so `details.speedMs` is the
 * speed every card of it was shown at.
 */
export function cleanSpeedMs(session: TrainingSessionResult): number | null {
  if (session.mode !== 'speedDrill' || session.details.type !== 'speedDrill') return null
  if (session.totalQuestions < CLEAN_SPEED_ROUNDS) return null
  if (session.correctAnswers < session.totalQuestions) return null
  const { speedMs } = session.details
  return speedMs > 0 ? speedMs : null
}

/**
 * The longest run of the session: right answers in a drill, won hands at the
 * casino table. The table keeps its run in `details.longestWinStreak` and
 * writes `bestStreak: 0`, so reading `bestStreak` alone made every casino
 * streak challenge stand at zero for good.
 */
export function sessionStreak(session: TrainingSessionResult): number {
  if (session.details.type === 'casinoSession') {
    return Math.max(session.bestStreak, session.details.longestWinStreak)
  }
  return session.bestStreak
}

/**
 * How many deviations the session got right: the count questions, not every
 * flashcard.
 *
 * A round of "Basic strategy" or "Mixed" is recorded under the same mode as a
 * round of deviations, so its `correctAnswers` counts plain basic-strategy
 * hands too — ten of those finished "Answer 10 deviation questions
 * correctly" without one deviation having been asked. `perDeviation` holds an
 * entry per deviation asked and nothing else.
 */
export function correctDeviations(session: TrainingSessionResult): number {
  const { details } = session
  if (details.type !== 'deviationFlashCards' && details.type !== 'deviationAtTable') return 0
  return Object.values(details.perDeviation).reduce((sum, r) => sum + r.correct, 0)
}
