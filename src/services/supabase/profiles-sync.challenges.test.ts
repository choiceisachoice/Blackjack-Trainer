import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// A cloud that remembers: what one device writes is what the next one reads.
let row: Record<string, unknown>
const update = vi.fn((next: Record<string, unknown>) => {
  // Through JSON, as jsonb does.
  row = JSON.parse(JSON.stringify({ ...row, ...next }))
  return { eq: () => ({ select: async () => ({ data: [{ id: 'u1' }], error: null }) }) }
})
const from = () => ({
  select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: JSON.parse(JSON.stringify(row)), error: null }) }) }),
  update,
})
vi.mock('./client', () => ({
  requireSupabase: () => ({ from, auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) } }),
  isSupabaseConfigured: true,
}))

import { syncProfileOnSignIn, pushProfileScalarsNow, resetProfileSync } from './profiles-sync'
import { clearLocalAppData } from '../storage/local-reset'
import { dailyChallengeEngine } from '../challenges/daily-challenge'
import { weeklyChallengeEngine } from '../challenges/weekly-challenge'
import { CHALLENGE_XP } from '../challenges/challenge-types'
import { CHALLENGE_POOL } from '../challenges/challenge-pool'
import { WEEKLY_CHALLENGE_POOL } from '../challenges/weekly-challenge-pool'
import { useChallengeStore } from '../../store/challenge-store'
import { useWeeklyChallengeStore } from '../../store/weekly-challenge-store'
import { levelSystem } from '../level-system'
import { useLevelStore } from '../../store/level-store'
import { useAchievementStore } from '../../store/achievement-store'
import { useStatsStore } from '../../store/stats-store'
import type { SessionDetails, TrainingSessionResult } from '../stats-types'

/** A sign-out: the device is wiped and the account is gone from it. */
const signOut = async () => {
  await pushProfileScalarsNow()
  clearLocalAppData()
  resetProfileSync()
}

const HANDS = CHALLENGE_POOL.find(c => c.type === 'play_hands' && !c.requiredMode)!
const WEEK_HANDS = WEEKLY_CHALLENGE_POOL.find(c => c.type === 'play_hands' && !c.requiredMode)!

/** Put a known challenge on today and on this week. */
const pin = () => {
  const d = dailyChallengeEngine.getStorage()
  dailyChallengeEngine.hydrate({ ...d, current: { ...d.current, challengeId: HANDS.id } })
  const w = weeklyChallengeEngine.getStorage()
  weeklyChallengeEngine.hydrate({ ...w, current: { ...w.current, challengeId: WEEK_HANDS.id } })
}

const sessionOf = (hands: number) => ({
  id: `s${hands}`, mode: 'speedDrill', totalQuestions: hands, correctAnswers: hands, accuracy: 1,
  durationSeconds: 60, timestamp: new Date().toISOString(), details: { type: 'speedDrill' },
} as unknown as TrainingSessionResult)

const play = (hands: number) => {
  const s = sessionOf(hands)
  useChallengeStore.getState().updateProgress(s, [s])
  useWeeklyChallengeStore.getState().updateProgress(s, [s])
}

