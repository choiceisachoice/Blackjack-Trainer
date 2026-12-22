import { describe, it, expect } from 'vitest'
import {
  MAX_COMPLETED_KEYS, mergeDailyChallenges, mergeWeeklyChallenges, parseDailyChallenges, parseWeeklyChallenges,
} from './challenge-merge'
import type { DailyChallengeStorage, WeeklyChallengeStorage } from './challenge-types'
import { CHALLENGE_POOL } from './challenge-pool'
import { WEEKLY_CHALLENGE_POOL } from './weekly-challenge-pool'

const upward = CHALLENGE_POOL.filter(c => c.type !== 'speed_time')
const [A, B] = upward
const SPEED = CHALLENGE_POOL.find(c => c.type === 'speed_time')!

const daily = (over: Partial<DailyChallengeStorage> = {}, current: Partial<DailyChallengeStorage['current']> = {}): DailyChallengeStorage => ({
  completedDates: [], totalCompleted: 0, totalXP: 0, ...over,
  current: { challengeId: A.id, date: '2026-12-22', progress: 0, completed: false, completedAt: null, ...current },
})
const weekly = (over: Partial<WeeklyChallengeStorage> = {}, current: Partial<WeeklyChallengeStorage['current']> = {}): WeeklyChallengeStorage => ({
  completedWeeks: [], totalCompleted: 0, totalXP: 0, ...over,
  current: { challengeId: WEEKLY_CHALLENGE_POOL[0].id, weekId: '2026-12-21', progress: 0, completed: false, completedAt: null, ...current },
})

describe('mergeDailyChallenges', () => {
  it('leaves the device alone when the account has nothing', () => {
    const local = daily({ completedDates: ['2026-12-20'], totalCompleted: 1, totalXP: 50 })
    expect(mergeDailyChallenges(local, null)).toEqual(local)
  })

  it('unions the completed days and counts them once', () => {
    const merged = mergeDailyChallenges(
      daily({ completedDates: ['2026-12-21', '2026-12-20'], totalCompleted: 2, totalXP: 100 }),
      daily({ completedDates: ['2026-12-19', '2026-12-20'], totalCompleted: 2, totalXP: 250 }),
    )
    expect(merged.completedDates).toEqual(['2026-12-19', '2026-12-20', '2026-12-21'])
    expect(merged.totalCompleted).toBe(3)
    expect(merged.totalXP).toBe(250)
  })

  it('takes the completed state of the day from either side', () => {
    const done = daily({}, { challengeId: B.id, progress: B.target, completed: true, completedAt: '2026-12-22T10:00:00.000Z' })
    const open = daily({}, { progress: 1 })
    expect(mergeDailyChallenges(open, done).current).toEqual(done.current)
    expect(mergeDailyChallenges(done, open).current).toEqual(done.current)
  })

  it('takes the one further along, measured against its own target', () => {
    const nearly = daily({}, { challengeId: A.id, progress: A.target * 0.9 })
    const started = daily({}, { challengeId: B.id, progress: B.target * 0.1 })
    expect(mergeDailyChallenges(started, nearly).current.challengeId).toBe(A.id)
    expect(mergeDailyChallenges(nearly, started).current.challengeId).toBe(A.id)
  })

  it('keeps this device\'s pick when neither has started', () => {
    expect(mergeDailyChallenges(daily({}, { challengeId: A.id }), daily({}, { challengeId: B.id })).current.challengeId).toBe(A.id)
  })

  it('for a speed, lower is further and zero is nothing yet', () => {
    const fast = daily({}, { challengeId: SPEED.id, progress: SPEED.target + 100 })
    const slow = daily({}, { challengeId: SPEED.id, progress: SPEED.target + 900 })
    const none = daily({}, { challengeId: SPEED.id, progress: 0 })
    expect(mergeDailyChallenges(slow, fast).current.progress).toBe(SPEED.target + 100)
    expect(mergeDailyChallenges(none, slow).current.progress).toBe(SPEED.target + 900)
  })

  it('keeps this device\'s day where the two are on different days', () => {
    const local = daily({}, { progress: 1 })
    for (const date of ['2026-12-21', '2026-12-23']) {
      expect(mergeDailyChallenges(local, daily({}, { date, progress: 99 })).current).toEqual(local.current)
    }
  })

  it('gives the same history whichever side it is merged from, and again', () => {
    const a = daily({ completedDates: ['2026-12-18'], totalCompleted: 1 })
    const b = daily({ completedDates: ['2026-12-19'], totalCompleted: 1 })
    const ab = mergeDailyChallenges(a, b)
    expect(ab.completedDates).toEqual(mergeDailyChallenges(b, a).completedDates)
    expect(mergeDailyChallenges(ab, b)).toEqual(ab)
  })
})

