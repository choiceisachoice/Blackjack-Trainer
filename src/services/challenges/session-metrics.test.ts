import { describe, it, expect } from 'vitest'
import { cleanSpeedMs, correctDeviations, sessionStreak, CLEAN_SPEED_ROUNDS } from './session-metrics'
import type { TrainingSessionResult } from '../stats-types'
import { CountingSystemId } from '../../engine/counting/types'

/** A Speed Drill sitting the way `SpeedDrill.tsx` records one: one question per round. */
function drill(rounds: number, right: number, speedMs: number): TrainingSessionResult {
  return {
    id: 'd', mode: 'speedDrill', timestamp: new Date(2026, 2, 26, 12).toISOString(),
    countingSystem: CountingSystemId.HiLo,
    durationSeconds: rounds * 14, totalQuestions: rounds, correctAnswers: right,
    accuracy: right / rounds, bestStreak: right,
    details: { type: 'speedDrill', cardsPerRound: 20, speedMs, rcErrors: Array.from({ length: rounds }, (_, i) => (i < right ? 0 : 2)) },
  }
}

describe('cleanSpeedMs', () => {
  it('is the card speed of a sitting with every count right', () => {
    expect(cleanSpeedMs(drill(3, 3, 500))).toBe(500)
    expect(cleanSpeedMs(drill(5, 5, 1000))).toBe(1000)
  })

  it('is nothing when one count was wrong', () => {
    expect(cleanSpeedMs(drill(3, 2, 500))).toBeNull()
  })

  it('is nothing below the round minimum', () => {
    expect(cleanSpeedMs(drill(CLEAN_SPEED_ROUNDS - 1, CLEAN_SPEED_ROUNDS - 1, 500))).toBeNull()
  })

  it('does not depend on how long the sitting took', () => {
    // The old rule: duration / rounds. 42 s over 3 rounds read "14 000 ms".
    const slowHands = { ...drill(3, 3, 500), durationSeconds: 600 }
    expect(cleanSpeedMs(slowHands)).toBe(500)
  })

  it('ignores other modes', () => {
    const other: TrainingSessionResult = {
      ...drill(3, 3, 500), mode: 'betSpread',
      details: { type: 'betSpread', questionMode: 'A', tcCorrect: 0, tcTotal: 0, betCorrect: 3, betTotal: 3 },
    }
    expect(cleanSpeedMs(other)).toBeNull()
  })
})

describe('sessionStreak', () => {
  it('is the answer streak of a drill', () => {
    expect(sessionStreak(drill(6, 6, 1000))).toBe(6)
  })

  it('is the run of won hands at the casino table, which records bestStreak 0', () => {
    const table: TrainingSessionResult = {
      ...drill(3, 3, 500), mode: 'casinoSession', bestStreak: 0,
      details: {
        type: 'casinoSession', handsPlayed: 60, netProfit: 0, overallScore: 80, grade: 'B',
        betAccuracy: 80, playAccuracy: 80, countAccuracy: 80, deviationAccuracy: 80, numBots: 0,
        hadBlackjack: false, longestWinStreak: 7, splitAces: false, maxSplitHands: 1,
      },
    }
    expect(sessionStreak(table)).toBe(7)
  })
})

describe('correctDeviations', () => {
  const round = (perDeviation: Record<string, { correct: number; incorrect: number }>): TrainingSessionResult => ({
    ...drill(20, 18, 500), mode: 'deviationFlashCards',
    details: { type: 'deviationFlashCards', deviationSet: 'all', perDeviation },
  })

  it('counts the deviations answered right, not every card of the round', () => {
    expect(correctDeviations(round({ '16 vs 10': { correct: 2, incorrect: 1 }, Insurance: { correct: 3, incorrect: 0 } }))).toBe(5)
  })

  it('is zero for a round of basic strategy and for other modes', () => {
    expect(correctDeviations(round({}))).toBe(0)
    expect(correctDeviations(drill(6, 6, 500))).toBe(0)
  })
})
