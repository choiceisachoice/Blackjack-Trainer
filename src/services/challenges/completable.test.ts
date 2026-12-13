import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { DailyChallengeEngine } from './daily-challenge'
import { WeeklyChallengeEngine } from './weekly-challenge'
import { CHALLENGE_POOL } from './challenge-pool'
import { WEEKLY_CHALLENGE_POOL } from './weekly-challenge-pool'
import { RECORDED_MODES, isReachable, openableModeCount } from './challenge-selection'
import type { TrainingMode, TrainingSessionResult } from '../stats-types'
import { CountingSystemId } from '../../engine/counting/types'
import { dayKey } from '../date-utils'

/**
 * Every challenge must be winnable from what the app writes down.
 *
 * Three were not, and each engine test passed all the same, because the tests
 * fed sessions the app never records: a Speed Drill with `totalQuestions: 20`
 * (it records one per ROUND), a casino table with a `bestStreak` (it records
 * 0 and keeps the run in its details), and seven different modes (five exist).
 *
 * So the sessions here are built by one factory per mode that mirrors the
 * code that records it, the mode list is checked against that code, and each
 * challenge is then given an excellent day (or week) of such sessions. A
 * challenge that still stands open is one nobody can finish.
 */

const ALL_ACCESS = { stage: null, isPro: true } as const

// ── The modes that are recorded, read from the code that records ──────

const sources = import.meta.glob<string>('../../{components,hooks}/**/*.{ts,tsx}', {
  query: '?raw', import: 'default', eager: true,
})