describe('mergeWeeklyChallenges', () => {
  it('unions the weeks and takes the completed week from either side', () => {
    const done = weekly({ completedWeeks: ['2026-12-21'], totalCompleted: 1, totalXP: 300 }, { completed: true, progress: 5 })
    const merged = mergeWeeklyChallenges(weekly({ completedWeeks: ['2026-12-14'], totalCompleted: 1 }), done)
    expect(merged.completedWeeks).toEqual(['2026-12-14', '2026-12-21'])
    expect(merged.totalCompleted).toBe(2)
    expect(merged.current.completed).toBe(true)
  })
})

describe('a week\'s profit, which can fall', () => {
  const PROFIT = WEEKLY_CHALLENGE_POOL.find(c => c.type === 'earn_profit')!
  const at = (progress: number) => weekly({}, { challengeId: PROFIT.id, progress })

  it('keeps this device\'s figure once it has merged, so a loss stands', () => {
    expect(mergeWeeklyChallenges(at(1), at(1000), true).current.progress).toBe(1)
    expect(mergeWeeklyChallenges(at(0), at(1000), true).current.progress).toBe(0)
  })

  it('takes the account\'s on a device that has just signed in', () => {
    expect(mergeWeeklyChallenges(at(0), at(1000)).current.progress).toBe(1000)
  })

  it('a completed week still wins', () => {
    const done = weekly({}, { challengeId: PROFIT.id, progress: PROFIT.target, completed: true })
    expect(mergeWeeklyChallenges(at(1), done, true).current.completed).toBe(true)
  })
})

describe('reading the account\'s copy', () => {
  it('returns what was written', () => {
    const d = daily({ completedDates: ['2026-12-20'], totalCompleted: 1, totalXP: 50 }, { progress: 2 })
    const w = weekly({ completedWeeks: ['2026-12-14'], totalCompleted: 1, totalXP: 300 }, { progress: 2 })
    expect(parseDailyChallenges(JSON.parse(JSON.stringify(d)))).toEqual(d)
    expect(parseWeeklyChallenges(JSON.parse(JSON.stringify(w)))).toEqual(w)
  })

  it('refuses what is not a challenge record', () => {
    for (const raw of [undefined, null, 7, 'x', [], {}, { completedDates: 'x' }]) {
      expect(parseDailyChallenges(raw)).toBeNull()
      expect(parseWeeklyChallenges(raw)).toBeNull()
    }
  })

  it('keeps the history when only the running state is unreadable', () => {
    const parsed = parseDailyChallenges({
      completedDates: ['2026-12-20', 'soon', 4, '2026-12-20'],
      totalCompleted: -3, totalXP: 'many',
      current: { challengeId: 'gone', date: '2026-12-22', progress: 3 },
    })
    expect(parsed).toEqual({ current: null, completedDates: ['2026-12-20'], totalCompleted: 0, totalXP: 0 })
  })

  it('keeps the newest days when the list is over its limit', () => {
    const all = Array.from({ length: MAX_COMPLETED_KEYS + 5 }, (_, i) =>
      new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10))
    const parsed = parseDailyChallenges({ completedDates: all })!
    expect(parsed.completedDates).toEqual(all.slice(5))
  })
})
