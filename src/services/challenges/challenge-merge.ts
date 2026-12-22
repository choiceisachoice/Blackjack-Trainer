import type { DailyChallengeStorage, WeeklyChallengeStorage } from './challenge-types'
import { CHALLENGE_POOL } from './challenge-pool'
import { WEEKLY_CHALLENGE_POOL } from './weekly-challenge-pool'

/**
 * Reconciling the challenges of two devices.
 *
 * They lived in `localStorage` only. The sign-out wipe took the streak and the
 * record of what had been completed, while the XP came back with the account:
 * the same day's challenge could be finished, and paid, again after signing
 * back in or on a second device. They now travel in `profiles.settings`, the
 * way the paid curriculum stages do.
 *
 * What is completed only grows, so it is a union. Progress inside the running
 * day or week is the better of the two.
 */

/**
 * How many completed days (or weeks) are kept. The profile's settings are
 * capped at 64 kB in the database; a thousand day keys are 13 kB.
 */
export const MAX_COMPLETED_KEYS = 1000

/** The parts a daily and a weekly state have in common. */
interface RunningState {
  challengeId: string
  progress: number
  completed: boolean
  completedAt: string | null
}

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0

/** The day keys of a list, each once, oldest first, the newest {@link MAX_COMPLETED_KEYS}. */
function dayKeys(raw: readonly unknown[]): string[] {
  const valid = raw.filter((k): k is string => typeof k === 'string' && DAY_KEY.test(k))
  return [...new Set(valid)].sort().slice(-MAX_COMPLETED_KEYS)
}

/** Read the running state, or null when it is malformed or names a challenge this build does not have. */
function parseRunning(raw: unknown, pool: readonly { id: string }[]): RunningState | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.challengeId !== 'string' || !pool.some(c => c.id === r.challengeId)) return null
  if (!isCount(r.progress)) return null
  return {
    challengeId: r.challengeId,
    progress: r.progress,
    completed: r.completed === true,
    completedAt: typeof r.completedAt === 'string' ? r.completedAt : null,
  }
}

/** The account's copy: the running state may be missing where the history is not. */
export type CloudDaily = Omit<DailyChallengeStorage, 'current'> & { current: DailyChallengeStorage['current'] | null }
/** The account's copy of the weekly challenges. */
export type CloudWeekly = Omit<WeeklyChallengeStorage, 'current'> & { current: WeeklyChallengeStorage['current'] | null }

/**
 * Read `settings.daily_challenges`, or null if there is nothing usable.
 *
 * @param raw - Whatever the jsonb holds under the key
 */
export function parseDailyChallenges(raw: unknown): CloudDaily | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (!Array.isArray(r.completedDates)) return null
  const running = parseRunning(r.current, CHALLENGE_POOL)
  const date = (r.current as Record<string, unknown> | null | undefined)?.date
  return {
    current: running && typeof date === 'string' && DAY_KEY.test(date) ? { ...running, date } : null,
    completedDates: dayKeys(r.completedDates),
    totalCompleted: isCount(r.totalCompleted) ? r.totalCompleted : 0,
    totalXP: isCount(r.totalXP) ? r.totalXP : 0,
  }
}

/**
 * Read `settings.weekly_challenges`, or null if there is nothing usable.
 *
 * @param raw - Whatever the jsonb holds under the key
 */
export function parseWeeklyChallenges(raw: unknown): CloudWeekly | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (!Array.isArray(r.completedWeeks)) return null
  const running = parseRunning(r.current, WEEKLY_CHALLENGE_POOL)
  const weekId = (r.current as Record<string, unknown> | null | undefined)?.weekId
  return {
    current: running && typeof weekId === 'string' && DAY_KEY.test(weekId) ? { ...running, weekId } : null,
    completedWeeks: dayKeys(r.completedWeeks),
    totalCompleted: isCount(r.totalCompleted) ? r.totalCompleted : 0,
    totalXP: isCount(r.totalXP) ? r.totalXP : 0,
  }
}

/** How a challenge measures progress: towards a target, or down to one. */
interface Measure {
  id: string
  target: number
  type: string
}

/** How far along a state is, 0 to 1. A speed has to come down to its target; 0 is "none yet". */
function share(progress: number, challenge: Measure | undefined): number {
  if (!challenge || progress <= 0) return 0
  return challenge.type === 'speed_time' ? challenge.target / progress : progress / challenge.target
}

/**
 * The running state of the same day or week on two devices: a completed one
 * wins, then the one further along. A tie stays with this device, which has
 * already fitted its pick to the learner.
 */
function mergeRunning<T extends RunningState>(local: T, cloud: T, pool: readonly Measure[]): T {
  if (local.completed) return local
  if (cloud.completed) return cloud
  const of = (s: T) => share(s.progress, pool.find(c => c.id === s.challengeId))
  return of(cloud) > of(local) ? cloud : local
}

/**
 * This device's daily challenges and the account's, as one.
 *
 * Where the two are on different days, this device's day stands: the other is
 * yesterday's, or a device in another time zone. What was completed there is
 * in the list of dates either way.
 *
 * `totalXP` is the greater of the two: which challenge a past day held is not
 * recorded, so two different histories cannot be added up exactly.
 *
 * @param local - This device's state
 * @param cloud - The account's, or null if it has none
 */
export function mergeDailyChallenges(local: DailyChallengeStorage, cloud: CloudDaily | null): DailyChallengeStorage {
  if (!cloud) return local
  const completedDates = dayKeys([...local.completedDates, ...cloud.completedDates])
  return {
    current: cloud.current && cloud.current.date === local.current.date
      ? mergeRunning(local.current, cloud.current, CHALLENGE_POOL)
      : local.current,
    completedDates,
    totalCompleted: Math.max(local.totalCompleted, cloud.totalCompleted, completedDates.length),
    totalXP: Math.max(local.totalXP, cloud.totalXP),
  }
}

/**
 * This device's weekly challenges and the account's, as one; the same rules as
 * {@link mergeDailyChallenges}, with one exception. A week's profit is a net
 * sum and can fall: once this device has merged (`settled`), its own figure
 * stands, or a loss would be undone by the older, greater one.
 *
 * @param local - This device's state
 * @param cloud - The account's, or null if it has none
 * @param settled - Whether this device has already merged with the account
 */
export function mergeWeeklyChallenges(
  local: WeeklyChallengeStorage,
  cloud: CloudWeekly | null,
  settled = false,
): WeeklyChallengeStorage {
  if (!cloud) return local
  const challenge = WEEKLY_CHALLENGE_POOL.find(c => c.id === local.current.challengeId)
  const mine = settled && challenge?.type === 'earn_profit'
    && cloud.current?.challengeId === local.current.challengeId && !cloud.current.completed
  const completedWeeks = dayKeys([...local.completedWeeks, ...cloud.completedWeeks])
  return {
    current: cloud.current && cloud.current.weekId === local.current.weekId && !mine
      ? mergeRunning(local.current, cloud.current, WEEKLY_CHALLENGE_POOL)
      : local.current,
    completedWeeks,
    totalCompleted: Math.max(local.totalCompleted, cloud.totalCompleted, completedWeeks.length),
    totalXP: Math.max(local.totalXP, cloud.totalXP),
  }
}
