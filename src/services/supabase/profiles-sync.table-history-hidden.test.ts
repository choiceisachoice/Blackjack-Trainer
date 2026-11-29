import { describe, it, expect, vi, beforeEach } from 'vitest'

// Same supabase-js shape as profiles-sync.casino-bankroll.test.ts.
const maybeSingle = vi.fn()
const selectEq = vi.fn(() => ({ maybeSingle }))
const select = vi.fn(() => ({ eq: selectEq }))
const writeSelect = vi.fn()
const updateEq = vi.fn(() => ({ select: writeSelect }))
const update = vi.fn(() => ({ eq: updateEq }))
const from = vi.fn(() => ({ select, update }))
const getSession = vi.fn()

vi.mock('./client', () => ({
  requireSupabase: () => ({ from, auth: { getSession } }),
  isSupabaseConfigured: true,
}))

import { syncProfileOnSignIn, pushProfileScalarsNow, resetProfileSync } from './profiles-sync'
import { levelSystem } from '../level-system'
import { useCasinoSessionTrackerStore } from '../../store/casino-session-tracker-store'
import { useBankrollTrackerStore } from '../../store/bankroll-tracker-store'
import { useStatsStore } from '../../store/stats-store'
import { rebuildTrackedSessions, mergeTrackedSessions } from '../casino-tracker-rebuild'
import type { TrainingSessionResult, CasinoSessionDetails } from '../stats-types'
import { CountingSystemId } from '../../engine/counting/types'

const cloudRow = (settings: Record<string, unknown> = {}) => ({
  level_xp: 0, sim_count: 0, sim_best_edge: 0, onboarding_seen: false, settings,
})

const lastSettings = () =>
  ((update.mock.calls.at(-1) as unknown as [Record<string, unknown>])[0]).settings as Record<string, unknown>

function casinoResult(id: string, ts: string): TrainingSessionResult {
  const details: CasinoSessionDetails = {
    type: 'casinoSession', handsPlayed: 40, netProfit: 100, overallScore: 88, grade: 'A',
    betAccuracy: 90, playAccuracy: 90, countAccuracy: 90, deviationAccuracy: 80, numBots: 0,
    hadBlackjack: false, longestWinStreak: 3, splitAces: false, maxSplitHands: 1,
    startingBankroll: 1000, finalBankroll: 1100,
    tableConfig: { numDecks: 6, minBet: 25, blackjackPays: 1.5 },
  }
  return {
    id, mode: 'casinoSession', timestamp: ts, countingSystem: CountingSystemId.HiLo,
    durationSeconds: 1800, totalQuestions: 40, correctAnswers: 36, accuracy: 0.9, bestStreak: 5,
    details,
  } as TrainingSessionResult
}

const HISTORY = [
  casinoResult('t1', '2026-11-01T18:00:00.000Z'),
  casinoResult('t2', '2026-11-02T18:00:00.000Z'),
]

/** What `cloud-sync` does after the history has loaded. */
function rebuildLikeSignIn(): void {
  const tracker = useCasinoSessionTrackerStore.getState()
  tracker.hydrate(mergeTrackedSessions(
    tracker.sessions,
    rebuildTrackedSessions(useStatsStore.getState().sessions, tracker.hiddenIds),
    tracker.hiddenIds,
  ))
}

const trackerIds = () => useCasinoSessionTrackerStore.getState().sessions.map(s => s.id)

describe('profiles-sync: entries deleted from the Table history travel in settings.table_history_hidden', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    levelSystem.reload()
    resetProfileSync()
    useCasinoSessionTrackerStore.setState({ sessions: [], startingBankroll: 0, startingBankrollUpdatedAt: 0, hiddenIds: [] })
    useBankrollTrackerStore.setState({ sessions: [], startingBankroll: 0, startingBankrollUpdatedAt: 0 })
    useStatsStore.setState({ sessions: [...HISTORY] })
    getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } })
    maybeSingle.mockResolvedValue({ data: cloudRow(), error: null })
    writeSelect.mockResolvedValue({ data: [{ id: 'u1' }], error: null })
  })

  it('deleted on device A: hidden after a sign-in rebuild on A and on device B; the training still counts', async () => {
    // Device A: rebuilt, then one entry deleted.
    rebuildLikeSignIn()
    expect(trackerIds()).toEqual(['t1', 't2'])
    const xpBefore = levelSystem.getTotalXP()
    useCasinoSessionTrackerStore.getState().deleteSession('t1')
    await vi.waitFor(() => expect(writeSelect).toHaveBeenCalled())
    const written = lastSettings().table_history_hidden
    expect(written).toEqual(['t1'])

    // The training session itself is untouched: history, stats and XP.
    expect(useStatsStore.getState().sessions.map(s => s.id)).toEqual(['t1', 't2'])
    expect(levelSystem.getTotalXP()).toBe(xpBefore)

    // Device A signs out (the wipe) and back in.
    maybeSingle.mockResolvedValue({ data: cloudRow({ table_history_hidden: written }), error: null })
    useCasinoSessionTrackerStore.getState().reset()
    resetProfileSync()
    await syncProfileOnSignIn()
    rebuildLikeSignIn()
    expect(trackerIds()).toEqual(['t2'])

    // Device B still holds the row from before, persisted locally.
    useCasinoSessionTrackerStore.setState({ hiddenIds: [] })
    useCasinoSessionTrackerStore.getState().hydrate(rebuildTrackedSessions(HISTORY))
    expect(trackerIds()).toEqual(['t1', 't2'])
    resetProfileSync()
    await syncProfileOnSignIn()
    expect(trackerIds()).toEqual(['t2'])
    rebuildLikeSignIn()
    expect(trackerIds()).toEqual(['t2'])
  })

  it('merges two devices’ lists as a union, at sign-in and on a later push', async () => {
    useCasinoSessionTrackerStore.setState({ hiddenIds: ['local-1'] })
    maybeSingle.mockResolvedValue({ data: cloudRow({ table_history_hidden: ['cloud-1'] }), error: null })
    await syncProfileOnSignIn()
    expect([...(lastSettings().table_history_hidden as string[])].sort()).toEqual(['cloud-1', 'local-1'])
    expect([...useCasinoSessionTrackerStore.getState().hiddenIds].sort()).toEqual(['cloud-1', 'local-1'])

    // A tab that fell behind: another device has since hidden one more.
    maybeSingle.mockResolvedValue({
      data: cloudRow({ table_history_hidden: ['cloud-1', 'local-1', 'cloud-2'] }), error: null,
    })
    await pushProfileScalarsNow()
    expect([...(lastSettings().table_history_hidden as string[])].sort()).toEqual(['cloud-1', 'cloud-2', 'local-1'])
    expect(useCasinoSessionTrackerStore.getState().hiddenIds).toContain('cloud-2')
  })

  it('a damaged cloud value hides nothing and loses nothing', async () => {
    useCasinoSessionTrackerStore.setState({ hiddenIds: ['local-1'] })
    maybeSingle.mockResolvedValue({ data: cloudRow({ table_history_hidden: 'oops' }), error: null })
    await syncProfileOnSignIn()
    expect(lastSettings().table_history_hidden).toEqual(['local-1'])
  })
})