describe('profiles-sync: the challenges travel with the account', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 22, 12))
    row = { level_xp: 0, sim_count: 0, sim_best_edge: 0, onboarding_seen: false, settings: { theme: 'felt' } }
    clearLocalAppData()
    resetProfileSync()
    vi.clearAllMocks()
  })
  afterEach(() => { vi.useRealTimers() })

  it('pays a challenge once, not again after signing out and back in', async () => {
    await syncProfileOnSignIn()
    pin()
    play(Math.max(HANDS.target, WEEK_HANDS.target))
    const paid = levelSystem.getTotalXP()
    expect(paid).toBe(CHALLENGE_XP[HANDS.difficulty] + WEEK_HANDS.xpReward)

    await signOut()
    expect(useChallengeStore.getState().state.completed).toBe(false)

    await syncProfileOnSignIn()
    expect(useChallengeStore.getState().state.completed).toBe(true)
    expect(useChallengeStore.getState().challenge.id).toBe(HANDS.id)
    expect(useChallengeStore.getState().streak).toBe(1)
    expect(useWeeklyChallengeStore.getState().state.completed).toBe(true)
    expect(useWeeklyChallengeStore.getState().streak).toBe(1)

    play(9999)
    expect(levelSystem.getTotalXP()).toBe(paid)
  })

  it('brings back the progress of an unfinished day', async () => {
    await syncProfileOnSignIn()
    pin()
    play(1)
    await signOut()
    await syncProfileOnSignIn()
    expect(useChallengeStore.getState().state).toMatchObject({ challengeId: HANDS.id, progress: 1, completed: false })
  })

  it('a push from a tab left open learns of a day completed elsewhere, and writes it back whole', async () => {
    await syncProfileOnSignIn()
    pin()
    const other = dailyChallengeEngine.getStorage()
    const settings = row.settings as Record<string, unknown>
    row.settings = { ...settings, daily_challenges: {
      ...other,
      current: { ...other.current, progress: HANDS.target, completed: true, completedAt: '2026-12-22T08:00:00.000Z' },
      completedDates: ['2026-12-21', '2026-12-22'], totalCompleted: 2, totalXP: 200,
    } }
    await pushProfileScalarsNow()
    expect(useChallengeStore.getState().state.completed).toBe(true)
    expect(useChallengeStore.getState().streak).toBe(2)
    const written = row.settings as { theme: string; daily_challenges: { completedDates: string[] } }
    expect(written.daily_challenges.completedDates).toEqual(['2026-12-21', '2026-12-22'])
    expect(written.theme).toBe('felt')
  })

  it('a day completed ahead of this time zone is completed when the date gets here', async () => {
    await syncProfileOnSignIn()
    const d = dailyChallengeEngine.getStorage()
    row.settings = { daily_challenges: {
      ...d, current: { ...d.current, date: '2026-12-23', completed: true, progress: 1 },
      completedDates: ['2026-12-21', '2026-12-22', '2026-12-23'], totalCompleted: 3, totalXP: 300,
    } }
    await pushProfileScalarsNow()
    expect(useChallengeStore.getState().streak).toBe(2)
    vi.setSystemTime(new Date(2026, 11, 23, 9))
    useChallengeStore.getState().refresh()
    expect(useChallengeStore.getState().state).toMatchObject({ date: '2026-12-23', completed: true })
    expect(useChallengeStore.getState().streak).toBe(3)
  })

  it('storage that refuses writes does not take the level down with the challenges', async () => {
    const d = dailyChallengeEngine.getStorage()
    row = { ...row, level_xp: 900, settings: { daily_challenges: { ...d, completedDates: ['2026-12-21'], totalCompleted: 1 } } }
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    try {
      await syncProfileOnSignIn()
    } finally {
      full.mockRestore()
      log.mockRestore()
    }
    expect(levelSystem.getTotalXP()).toBe(900)
    expect(useChallengeStore.getState().streak).toBe(1)
  })

  it('a completion written by another tab is not paid again in this one', async () => {
    await syncProfileOnSignIn()
    pin()
    const d = dailyChallengeEngine.getStorage()
    localStorage.setItem('bjt_daily_challenge', JSON.stringify({
      ...d, current: { ...d.current, progress: HANDS.target, completed: true, completedAt: null },
      completedDates: [d.current.date], totalCompleted: 1, totalXP: 100,
    }))
    const s = sessionOf(HANDS.target)
    useChallengeStore.getState().updateProgress(s, [s])
    expect(levelSystem.getTotalXP()).toBe(0)
    expect(useChallengeStore.getState().state.completed).toBe(true)
  })

  it('does not hand the previous account\'s pick to the next one', async () => {
    const natural = dailyChallengeEngine.getStorage().current.challengeId
    const other = CHALLENGE_POOL.find(c => c.id !== natural)!
    const d = dailyChallengeEngine.getStorage()
    dailyChallengeEngine.hydrate({ ...d, current: { ...d.current, challengeId: other.id } })
    clearLocalAppData()
    expect(dailyChallengeEngine.getStorage().current.challengeId).toBe(natural)
  })

  it('a session that pays no XP still sends its challenge progress', async () => {
    await syncProfileOnSignIn()
    pin()
    // The day's limit for this mode is used up; nothing is paid for more.
    const spend = vi.spyOn(useLevelStore.getState(), 'addSessionXP').mockImplementation(() => {})
    const award = vi.spyOn(useAchievementStore.getState(), 'checkAchievements').mockImplementation(() => {})
    update.mockClear()
    await useStatsStore.getState().recordSession({
      mode: 'speedDrill', startTime: Date.now() - 1000, totalQuestions: 1, correctAnswers: 1, bestStreak: 1,
      details: { type: 'speedDrill' } as unknown as SessionDetails,
    })
    await vi.waitFor(() => expect(update).toHaveBeenCalled())
    spend.mockRestore(); award.mockRestore()
    const sent = row.settings as { daily_challenges: { current: { progress: number } } }
    expect(sent.daily_challenges.current.progress).toBe(1)
  })

  it('an unreadable copy in the cloud costs this device nothing', async () => {
    pin()
    play(HANDS.target)
    row.settings = { daily_challenges: 'broken', weekly_challenges: 7 }
    await syncProfileOnSignIn()
    expect(useChallengeStore.getState().state.completed).toBe(true)
    expect((row.settings as { daily_challenges: { totalCompleted: number } }).daily_challenges.totalCompleted).toBe(1)
  })
})
