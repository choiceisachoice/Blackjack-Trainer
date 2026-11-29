import { describe, it, expect } from 'vitest'
import i18next from 'i18next'
import {
  lastSessionAt,
  daysSinceLastSession,
  deriveRhythm,
  rhythmMessage,
  CURRENT_DAYS,
  RUSTY_DAYS,
} from './training-rhythm'
import { CURRICULUM, deriveCurriculum, type StageId } from './curriculum'
import type { TrainingMode, TrainingSessionResult } from './stats-types'

const NOW = new Date('2026-07-23T12:00:00.000Z')

function session(daysAgo: number, mode: TrainingMode = 'speedDrill', accuracy = 0.95): TrainingSessionResult {
  return {
    id: crypto.randomUUID(),
    mode,
    timestamp: new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString(),
    durationSeconds: 120,
    totalQuestions: 20,
    correctAnswers: 19,
    accuracy,
    bestStreak: 5,
  } as unknown as TrainingSessionResult
}

/**
 * A stage's own requirement, finished `daysAgo` days back: its `minSessions`
 * runs on its `minDays` different days, the newest of them `daysAgo` ago.
 * Whole days apart at midday UTC, so every one is a different local day.
 */
function cleared(id: StageId, mode: TrainingMode, accuracy: number, daysAgo: number): TrainingSessionResult[] {
  const drill = CURRICULUM.find(s => s.id === id)!.drill!
  const sessions = Array.from({ length: drill.minSessions }, (_, i) =>
    session(daysAgo + (i % drill.minDays), mode, accuracy))
  if (!sessions.every(drill.counts)) throw new Error(`sessions do not count towards ${id}`)
  return sessions
}

const progressWith = (sessions: TrainingSessionResult[]) => deriveCurriculum(sessions, [], true)
const noProgress = deriveCurriculum([], [], true)

describe('lastSessionAt', () => {
  it('is null with no history', () => {
    expect(lastSessionAt([])).toBeNull()
  })

  it('finds the newest regardless of array order', () => {
    const old = session(30)
    const recent = session(1)
    expect(lastSessionAt([recent, old])).toBe(recent.timestamp)
    expect(lastSessionAt([old, recent])).toBe(recent.timestamp)
  })
})

describe('daysSinceLastSession', () => {
  it('is null with no history — a gap needs something to be a gap from', () => {
    expect(daysSinceLastSession([], NOW)).toBeNull()
  })

  it('counts whole days', () => {
    expect(daysSinceLastSession([session(0)], NOW)).toBe(0)
    expect(daysSinceLastSession([session(1)], NOW)).toBe(1)
    expect(daysSinceLastSession([session(21)], NOW)).toBe(21)
  })

  it('floors rather than rounds, so a morning session reads as today', () => {
    const sixHoursAgo = {
      ...session(0),
      timestamp: new Date(NOW.getTime() - 6 * 3_600_000).toISOString(),
    }
    expect(daysSinceLastSession([sixHoursAgo], NOW)).toBe(0)
  })

  it('counts calendar days, not 24-hour periods: yesterday 22:00 → today 08:00 is one day', () => {
    // Local times, so the case holds in any time zone the suite runs in.
    const now = new Date(2026, 10, 26, 8, 0)
    const lastNight = { ...session(0), timestamp: new Date(2026, 10, 25, 22, 0).toISOString() }
    const threeNightsAgo = { ...session(0), timestamp: new Date(2026, 10, 23, 22, 0).toISOString() }
    expect(daysSinceLastSession([lastNight], now)).toBe(1)
    expect(daysSinceLastSession([threeNightsAgo], now)).toBe(3)
  })

  it('never returns a negative gap when the clock lags the stored timestamp', () => {
    // Device clocks drift and cloud sync can hand back a timestamp from a
    // device slightly ahead. "-1 days since you trained" must never appear.
    expect(daysSinceLastSession([session(-2)], NOW)).toBe(0)
  })
})