function modesTheAppRecords(): TrainingMode[] {
  const found = new Set<string>()
  for (const [path, text] of Object.entries(sources)) {
    if (/\.test\.tsx?$/.test(path)) continue
    for (const m of text.matchAll(/useSessionSave\(\s*'(\w+)'/g)) found.add(m[1])
    // The casino table has no drill hook; it calls the store itself.
    if (/recordSession\(\{/.test(text)) {
      for (const m of text.matchAll(/recordSession\(\{\s*mode:\s*'(\w+)'/g)) found.add(m[1])
    }
  }
  return [...found].sort() as TrainingMode[]
}

// ── One factory per mode, shaped like the real record ─────────────────

let seq = 0
function base(mode: TrainingMode, at: Date, questions: number, right: number, seconds: number, streak: number) {
  return {
    id: `s${seq++}`, mode, timestamp: at.toISOString(), countingSystem: CountingSystemId.HiLo,
    durationSeconds: seconds, totalQuestions: questions, correctAnswers: right,
    accuracy: questions > 0 ? right / questions : 0, bestStreak: streak,
  }
}

/** SpeedDrill.tsx: one question per round; the whole sitting at one speed. */
function speedDrill(at: Date, rounds = 3, speedMs = 500, cards = 20): TrainingSessionResult {
  const seconds = Math.round(rounds * ((cards * speedMs) / 1000 + 4))
  return {
    ...base('speedDrill', at, rounds, rounds, seconds, rounds),
    details: { type: 'speedDrill', cardsPerRound: cards, speedMs, rcErrors: Array.from({ length: rounds }, () => 0) },
  }
}

/** DeviationTraining.tsx (Flashcards, "Deviations"): one question per card, each under its deviation's name. */
function flashcards(at: Date, cardsShown = 40): TrainingSessionResult {
  return {
    ...base('deviationFlashCards', at, cardsShown, cardsShown, cardsShown * 4, cardsShown),
    details: { type: 'deviationFlashCards', deviationSet: 'all', perDeviation: { '16 vs 10': { correct: cardsShown, incorrect: 0 } } },
  }
}

/** BetSpread.tsx: one question per bet. */
function betSpread(at: Date, questions = 20): TrainingSessionResult {
  return {
    ...base('betSpread', at, questions, questions, questions * 4, questions),
    details: { type: 'betSpread', questionMode: 'random', tcCorrect: 5, tcTotal: 5, betCorrect: questions, betTotal: questions },
  }
}

/** DeckEstimation.tsx: one question per estimate. */
function deckEstimation(at: Date, questions = 15): TrainingSessionResult {
  return {
    ...base('deckEstimation', at, questions, questions, questions * 4, questions),
    details: { type: 'deckEstimation', deckCount: 6, accuracyMode: 'half', quickFire: false, estimations: [] },
  }
}

/** record-session.ts: questions are graded decisions, `bestStreak` is always 0. */
function casino(at: Date, hands = 80): TrainingSessionResult {
  const decisions = hands * 2
  return {
    ...base('casinoSession', at, decisions, Math.round(decisions * 0.97), hands * 15, 0),
    details: {
      type: 'casinoSession', handsPlayed: hands, netProfit: 1500, overallScore: 95, grade: 'A',
      betAccuracy: 96, playAccuracy: 97, countAccuracy: 95, totalCountChecks: 8,
      deviationAccuracy: 90, numBots: 2, hadBlackjack: true, longestWinStreak: 10,
      splitAces: false, maxSplitHands: 2,
    },
  }
}

/** An excellent day: every mode, most more than once, nothing the app cannot record. */
function excellentDay(at: Date): TrainingSessionResult[] {
  return [
    speedDrill(at), speedDrill(at),
    flashcards(at), flashcards(at), flashcards(at), flashcards(at),
    betSpread(at), betSpread(at),
    deckEstimation(at),
    casino(at), casino(at),
  ]
}

describe('the fixtures stay honest', () => {
  it('RECORDED_MODES is exactly what the code records', () => {
    expect(modesTheAppRecords()).toEqual([...RECORDED_MODES].sort())
  })

  it('an excellent day uses recorded modes only, and all of them', () => {
    const modes = new Set(excellentDay(new Date(2026, 2, 25, 18)).map(s => s.mode))
    expect([...modes].sort()).toEqual([...RECORDED_MODES].sort())
  })
})

describe('every daily challenge can be completed', () => {
  const NOON = new Date(2026, 2, 25, 12, 0, 0)

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOON)
    localStorage.clear()
  })
  afterEach(() => vi.useRealTimers())

  it.each(CHALLENGE_POOL.map(c => [c.id, c] as const))('%s', (_id, challenge) => {
    localStorage.setItem('bjt_daily_challenge', JSON.stringify({
      current: { challengeId: challenge.id, date: dayKey(NOON), progress: 0, completed: false, completedAt: null },
      completedDates: [], totalCompleted: 0, totalXP: 0,
    }))
    const engine = new DailyChallengeEngine(ALL_ACCESS)
    expect(engine.getTodayChallenge().id).toBe(challenge.id)

    const played: TrainingSessionResult[] = []
    for (const session of excellentDay(NOON)) {
      played.push(session)
      engine.updateProgress(session, played)
    }
    expect(engine.getState().completed).toBe(true)
  })

  it('a challenge bound to a mode is bound to one that is recorded', () => {
    for (const c of [...CHALLENGE_POOL, ...WEEKLY_CHALLENGE_POOL]) {
      if (c.requiredMode) expect(RECORDED_MODES, c.id).toContain(c.requiredMode)
    }
  })
})

describe('every weekly challenge can be completed', () => {
  /** Monday 23 March 2026, local. */
  const day = (offset: number) => new Date(2026, 2, 23 + offset, 18, 0, 0)

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(day(0))
    localStorage.clear()
  })
  afterEach(() => vi.useRealTimers())

  it.each(WEEKLY_CHALLENGE_POOL.map(c => [c.id, c] as const))('%s', (_id, challenge) => {
    localStorage.setItem('bjt_weekly_challenges', JSON.stringify({
      current: { challengeId: challenge.id, weekId: dayKey(day(0)), progress: 0, completed: false, completedAt: null },
      completedWeeks: [], totalCompleted: 0, totalXP: 0,
    }))
    const engine = new WeeklyChallengeEngine(ALL_ACCESS)
    expect(engine.getThisWeekChallenge().id).toBe(challenge.id)

    const played: TrainingSessionResult[] = []
    const dailiesDone: string[] = []
    for (let d = 0; d < 7; d++) {
      vi.setSystemTime(day(d))
      // The daily challenge of that day, done: shown possible for each of
      // them by the block above.
      dailiesDone.push(dayKey(day(d)))
      localStorage.setItem('bjt_daily_challenge', JSON.stringify({
        current: { challengeId: 'warm_up', date: dayKey(day(d)), progress: 2, completed: true, completedAt: day(d).toISOString() },
        completedDates: dailiesDone, totalCompleted: dailiesDone.length, totalXP: 0,
      }))
      for (const session of excellentDay(day(d))) {
        played.push(session)
        engine.updateProgress(session, played)
      }
    }
    expect(engine.getState().completed).toBe(true)
  })

  it('"N different modes" never asks for more modes than exist', () => {
    for (const c of WEEKLY_CHALLENGE_POOL.filter(c => c.type === 'unique_modes')) {
      expect(c.target, c.id).toBeLessThanOrEqual(RECORDED_MODES.length)
    }
  })

  it('and is not drawn for an account that cannot open that many', () => {
    const free = { stage: null, isPro: false }
    expect(openableModeCount(free)).toBe(2)
    for (const c of WEEKLY_CHALLENGE_POOL.filter(c => c.type === 'unique_modes')) {
      expect(isReachable(c, free), c.id).toBe(c.target <= 2)
      expect(isReachable(c, ALL_ACCESS), c.id).toBe(true)
    }
  })
})
