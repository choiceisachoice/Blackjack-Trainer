import { describe, it, expect } from 'vitest'
import { countSessions, minAnswersFor, provesAccuracy } from './accuracy-sample'

describe('provesAccuracy', () => {
  it('does not take three answers for a result', () => {
    expect(provesAccuracy({ mode: 'deviationFlashCards', totalQuestions: 3 })).toBe(false)
    expect(provesAccuracy({ mode: 'betSpread', totalQuestions: 9 })).toBe(false)
    expect(provesAccuracy({ mode: 'deckEstimation', totalQuestions: 10 })).toBe(true)
  })

  it('accepts a full run of the shortest length every drill offers', () => {
    // The setup screens offer 10 as their smallest session.
    for (const mode of ['deviationFlashCards', 'betSpread', 'deckEstimation'] as const) {
      expect(provesAccuracy({ mode, totalQuestions: 10 }), mode).toBe(true)
    }
  })

  it('keeps the Speed Drill at the save minimum — one answer is a whole shoe', () => {
    expect(minAnswersFor('speedDrill')).toBe(3)
    expect(provesAccuracy({ mode: 'speedDrill', totalQuestions: 3 })).toBe(true)
    expect(provesAccuracy({ mode: 'speedDrill', totalQuestions: 2 })).toBe(false)
  })

  it('leaves casino sessions to their own minimums', () => {
    expect(provesAccuracy({ mode: 'casinoSession', totalQuestions: 1 })).toBe(true)
  })

  it('never takes a "Drill these hands" round for a result, whatever its length', () => {
    // Twelve misses dealt again seconds after their answers were shown.
    const details = { type: 'deviationFlashCards', redo: true }
    expect(provesAccuracy({ mode: 'deviationFlashCards', totalQuestions: 12, details })).toBe(false)
    // The same round without the mark is an ordinary one.
    expect(provesAccuracy({ mode: 'deviationFlashCards', totalQuestions: 12, details: { type: 'deviationFlashCards' } })).toBe(true)
  })
})

describe('countSessions', () => {
  it('adds single Speed Drill rounds up, three to a session', () => {
    const round = { mode: 'speedDrill', totalQuestions: 1 } as const
    expect(countSessions([round, round])).toBe(0)
    expect(countSessions([round, round, round, round])).toBe(1)
    expect(countSessions([round, { mode: 'speedDrill', totalQuestions: 2 }])).toBe(1)
  })

  it('adds one- and two-question Flashcards rounds up the same way', () => {
    // "Drill these hands" after two misses is a recorded round of two.
    const two = { mode: 'deviationFlashCards', totalQuestions: 2 } as const
    const one = { mode: 'deviationFlashCards', totalQuestions: 1 } as const
    expect(countSessions([two])).toBe(0)
    expect(countSessions([two, one])).toBe(1)
    expect(countSessions([{ mode: 'deviationFlashCards', totalQuestions: 20 }, two])).toBe(1)
  })

  it('counts every other session as it is', () => {
    expect(countSessions([
      { mode: 'speedDrill', totalQuestions: 3 },
      { mode: 'casinoSession', totalQuestions: 1 },
      { mode: 'betSpread', totalQuestions: 3 },
    ])).toBe(3)
  })
})