describe('deriveRhythm', () => {
  it('calls a learner with no history new, not lapsed', () => {
    // The bug this guards: greeting someone with "welcome back" who has never
    // been here at all.
    expect(deriveRhythm([], noProgress, NOW)).toEqual({ kind: 'new' })
  })

  it('says nothing about a gap that is just normal life', () => {
    for (const days of [0, 1, CURRENT_DAYS - 1]) {
      expect(deriveRhythm([session(days)], noProgress, NOW).kind, `${days}d`).toBe('current')
    }
  })

  it('notices a gap once it is worth naming', () => {
    expect(deriveRhythm([session(CURRENT_DAYS)], noProgress, NOW))
      .toEqual({ kind: 'returning', days: CURRENT_DAYS })
    expect(deriveRhythm([session(RUSTY_DAYS - 1)], noProgress, NOW).kind).toBe('returning')
  })

  it('treats a long gap as rust, not as a longer absence', () => {
    const r = deriveRhythm([session(RUSTY_DAYS)], noProgress, NOW)
    expect(r.kind).toBe('rusty')
    if (r.kind === 'rusty') expect(r.days).toBe(RUSTY_DAYS)
  })

  it('offers the most recently cleared stage as the warm-up', () => {
    // Skill fades from the top down: the newest thing learned is the least
    // practised, so that is what is worth re-running.
    const sessions = [
      ...cleared('basic-strategy', 'deviationFlashCards', 0.9, 40),
      ...cleared('hi-lo', 'speedDrill', 0.95, 40),
    ]
    const r = deriveRhythm(sessions, progressWith(sessions), NOW)
    expect(r.kind).toBe('rusty')
    if (r.kind === 'rusty') expect(r.refresh).toBe('hi-lo') // later than basic-strategy
  })

  it('does not call a stage cleared that was drilled in a single sitting', () => {
    // Enough good runs, all on one day: the stage is still open, so it is the
    // plan's business and not a warm-up.
    const { minSessions } = CURRICULUM.find(s => s.id === 'hi-lo')!.drill!
    const sessions = Array.from({ length: minSessions }, () => session(40, 'speedDrill', 0.95))
    const r = deriveRhythm(sessions, progressWith(sessions), NOW)
    expect(r).toEqual({ kind: 'rusty', days: 40, refresh: null })
  })

  it('offers no warm-up when nothing has been cleared', () => {
    const sessions = [session(40, 'speedDrill', 0.4)] // never met the bar
    const r = deriveRhythm(sessions, progressWith(sessions), NOW)
    expect(r.kind).toBe('rusty')
    if (r.kind === 'rusty') expect(r.refresh).toBeNull()
  })

  it('never offers a reading stage as a warm-up — there is nothing to re-run', () => {
    const readOnly = CURRICULUM.filter(s => !s.drill).map(s => s.id)
    expect(readOnly.length).toBeGreaterThan(0)
    const sessions = cleared('hi-lo', 'speedDrill', 0.95, 40)
    const r = deriveRhythm(sessions, deriveCurriculum(sessions, readOnly, true), NOW)
    // Unconditional: with a drill stage genuinely cleared there is a warm-up
    // to offer, and it has to be that one and not the reading that is ticked.
    expect(r).toMatchObject({ kind: 'rusty', refresh: 'hi-lo' })
    if (r.kind === 'rusty') expect(readOnly).not.toContain(r.refresh)
  })

  it('measures from the newest session, not the oldest', () => {
    expect(deriveRhythm([session(90), session(1)], noProgress, NOW).kind).toBe('current')
  })
})

describe('rhythmMessage', () => {
  it('stays silent when there is nothing to say', () => {
    expect(rhythmMessage({ kind: 'new' }, i18next.t)).toBeNull()
    expect(rhythmMessage({ kind: 'current', days: 1 }, i18next.t)).toBeNull()
  })

  it('names the gap without scolding', () => {
    const text = rhythmMessage({ kind: 'returning', days: 5 }, i18next.t)!
    expect(text).toContain('5 days')
    // "You haven't trained in..." is a reprimand; this must not read that way.
    expect(text).not.toMatch(/haven.t|should have|failed|missed/i)
  })

  it('explains what a long gap actually costs, and that it comes back', () => {
    const text = rhythmMessage({ kind: 'rusty', days: 30, refresh: 'hi-lo' }, i18next.t)!
    expect(text).toContain('30 days')
    expect(text).toMatch(/slower/i)
    expect(text).toMatch(/get it back/i)
  })

  it('promises no warm-up it cannot offer', () => {
    const text = rhythmMessage({ kind: 'rusty', days: 30, refresh: null }, i18next.t)!
    expect(text).toMatch(/nothing is lost/i)
    expect(text).not.toMatch(/warm-up/i)
  })
})
