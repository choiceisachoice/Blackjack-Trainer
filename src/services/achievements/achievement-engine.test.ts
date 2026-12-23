import { describe, it, expect, beforeEach } from 'vitest'
import { AchievementEngine } from './achievement-engine'
import { ALL_ACHIEVEMENTS } from './achievement-list'
import type { TrainingSessionResult, LifetimeStats, TrainingMode } from '../stats-types'
import { CountingSystemId } from '../../engine/counting/types'
import { FAB_4 } from '../../engine/counting/deviations'

/** Build a minimal session result for testing. */
function makeSession(overrides: Partial<TrainingSessionResult> = {}): TrainingSessionResult {
  return {
    id: crypto.randomUUID(),
    mode: 'speedDrill',
    timestamp: new Date().toISOString(),
    countingSystem: CountingSystemId.HiLo,
    durationSeconds: 120,
    totalQuestions: 20,
    correctAnswers: 16,
    accuracy: 0.8,
    bestStreak: 5,
    details: { type: 'speedDrill', cardsPerRound: 10, speedMs: 1000, rcErrors: [] },
    ...overrides,
  }
}

/** Build minimal lifetime stats for testing. */
function makeStats(overrides: Partial<LifetimeStats> = {}): LifetimeStats {
  return {
    totalSessions: 1,
    totalQuestions: 20,
    totalCorrect: 16,
    totalPracticeSeconds: 120,
    overallAccuracy: 0.8,
    bestStreak: 5,
    byMode: {},
    dailyStats: [],
    ...overrides,
  }
}

describe('AchievementEngine', () => {
  let engine: AchievementEngine

  beforeEach(() => {
    localStorage.clear()
    engine = new AchievementEngine()
  })

  it('has 99 achievements defined', () => {
    expect(ALL_ACHIEVEMENTS).toHaveLength(99)
  })

  it('all achievements have unique ids', () => {
    const ids = ALL_ACHIEVEMENTS.map(a => a.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('unlocks first-session achievement after 1 session', () => {
    const session = makeSession()
    const stats = makeStats({ totalSessions: 1 })

    const unlocked = engine.checkAfterSession(session, stats, 0, [session])

    const ids = unlocked.map(a => a.id)
    expect(ids).toContain('first_hand')
  })

  it('does not double-unlock achievements', () => {
    const session = makeSession()
    const stats = makeStats({ totalSessions: 1 })

    const first = engine.checkAfterSession(session, stats, 0, [session])
    expect(first.some(a => a.id === 'first_hand')).toBe(true)

    const second = engine.checkAfterSession(session, stats, 0, [session])
    expect(second.some(a => a.id === 'first_hand')).toBe(false)
  })

  it('streak achievement unlocked at correct day count', () => {
    const session = makeSession()
    const stats = makeStats({ totalSessions: 5 })

    // dayStreak = 2: not enough for "on_fire" (3)
    let unlocked = engine.checkAfterSession(session, stats, 2, [session])
    expect(unlocked.some(a => a.id === 'on_fire')).toBe(false)

    // dayStreak = 3: enough
    unlocked = engine.checkAfterSession(session, stats, 3, [session])
    expect(unlocked.some(a => a.id === 'on_fire')).toBe(true)
  })

  it('does not hand out an accuracy award for three right answers', () => {
    // 13 Nov 2026: a new account answered three basic-strategy flashcards and
    // left — six accuracy awards, 475 XP, level 4, no deviation ever seen.
    const three = makeSession({
      mode: 'deviationFlashCards', totalQuestions: 3, correctAnswers: 3, accuracy: 1,
      details: { type: 'deviationFlashCards', deviationSet: 'all', perDeviation: {} },
    })
    const unlocked = engine.checkAfterSession(three, makeStats(), 0, [three])
    expect(unlocked.some(a => a.id === 'sharp_eye')).toBe(false)

    // The same accuracy over a full run earns it.
    const full = makeSession({ ...three, id: crypto.randomUUID(), totalQuestions: 10, correctAnswers: 10 })
    expect(engine.checkAfterSession(full, makeStats(), 0, [full]).some(a => a.id === 'sharp_eye')).toBe(true)
  })

  it('accuracy achievement checks session accuracy', () => {
    // 75% accuracy — not enough for "sharp_eye" (80%)
    const lowSession = makeSession({ accuracy: 0.75 })
    const stats = makeStats()

    let unlocked = engine.checkAfterSession(lowSession, stats, 0, [lowSession])
    expect(unlocked.some(a => a.id === 'sharp_eye')).toBe(false)

    // 85% accuracy — enough for "sharp_eye"
    const highSession = makeSession({ accuracy: 0.85 })
    unlocked = engine.checkAfterSession(highSession, stats, 0, [highSession])
    expect(unlocked.some(a => a.id === 'sharp_eye')).toBe(true)
  })

  it('perfect achievement requires 100% and min questions', () => {
    // 100% but only 5 questions
    const shortPerfect = makeSession({ accuracy: 1, totalQuestions: 5, correctAnswers: 5 })
    const stats = makeStats()

    let unlocked = engine.checkAfterSession(shortPerfect, stats, 0, [shortPerfect])
    expect(unlocked.some(a => a.id === 'perfection')).toBe(false)

    // 100% with 10 questions
    const longPerfect = makeSession({ accuracy: 1, totalQuestions: 10, correctAnswers: 10 })
    unlocked = engine.checkAfterSession(longPerfect, stats, 0, [longPerfect])
    expect(unlocked.some(a => a.id === 'perfection')).toBe(true)
  })

  it('mode-specific session achievement only counts correct mode', () => {
    const speedSession = makeSession({ mode: 'speedDrill' })
    const stats = makeStats({
      totalSessions: 5,
      byMode: {
        speedDrill: {
          totalSessions: 5,
          totalQuestions: 100,
          totalCorrect: 80,
          accuracy: 0.8,
          bestAccuracy: 0.8,
          totalPracticeSeconds: 600,
          bestStreak: 5,
        },
      },
    })

    // 5 speedDrill sessions shouldn't unlock "deviation_student" (requires Flashcards)
    const unlocked = engine.checkAfterSession(speedSession, stats, 0, [speedSession])
    expect(unlocked.some(a => a.id === 'deviation_student')).toBe(false)
  })

  it('count_rookie unlocks with 5 speedDrill sessions', () => {
    const session = makeSession({ mode: 'speedDrill' })
    const stats = makeStats({
      totalSessions: 5,
      byMode: {
        speedDrill: {
          totalSessions: 5,
          totalQuestions: 100,
          totalCorrect: 80,
          accuracy: 0.8,
          bestAccuracy: 0.8,
          totalPracticeSeconds: 600,
          bestStreak: 5,
        },
      },
    })

    const unlocked = engine.checkAfterSession(session, stats, 0, [session])
    expect(unlocked.some(a => a.id === 'count_rookie')).toBe(true)
  })

  it('speed achievement checks speed level and accuracy', () => {
    // Fast speed (500ms) but low accuracy
    const lowAcc = makeSession({
      mode: 'speedDrill',
      accuracy: 0.7,
      details: { type: 'speedDrill', cardsPerRound: 10, speedMs: 500, rcErrors: [] },
    })
    const stats = makeStats()

    let unlocked = engine.checkAfterSession(lowAcc, stats, 0, [lowAcc])
    expect(unlocked.some(a => a.id === 'lightning_fast')).toBe(false)

    // Fast speed with high accuracy
    const highAcc = makeSession({
      mode: 'speedDrill',
      accuracy: 0.85,
      details: { type: 'speedDrill', cardsPerRound: 10, speedMs: 500, rcErrors: [] },
    })
    // One exact round is a recorded session (the Speed Drill saves from one
    // round), but not a sample: no speed award for it.
    const oneRound = makeSession({
      mode: 'speedDrill',
      totalQuestions: 1,
      correctAnswers: 1,
      accuracy: 1,
      details: { type: 'speedDrill', cardsPerRound: 10, speedMs: 500, rcErrors: [0] },
    })
    unlocked = engine.checkAfterSession(oneRound, stats, 0, [oneRound])
    expect(unlocked.some(a => a.id === 'lightning_fast' || a.id === 'quick_counter')).toBe(false)
    expect(unlocked.some(a => a.requirement.type === 'speed_drill_perfect')).toBe(false)

    unlocked = engine.checkAfterSession(highAcc, stats, 0, [highAcc])
    expect(unlocked.some(a => a.id === 'lightning_fast')).toBe(true)
  })

  it('adds up single rounds at speed: "Faster" ends the session after each one', () => {
    let n = 0
    const round = (exact: boolean, speedMs: number) => makeSession({
      id: `r${++n}`,
      timestamp: new Date(Date.UTC(2026, 11, 1, 10, n)).toISOString(),
      mode: 'speedDrill', totalQuestions: 1, correctAnswers: exact ? 1 : 0, accuracy: exact ? 1 : 0,
      details: { type: 'speedDrill', cardsPerRound: 10, speedMs, rcErrors: [exact ? 0 : 1] },
    })
    const ids = (all: ReturnType<typeof round>[]) =>
      new AchievementEngine().checkAfterSession(all[all.length - 1], makeStats(), 0, all).map(a => a.id)
    const climb = [round(true, 1000), round(true, 750), round(true, 500)]
    expect(ids(climb.slice(0, 2))).not.toContain('quick_counter')
    expect(ids(climb)).toContain('quick_counter')
    // Only one of the three was at Fast.
    expect(ids(climb)).not.toContain('lightning_fast')
    // Three at Fast, with a miss among them, is not 80 %.
    expect(ids([round(true, 500), round(false, 500), round(true, 500)])).not.toContain('lightning_fast')
    localStorage.clear()
    expect(ids([round(true, 500), round(true, 500), round(true, 300)])).toContain('lightning_fast')
  })

  it('time achievement checks total practice minutes', () => {
    const session = makeSession()

    // 59 minutes — not enough for "dedicated_student" (60 min)
    let stats = makeStats({ totalPracticeSeconds: 59 * 60 })
    let unlocked = engine.checkAfterSession(session, stats, 0, [session])
    expect(unlocked.some(a => a.id === 'dedicated_student')).toBe(false)

    // 61 minutes — enough
    stats = makeStats({ totalPracticeSeconds: 61 * 60 })
    unlocked = engine.checkAfterSession(session, stats, 0, [session])
    expect(unlocked.some(a => a.id === 'dedicated_student')).toBe(true)
  })

  it('mode_complete achievement counts unique modes', () => {
    const session = makeSession()
    const stats = makeStats({
      byMode: {
        speedDrill: { totalSessions: 1, totalQuestions: 10, totalCorrect: 8, accuracy: 0.8, bestAccuracy: 0.8, totalPracticeSeconds: 60, bestStreak: 3 },
        casinoSession: { totalSessions: 1, totalQuestions: 10, totalCorrect: 8, accuracy: 0.8, bestAccuracy: 0.8, totalPracticeSeconds: 60, bestStreak: 3 },
        deviationFlashCards: { totalSessions: 1, totalQuestions: 10, totalCorrect: 8, accuracy: 0.8, bestAccuracy: 0.8, totalPracticeSeconds: 60, bestStreak: 3 },
        betSpread: { totalSessions: 1, totalQuestions: 10, totalCorrect: 8, accuracy: 0.8, bestAccuracy: 0.8, totalPracticeSeconds: 60, bestStreak: 3 },
        deckEstimation: { totalSessions: 1, totalQuestions: 10, totalCorrect: 8, accuracy: 0.8, bestAccuracy: 0.8, totalPracticeSeconds: 60, bestStreak: 3 },
      },
    })

    const unlocked = engine.checkAfterSession(session, stats, 0, [session])
    expect(unlocked.some(a => a.id === 'card_sharp')).toBe(true)
  })

  it('progress calculation returns correct percentage', () => {
    const session = makeSession()
    const stats = makeStats({ totalSessions: 50 })

    // "century" requires 100 sessions; we have 50 → 50%
    const centuryAchievement = ALL_ACHIEVEMENTS.find(a => a.id === 'century')!
    const progress = engine.getProgress(centuryAchievement, stats, 0, [session])
    expect(progress).toBe(50)
  })

  it('progress for unlocked achievement returns 100', () => {
    const session = makeSession()
    const stats = makeStats({ totalSessions: 1 })

    // Unlock "first_hand"
    engine.checkAfterSession(session, stats, 0, [session])

    const firstHand = ALL_ACHIEVEMENTS.find(a => a.id === 'first_hand')!
    expect(engine.getProgress(firstHand, stats, 0, [session])).toBe(100)
  })

  it('persists to localStorage and loads on init', () => {
    const session = makeSession()
    const stats = makeStats({ totalSessions: 1 })

    engine.checkAfterSession(session, stats, 0, [session])
    expect(engine.isUnlocked('first_hand')).toBe(true)

    // Create new engine instance — should load from localStorage
    const engine2 = new AchievementEngine()
    expect(engine2.isUnlocked('first_hand')).toBe(true)
  })

  it('resetAll clears all achievements', () => {
    const session = makeSession()
    const stats = makeStats({ totalSessions: 1 })

    engine.checkAfterSession(session, stats, 0, [session])
    expect(engine.getUnlockedCount()).toBeGreaterThan(0)

    engine.resetAll()
    expect(engine.getUnlockedCount()).toBe(0)
    expect(engine.isUnlocked('first_hand')).toBe(false)

    // Sim counters also cleared
    expect(engine.getSimCount()).toBe(0)
    expect(engine.getBestSimEdge()).toBe(0)
  })

  it('Card Counter achievement requires 20 other unlocked', () => {
    const session = makeSession({ accuracy: 1, totalQuestions: 20, correctAnswers: 20 })
    const allModes: TrainingMode[] = [
      'speedDrill', 'tableCounting', 'deviationFlashCards',
      'deviationAtTable', 'betSpread', 'deckEstimation',
    ]
    const byMode: LifetimeStats['byMode'] = {}
    for (const mode of allModes) {
      byMode[mode] = {
        totalSessions: 100,
        totalQuestions: 2000,
        totalCorrect: 1900,
        accuracy: 0.95,
        bestAccuracy: 1,
        totalPracticeSeconds: 200000,
        bestStreak: 50,
      }
    }

    const allSessions = [
      ...([CountingSystemId.HiLo, CountingSystemId.KO, CountingSystemId.OmegaII,
        CountingSystemId.ZenCount, CountingSystemId.WongHalves, CountingSystemId.Red7] as const)
        .map(sys => makeSession({ countingSystem: sys })),
    ]

    const stats = makeStats({
      totalSessions: 200,
      totalPracticeSeconds: 200000,
      byMode,
    })

    // Check achievements - many should unlock from the high stats
    engine.checkAfterSession(session, stats, 30, allSessions)

    // After all checks, card_counter may be unlocked if 20+ others are
    const unlockedCount = engine.getUnlockedCount()
    if (unlockedCount >= 21) {
      // card_counter itself is included, so 21 means 20 others + card_counter
      expect(engine.isUnlocked('card_counter')).toBe(true)
    }
  })

  describe('new requirement types', () => {
    it('daily_completed reads from localStorage', () => {
      localStorage.setItem('bjt_daily_challenge', JSON.stringify({
        current: { challengeId: 'x', date: '2026-03-26', progress: 0, completed: false, completedAt: null },
        completedDates: ['2026-03-25', '2026-03-24'],
        totalCompleted: 2,
        totalXP: 100,
      }))
      expect(engine.getDailyCompleted()).toBe(2)
    })

    it('weekly_completed reads from localStorage', () => {
      localStorage.setItem('bjt_weekly_challenges', JSON.stringify({
        current: { challengeId: 'x', weekId: '2026-03-23', progress: 0, completed: false, completedAt: null },
        completedWeeks: ['2026-03-16'],
        totalCompleted: 1,
        totalXP: 300,
      }))
      expect(engine.getWeeklyCompleted()).toBe(1)
    })

    it('daily_streak computes streak from completedDates', () => {
      const today = new Date().toISOString().slice(0, 10)
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
      const dayBefore = new Date(Date.now() - 86400000 * 2).toISOString().slice(0, 10)

      localStorage.setItem('bjt_daily_challenge', JSON.stringify({
        current: { challengeId: 'x', date: today, progress: 0, completed: false, completedAt: null },
        completedDates: [dayBefore, yesterday, today],
        totalCompleted: 3,
        totalXP: 150,
      }))
      expect(engine.getDailyStreak()).toBe(3)
    })

    it('reach_level reads from localStorage XP', () => {
      // Level 5 requires 1000 XP
      localStorage.setItem('bjt_level_xp', '1000')
      expect(engine.getCurrentLevel()).toBe(5)
    })

    it('reach_level counts from level 1, so a new learner has made no progress', () => {
      // "Aufsteiger — 20 % geschafft" for a level-1 learner with 0 XP: level
      // over target counted the level everyone starts at as progress.
      const reachFive = ALL_ACHIEVEMENTS.find(a => a.id === 'level_5')!
      expect(reachFive.requirement).toMatchObject({ type: 'reach_level', value: 5 })
      expect(engine.getProgress(reachFive, makeStats(), 0, [])).toBe(0)

      // Level 3 is two of the four steps from 1 to 5.
      localStorage.setItem('bjt_level_xp', '200')
      expect(engine.getCurrentLevel()).toBe(3)
      expect(engine.getProgress(reachFive, makeStats(), 0, [])).toBe(50)
    })

    it('total_hands checks stats.totalQuestions', () => {
      const session = makeSession()
      const stats = makeStats({ totalSessions: 1, totalQuestions: 5000 })
      const achievement = ALL_ACHIEVEMENTS.find(a => a.id === 'five_thousand_hands')!
      const progress = engine.getProgress(achievement, stats, 0, [session])
      expect(progress).toBe(100)
    })

    it('total_hours checks stats.totalPracticeSeconds', () => {
      const session = makeSession()
      const stats = makeStats({ totalPracticeSeconds: 20 * 3600 })
      const achievement = ALL_ACHIEVEMENTS.find(a => a.id === 'twenty_hours')!
      const progress = engine.getProgress(achievement, stats, 0, [session])
      expect(progress).toBe(100)
    })

    it('perfect_sessions counts 100% accuracy sessions with min 10 questions', () => {
      const perfectSession = makeSession({ accuracy: 1, totalQuestions: 15, correctAnswers: 15 })
      const shortSession = makeSession({ accuracy: 1, totalQuestions: 5, correctAnswers: 5 })
      const normalSession = makeSession({ accuracy: 0.8, totalQuestions: 20, correctAnswers: 16 })
      const allSessions = [perfectSession, perfectSession, perfectSession, shortSession, normalSession]
      const stats = makeStats({ totalSessions: 5 })

      const achievement = ALL_ACHIEVEMENTS.find(a => a.id === 'triple_perfect')!
      const progress = engine.getProgress(achievement, stats, 0, allSessions)
      expect(progress).toBe(100) // 3 perfect sessions
    })

    it('the ring of an accuracy award ignores sessions too small to unlock it', () => {
      const three = makeSession({ mode: 'deviationFlashCards', accuracy: 1, totalQuestions: 3, correctAnswers: 3, details: { type: 'deviationFlashCards', deviationSet: 'all', perDeviation: {} } })
      const full = makeSession({ accuracy: 0.6, totalQuestions: 20, correctAnswers: 12 })
      for (const id of ['sharp_eye', 'precision', 'sniper']) {
        const achievement = ALL_ACHIEVEMENTS.find(a => a.id === id)!
        expect(engine.getProgress(achievement, makeStats(), 0, [three]), id).toBe(0)
        expect(engine.getProgress(achievement, makeStats(), 0, [three, full]), id).toBeCloseTo(60 / achievement.requirement.value * 100)
      }
    })

    it('a "Drill these hands" round unlocks no accuracy award and is no perfect session', () => {
      // Ten misses dealt again right after their answers were shown, all right.
      const redo = () => makeSession({
        mode: 'deviationFlashCards', accuracy: 1, totalQuestions: 10, correctAnswers: 10,
        details: { type: 'deviationFlashCards', deviationSet: 'all', perDeviation: {}, redo: true },
      })
      const all = [redo(), redo(), redo()]
      const ids = engine.checkAfterSession(all[2], makeStats({ totalSessions: 3 }), 0, all).map(a => a.id)
      for (const id of ['sharp_eye', 'precision', 'sniper', 'perfection', 'triple_perfect']) expect(ids, id).not.toContain(id)
      for (const id of ['sharp_eye', 'triple_perfect']) {
        expect(engine.getProgress(ALL_ACHIEVEMENTS.find(a => a.id === id)!, makeStats(), 0, all), id).toBe(0)
      }
    })

    it('master_collector requires 50 other unlocked achievements', () => {
      const achievement = ALL_ACHIEVEMENTS.find(a => a.id === 'master_collector')!
      const stats = makeStats()
      // No unlocked achievements → 0%
      expect(engine.getProgress(achievement, stats, 0, [])).toBe(0)
    })
  })

  describe('casino session achievements', () => {
    function makeCasinoSession(overrides: Record<string, unknown> = {}) {
      return makeSession({
        mode: 'casinoSession',
        details: {
          type: 'casinoSession' as const,
          handsPlayed: 20,
          netProfit: 500,
          overallScore: 85,
          grade: 'B+',
          betAccuracy: 80,
          playAccuracy: 90,
          countAccuracy: 75,
          totalCountChecks: 20,
          deviationAccuracy: 80,
          totalDeviationSituations: 10,
          numBots: 3,
          hadBlackjack: false,
          longestWinStreak: 3,
          splitAces: false,
          maxSplitHands: 1,
          ...overrides,
        },
        ...('accuracy' in overrides ? { accuracy: overrides.accuracy as number } : {}),
      })
    }

    it('casino session first session achievement unlocks', () => {
      const session = makeCasinoSession()
      const stats = makeStats({
        totalSessions: 1,
        byMode: {
          casinoSession: {
            totalSessions: 1,
            totalQuestions: 40,
            totalCorrect: 32,
            accuracy: 0.8,
            bestAccuracy: 0.8,
            totalPracticeSeconds: 300,
            bestStreak: 0,
          },
        },
      })

      const unlocked = engine.checkAfterSession(session, stats, 0, [session])
      expect(unlocked.some(a => a.id === 'casino_first_session')).toBe(true)
    })

    it('a Just-Blackjack session cannot buy the betting achievement (regression)', () => {
      // In basic play every bet is recorded as correct, so betAccuracy is 100
      // by construction. Without the play-style guard this unlocked
      // casino_bet_master for playing a single session without a count.
      const stats = makeStats({ totalSessions: 1, byMode: { casinoSession: { totalSessions: 1, totalQuestions: 40, totalCorrect: 32, accuracy: 0.8, bestAccuracy: 0.8, totalPracticeSeconds: 300, bestStreak: 0 } } })

      const basic = makeCasinoSession({ playStyle: 'basic', betAccuracy: 100, totalCountChecks: 0, totalDeviationSituations: 0 })
      const unlockedBasic = engine.checkAfterSession(basic, stats, 0, [basic])
      expect(unlockedBasic.some(a => a.id === 'casino_bet_master')).toBe(false)
      expect(unlockedBasic.some(a => a.id === 'casino_triple_threat')).toBe(false)

      // Control: the same numbers in a counting session do unlock it.
      const counting = makeCasinoSession({ playStyle: 'counting', betAccuracy: 100 })
      const unlockedCounting = engine.checkAfterSession(counting, stats, 0, [counting])
      expect(unlockedCounting.some(a => a.id === 'casino_bet_master')).toBe(true)
    })

    it('casino grade A+ achievement requires 95%+', () => {
      // 94% — not enough
      const lowSession = makeCasinoSession({ overallScore: 94, grade: 'A' })
      const stats = makeStats({ totalSessions: 1, byMode: { casinoSession: { totalSessions: 1, totalQuestions: 40, totalCorrect: 32, accuracy: 0.8, bestAccuracy: 0.94, totalPracticeSeconds: 300, bestStreak: 0 } } })

      let unlocked = engine.checkAfterSession(lowSession, stats, 0, [lowSession])
      expect(unlocked.some(a => a.id === 'casino_valedictorian')).toBe(false)

      // 96% — enough
      const highSession = makeCasinoSession({ overallScore: 96, grade: 'A+' })
      unlocked = engine.checkAfterSession(highSession, stats, 0, [highSession])
      expect(unlocked.some(a => a.id === 'casino_valedictorian')).toBe(true)
    })

    it('casino triple threat requires 90% in all three', () => {
      // One below threshold
      const session89 = makeCasinoSession({ betAccuracy: 95, playAccuracy: 95, countAccuracy: 89 })
      const stats = makeStats({ totalSessions: 1, byMode: { casinoSession: { totalSessions: 1, totalQuestions: 40, totalCorrect: 32, accuracy: 0.8, bestAccuracy: 0.8, totalPracticeSeconds: 300, bestStreak: 0 } } })

      let unlocked = engine.checkAfterSession(session89, stats, 0, [session89])
      expect(unlocked.some(a => a.id === 'casino_triple_threat')).toBe(false)

      // All three at 90%+
      const sessionAll90 = makeCasinoSession({ betAccuracy: 92, playAccuracy: 91, countAccuracy: 90 })
      unlocked = engine.checkAfterSession(sessionAll90, stats, 0, [sessionAll90])
      expect(unlocked.some(a => a.id === 'casino_triple_threat')).toBe(true)
    })

    it('count/deviation/triple achievements need a real sample (no empty-denominator 100%)', () => {
      const stats = makeStats({ totalSessions: 1, byMode: { casinoSession: { totalSessions: 1, totalQuestions: 40, totalCorrect: 40, accuracy: 1, bestAccuracy: 1, totalPracticeSeconds: 300, bestStreak: 0 } } })

      // Counting off (0 checks) but countAccuracy defaulted to 100 → must NOT unlock.
      const noCount = makeCasinoSession({
        countAccuracy: 100, totalCountChecks: 0,
        betAccuracy: 100, playAccuracy: 100,
      })
      let unlocked = engine.checkAfterSession(noCount, stats, 0, [noCount])
      expect(unlocked.some(a => a.id === 'casino_triple_threat')).toBe(false)
      expect(unlocked.some(a => a.id === 'casino_eagle_eye')).toBe(false)
      expect(unlocked.some(a => a.id === 'tc_sharpshooter')).toBe(false)

      // No deviation situations but deviationAccuracy defaulted to 100 → must NOT unlock.
      const noDev = makeCasinoSession({ deviationAccuracy: 100, totalDeviationSituations: 0 })
      unlocked = engine.checkAfterSession(noDev, stats, 0, [noDev])
      expect(unlocked.some(a => a.id === 'deviation_ace')).toBe(false)

      // A short session must not earn a grade achievement on a lucky hand or two.
      const shortGrade = makeCasinoSession({ handsPlayed: 3, overallScore: 100, grade: 'A+' })
      unlocked = engine.checkAfterSession(shortGrade, stats, 0, [shortGrade])
      expect(unlocked.some(a => a.id === 'casino_valedictorian')).toBe(false)
      // …but a full-length A+ session does earn it.
      const fullGrade = makeCasinoSession({ handsPlayed: 20, overallScore: 100, grade: 'A+' })
      unlocked = engine.checkAfterSession(fullGrade, stats, 0, [fullGrade])
      expect(unlocked.some(a => a.id === 'casino_valedictorian')).toBe(true)
    })

    it('play and bet accuracy need a real session, not one hand (regression)', () => {
      // One hand played by the chart is 100 % play accuracy; one bet, 100 %.
      const stats = makeStats({ totalSessions: 1, byMode: { casinoSession: { totalSessions: 1, totalQuestions: 40, totalCorrect: 32, accuracy: 0.8, bestAccuracy: 0.8, totalPracticeSeconds: 300, bestStreak: 0 } } })
      const figures = { playStyle: 'counting', betAccuracy: 100, playAccuracy: 100, countAccuracy: 100 }
      const guarded = ['casino_perfect_play', 'casino_bet_master', 'casino_triple_threat']

      const short = makeCasinoSession({ ...figures, handsPlayed: 19 })
      const ids = engine.checkAfterSession(short, stats, 0, [short]).map(a => a.id)
      for (const id of guarded) expect(ids, id).not.toContain(id)
      // And the ring of a locked award is not full.
      for (const id of guarded) {
        expect(engine.getProgress(ALL_ACHIEVEMENTS.find(a => a.id === id)!, stats, 0, [short]), id).toBe(0)
      }

      const full = makeCasinoSession({ ...figures, handsPlayed: 20 })
      const fullIds = engine.checkAfterSession(full, stats, 0, [short, full]).map(a => a.id)
      for (const id of guarded) expect(fullIds, id).toContain(id)
    })

    it('the ring of a grade award counts only sessions that could unlock it', () => {
      const stats = makeStats()
      const short = makeCasinoSession({ handsPlayed: 10, overallScore: 97, totalCountChecks: 2, totalDeviationSituations: 1, countAccuracy: 100, deviationAccuracy: 100 })
      const progress = (id: string, all: TrainingSessionResult[]) =>
        engine.getProgress(ALL_ACHIEVEMENTS.find(a => a.id === id)!, stats, 0, all)
      for (const id of ['casino_passing_grade', 'casino_valedictorian', 'casino_pro', 'casino_eagle_eye', 'deviation_ace']) {
        expect(progress(id, [short, short, short]), id).toBe(0)
      }
      const real = makeCasinoSession({ overallScore: 97 })
      expect(progress('casino_valedictorian', [short, real])).toBe(100)
      expect(progress('casino_pro', [short, real])).toBeCloseTo(100 / 3)
    })

    it('casino streak 5 counts consecutive wins', () => {
      // 4 streak — not enough
      const session4 = makeCasinoSession({ longestWinStreak: 4 })
      const stats = makeStats({ totalSessions: 1, byMode: { casinoSession: { totalSessions: 1, totalQuestions: 40, totalCorrect: 32, accuracy: 0.8, bestAccuracy: 0.8, totalPracticeSeconds: 300, bestStreak: 0 } } })

      let unlocked = engine.checkAfterSession(session4, stats, 0, [session4])
      expect(unlocked.some(a => a.id === 'casino_hot_streak')).toBe(false)

      // 5 streak — enough
      const session5 = makeCasinoSession({ longestWinStreak: 5 })
      unlocked = engine.checkAfterSession(session5, stats, 0, [session5])
      expect(unlocked.some(a => a.id === 'casino_hot_streak')).toBe(true)
    })

    it('casino achievements do not unlock from non-casino sessions', () => {
      const speedSession = makeSession({ mode: 'speedDrill', accuracy: 0.95 })
      const stats = makeStats({ totalSessions: 1 })

      const unlocked = engine.checkAfterSession(speedSession, stats, 0, [speedSession])
      const casinoIds = unlocked.filter(a => a.id.startsWith('casino_'))
      expect(casinoIds.length).toBe(0)
    })
  })

  describe('bankroll tracker achievements', () => {
    function setTrackerData(sessions: Array<{ result: number; date: string; hoursPlayed?: number; casino?: string }>, startingBankroll = 10000) {
      localStorage.setItem('bjt_bankroll_tracker', JSON.stringify({
        state: {
          sessions: sessions.map((s, i) => ({
            id: `t${i}`,
            date: s.date,
            casino: s.casino ?? 'Test Casino',
            result: s.result,
            hoursPlayed: s.hoursPlayed ?? 3,
            notes: '',
            createdAt: i,
          })),
          startingBankroll,
        },
        version: 0,
      }))
    }

    it('tracker_sessions achievement unlocks at correct count', () => {
      setTrackerData([
        { result: 100, date: '2026-03-01' },
        { result: -50, date: '2026-03-02' },
        { result: 200, date: '2026-03-03' },
        { result: 100, date: '2026-03-04' },
        { result: -30, date: '2026-03-05' },
      ])

      const unlocked = engine.checkAfterBankrollUpdate()
      const ids = unlocked.map(a => a.id)
      expect(ids).toContain('tracker_first_session')
      expect(ids).toContain('tracker_5_sessions')
      expect(ids).not.toContain('tracker_10_sessions')
    })

    it('tracker_win_streak calculates correctly', () => {
      setTrackerData([
        { result: 100, date: '2026-03-01' },
        { result: 200, date: '2026-03-02' },
        { result: 300, date: '2026-03-03' },
        { result: -50, date: '2026-03-04' },
      ])

      const unlocked = engine.checkAfterBankrollUpdate()
      const ids = unlocked.map(a => a.id)
      expect(ids).toContain('tracker_win_streak_3')
    })

    it('tracker_comeback detects win after 3 losses', () => {
      setTrackerData([
        { result: -100, date: '2026-03-01' },
        { result: -200, date: '2026-03-02' },
        { result: -150, date: '2026-03-03' },
        { result: 500, date: '2026-03-04' },
      ])

      const unlocked = engine.checkAfterBankrollUpdate()
      const ids = unlocked.map(a => a.id)
      expect(ids).toContain('tracker_comeback')
    })

    it('tracker_profit_1000 triggers at $1000', () => {
      setTrackerData([
        { result: 600, date: '2026-03-01' },
        { result: 500, date: '2026-03-02' },
      ])

      const unlocked = engine.checkAfterBankrollUpdate()
      const ids = unlocked.map(a => a.id)
      expect(ids).toContain('tracker_profit_1000')
    })

    it('tracker_first_win unlocks with a winning session', () => {
      setTrackerData([
        { result: -100, date: '2026-03-01' },
        { result: 200, date: '2026-03-02' },
      ])

      const unlocked = engine.checkAfterBankrollUpdate()
      const ids = unlocked.map(a => a.id)
      expect(ids).toContain('tracker_first_win')
    })

    it('tracker_session_hours unlocks for 3+ hour session', () => {
      setTrackerData([
        { result: 100, date: '2026-03-01', hoursPlayed: 3.5 },
      ])

      const unlocked = engine.checkAfterBankrollUpdate()
      const ids = unlocked.map(a => a.id)
      expect(ids).toContain('tracker_long_session')
    })

    it('tracker_single_session_profit unlocks for $500+ win', () => {
      setTrackerData([
        { result: 100, date: '2026-03-01' },
        { result: 550, date: '2026-03-02' },
      ])

      const unlocked = engine.checkAfterBankrollUpdate()
      const ids = unlocked.map(a => a.id)
      expect(ids).toContain('tracker_big_win')
    })

    it('tracker progress shows correct percentage', () => {
      setTrackerData([
        { result: 100, date: '2026-03-01' },
        { result: 200, date: '2026-03-02' },
      ])

      const session = makeSession()
      const stats = makeStats()
      const achievement = ALL_ACHIEVEMENTS.find(a => a.id === 'tracker_5_sessions')!
      const progress = engine.getProgress(achievement, stats, 0, [session])
      expect(progress).toBe(40) // 2/5 = 40%
    })
  })

})

// ── Balance-pass requirement types (2026-07) ─────────────────────────────
describe('AchievementEngine — balance-pass requirement types', () => {
  let engine: AchievementEngine

  beforeEach(() => {
    localStorage.clear()
    engine = new AchievementEngine()
  })

  const modeStats = (bestAccuracy: number) => ({
    totalSessions: 5, totalQuestions: 50, totalCorrect: 45,
    accuracy: bestAccuracy, bestAccuracy, totalPracticeSeconds: 300, bestStreak: 8,
  })
  const allModes = (bestAccuracy: number): LifetimeStats['byMode'] => {
    const by: LifetimeStats['byMode'] = {}
    for (const m of ['speedDrill', 'deviationFlashCards', 'betSpread', 'deckEstimation', 'casinoSession'] as TrainingMode[]) {
      by[m] = modeStats(bestAccuracy)
    }
    return by
  }
  const unlock = (session: TrainingSessionResult, stats = makeStats(), all = [session]) =>
    engine.checkAfterSession(session, stats, 0, all).map(a => a.id)

  it('session_streak: In The Zone at 20, Unbreakable at 50', () => {
    expect(unlock(makeSession({ bestStreak: 20 }))).toContain('in_the_zone')
    expect(unlock(makeSession({ bestStreak: 20 }))).not.toContain('unbreakable')
    expect(unlock(makeSession({ bestStreak: 50 }))).toContain('unbreakable')
  })

  it('all_modes_accuracy: Well-Rounded needs all five modes at 80%+', () => {
    expect(unlock(makeSession(), makeStats({ byMode: allModes(0.85) }))).toContain('well_rounded')
    // 90% variant also clears Renaissance Counter
    expect(unlock(makeSession(), makeStats({ byMode: allModes(0.92) }))).toContain('renaissance_counter')
  })

  it('all_modes_accuracy: not unlocked when a mode is missing', () => {
    const by = allModes(0.9)
    delete by.casinoSession
    expect(unlock(makeSession(), makeStats({ byMode: by }))).not.toContain('well_rounded')
  })

  it('sustained_accuracy: Count Expert needs 20 sessions averaging 90%+', () => {
    const mk = (acc: number) => makeSession({ mode: 'speedDrill', accuracy: acc })
    const nineteen = Array.from({ length: 19 }, () => mk(0.95))
    // 19 sessions → not enough count
    expect(unlock(mk(0.95), makeStats(), [...nineteen])).not.toContain('count_expert')
    // 20 sessions averaging 95% → unlocks
    expect(unlock(mk(0.95), makeStats(), [mk(0.95), ...nineteen])).toContain('count_expert')
    // 20 sessions averaging 85% → below threshold
    const low = Array.from({ length: 20 }, () => mk(0.85))
    expect(unlock(mk(0.85), makeStats(), low)).not.toContain('count_expert')
  })

  it('session_duration: Marathon Mind at 60 minutes', () => {
    expect(unlock(makeSession({ durationSeconds: 3600 }))).toContain('marathon_mind')
    expect(unlock(makeSession({ durationSeconds: 1800 }))).not.toContain('marathon_mind')
  })

  it('night_session: Night Owl for a session started before 5am', () => {
    const night = makeSession({ timestamp: new Date(2026, 2, 1, 2, 0, 0).toISOString() })
    const day = makeSession({ timestamp: new Date(2026, 2, 1, 14, 0, 0).toISOString() })
    expect(unlock(night)).toContain('night_owl')
    expect(unlock(day)).not.toContain('night_owl')
  })

  it('quickfire_accuracy: Quick Draw needs a Quick Fire session at 90%+', () => {
    const qf = makeSession({ mode: 'deckEstimation', accuracy: 0.9, details: { type: 'deckEstimation', deckCount: 6, accuracyMode: 'half', quickFire: true, estimations: [] } })
    const normal = makeSession({ mode: 'deckEstimation', accuracy: 0.95, details: { type: 'deckEstimation', deckCount: 6, accuracyMode: 'half', quickFire: false, estimations: [] } })
    // Three answers are not a result, here as for every accuracy award —
    // and they do not fill the ring either.
    const three = { ...qf, id: 'three', totalQuestions: 3, correctAnswers: 3, accuracy: 1 }
    expect(unlock(three)).not.toContain('quick_draw')
    const quickDraw = ALL_ACHIEVEMENTS.find(a => a.id === 'quick_draw')!
    expect(engine.getProgress(quickDraw, makeStats(), 0, [three])).toBe(0)
    expect(unlock(qf)).toContain('quick_draw')
    expect(unlock(normal)).not.toContain('quick_draw')
  })

  it('speed_accuracy: Blur needs 95%+ at Fast speed', () => {
    const fast = makeSession({ mode: 'speedDrill', accuracy: 0.96, details: { type: 'speedDrill', cardsPerRound: 20, speedMs: 500, rcErrors: [] } })
    const normal = makeSession({ mode: 'speedDrill', accuracy: 0.96, details: { type: 'speedDrill', cardsPerRound: 20, speedMs: 1000, rcErrors: [] } })
    expect(unlock(fast)).toContain('blur')
    expect(unlock(normal)).not.toContain('blur')
    // One round, however clean, is not a result.
    expect(unlock({ ...fast, totalQuestions: 1, correctAnswers: 1, accuracy: 1 })).not.toContain('blur')
  })

  it('casino_deviation_accuracy: Deviation Ace needs 95%+ deviation accuracy', () => {
    const casino = (dev: number) => makeSession({
      mode: 'casinoSession', accuracy: 0.9,
      details: { type: 'casinoSession', handsPlayed: 40, netProfit: 100, overallScore: 85, grade: 'B', betAccuracy: 90, playAccuracy: 90, countAccuracy: 90, totalCountChecks: 40, deviationAccuracy: dev, totalDeviationSituations: 8, numBots: 2, hadBlackjack: true, longestWinStreak: 3, splitAces: false, maxSplitHands: 2 },
    })
    expect(unlock(casino(96))).toContain('deviation_ace')
    expect(unlock(casino(80))).not.toContain('deviation_ace')
    // No deviation situations → even a defaulted 100% must not unlock it.
    const noDevSits = makeSession({
      mode: 'casinoSession', accuracy: 0.9,
      details: { type: 'casinoSession', handsPlayed: 40, netProfit: 100, overallScore: 85, grade: 'B', betAccuracy: 90, playAccuracy: 90, countAccuracy: 90, totalCountChecks: 40, deviationAccuracy: 100, totalDeviationSituations: 0, numBots: 2, hadBlackjack: true, longestWinStreak: 3, splitAces: false, maxSplitHands: 2 },
    })
    expect(unlock(noDevSits)).not.toContain('deviation_ace')
  })

  it('modes_in_day: Daily Double for all five core modes on one day', () => {
    const modes: TrainingMode[] = ['speedDrill', 'deviationFlashCards', 'betSpread', 'deckEstimation', 'casinoSession']
    const day = modes.map(m => makeSession({ mode: m, timestamp: '2026-03-01T14:00:00.000Z' }))
    expect(unlock(day[0], makeStats(), day)).toContain('daily_double')
    // four modes only → not yet
    expect(unlock(day[0], makeStats(), day.slice(0, 4))).not.toContain('daily_double')
  })

  it('modes_in_day: a day is the learner\'s calendar day, not the UTC date', () => {
    const modes: TrainingMode[] = ['speedDrill', 'deviationFlashCards', 'betSpread', 'deckEstimation', 'casinoSession']
    const local = (day: number, hour: number, minute = 30) => new Date(2026, 2, day, hour, minute).toISOString()
    const dailyDouble = ALL_ACHIEVEMENTS.find(a => a.id === 'daily_double')!
    // Four modes on the 1st, the fifth half an hour into the 2nd. East of
    // Greenwich that is still the 1st in UTC, and the sliced timestamp made
    // it one day.
    const split = modes.map((m, i) => makeSession({ mode: m, timestamp: i < 4 ? local(1, 12 + i) : local(2, 0) }))
    expect(unlock(split[4], makeStats(), split)).not.toContain('daily_double')
    expect(engine.getProgress(dailyDouble, makeStats(), 0, split)).toBe(80)
    // All five inside one local day, from just after midnight to just before
    // it: one day, wherever the UTC date turns over.
    const hours = [0, 6, 12, 18, 23]
    const oneDay = modes.map((m, i) => makeSession({ mode: m, timestamp: local(1, hours[i]) }))
    expect(unlock(oneDay[4], makeStats(), oneDay)).toContain('daily_double')
  })

  it('deviation_set_mastery: Fab Four unlocks when all four Fab 4 deviations are mastered', () => {
    const per: Record<string, { correct: number; incorrect: number }> = {}
    for (const d of FAB_4) per[d.name] = { correct: 4, incorrect: 0 } // 100% over 4 attempts each
    const session = makeSession({
      mode: 'deviationFlashCards',
      details: { type: 'deviationFlashCards', deviationSet: 'fab4', perDeviation: per },
    })
    const unlocked = engine.checkAfterSession(session, makeStats(), 0, [session]).map(a => a.id)
    expect(unlocked).toContain('fab_four_master')
    expect(unlocked).not.toContain('deviation_sage') // the 18 are not all mastered
  })

  it('deviation_set_mastery: not mastered below the accuracy bar', () => {
    const per: Record<string, { correct: number; incorrect: number }> = {}
    for (const d of FAB_4) per[d.name] = { correct: 2, incorrect: 6 } // 25% accuracy
    const session = makeSession({
      mode: 'deviationFlashCards',
      details: { type: 'deviationFlashCards', deviationSet: 'fab4', perDeviation: per },
    })
    const unlocked = engine.checkAfterSession(session, makeStats(), 0, [session]).map(a => a.id)
    expect(unlocked).not.toContain('fab_four_master')
  })

  it('meta_unlocks: getProgress reflects other unlocks', () => {
    // Renamed to "Achievement Hunter" but keeps its id for storage compatibility.
    const hunter = ALL_ACHIEVEMENTS.find(a => a.id === 'card_counter')!
    expect(hunter.requirement.type).toBe('meta_unlocks')
    // Unlock 10 achievements via a rich session, then progress toward 20 should be > 0
    engine.checkAfterSession(makeSession({ bestStreak: 20, accuracy: 1, totalQuestions: 20, correctAnswers: 20 }), makeStats({ byMode: allModes(0.95), totalSessions: 5 }), 5, [makeSession()])
    const progress = engine.getProgress(hunter, makeStats(), 0, [])
    expect(progress).toBeGreaterThan(0)
  })
})

/**
 * Nothing done, nothing shown. A ring that is partly full on an award nobody
 * has worked towards says "you are on your way" to someone who has not
 * started — the empty awards page showed four of them, all level awards.
 */
describe('AchievementEngine — a learner with nothing behind them', () => {
  beforeEach(() => localStorage.clear())

  it('has made no progress towards any award', () => {
    const engine = new AchievementEngine()
    const nothing = makeStats({
      totalSessions: 0, totalQuestions: 0, totalCorrect: 0, totalPracticeSeconds: 0,
      overallAccuracy: 0, bestStreak: 0, byMode: {}, dailyStats: [],
    })
    const started = ALL_ACHIEVEMENTS
      .map(a => ({ id: a.id, progress: engine.getProgress(a, nothing, 0, []) }))
      .filter(x => x.progress !== 0)
    expect(started).toEqual([])
  })
})

describe('AchievementEngine — mergeUnlocked (cloud union)', () => {
  const KEY = 'bjt_achievements'

  beforeEach(() => localStorage.clear())

  /** Seed the local unlock set, then build an engine that loads it. */
  function seed(local: { achievementId: string; unlockedAt: number }[]) {
    localStorage.setItem(KEY, JSON.stringify(local))
    return new AchievementEngine()
  }

  it('adds remote unlocks that are not present locally', () => {
    const engine = seed([{ achievementId: 'first_hand', unlockedAt: 1000 }])
    engine.mergeUnlocked([{ achievementId: 'night_owl', unlockedAt: 2000 }])
    expect(engine.isUnlocked('first_hand')).toBe(true)
    expect(engine.isUnlocked('night_owl')).toBe(true)
    expect(engine.getUnlockedCount()).toBe(2)
  })

  it('returns local-only entries so the caller can push them to the cloud', () => {
    const engine = seed([
      { achievementId: 'first_hand', unlockedAt: 1000 },
      { achievementId: 'night_owl', unlockedAt: 1500 },
    ])
    const localOnly = engine.mergeUnlocked([{ achievementId: 'night_owl', unlockedAt: 900 }])
    expect(localOnly.map(u => u.achievementId)).toEqual(['first_hand'])
  })

  it('keeps the earliest unlock time on conflict', () => {
    const engine = seed([{ achievementId: 'first_hand', unlockedAt: 5000 }])
    engine.mergeUnlocked([{ achievementId: 'first_hand', unlockedAt: 1000 }])
    const entry = engine.getUnlocked().find(u => u.achievementId === 'first_hand')!
    expect(entry.unlockedAt).toBe(1000)
    expect(engine.getUnlockedCount()).toBe(1)
  })

  it('ignores unknown remote ids so a stale cloud row cannot inflate the count', () => {
    const engine = seed([])
    const localOnly = engine.mergeUnlocked([{ achievementId: 'not_a_real_achievement', unlockedAt: 1 }])
    expect(engine.getUnlockedCount()).toBe(0)
    expect(localOnly).toEqual([])
  })

  it('persists the merged set across a reload', () => {
    const engine = seed([{ achievementId: 'first_hand', unlockedAt: 1000 }])
    engine.mergeUnlocked([{ achievementId: 'night_owl', unlockedAt: 2000 }])
    const reloaded = new AchievementEngine()
    expect(reloaded.isUnlocked('night_owl')).toBe(true)
    expect(reloaded.getUnlockedCount()).toBe(2)
  })
})

describe('AchievementEngine — setSimCounters (cloud hydration)', () => {
  beforeEach(() => localStorage.clear())

  it('overwrites the sim counters and persists them', () => {
    const engine = new AchievementEngine()
    engine.setSimCounters(7, 150)
    expect(engine.getSimCount()).toBe(7)
    expect(engine.getBestSimEdge()).toBe(150)
    const reloaded = new AchievementEngine()
    expect(reloaded.getSimCount()).toBe(7)
    expect(reloaded.getBestSimEdge()).toBe(150)
  })

  it('floors and clamps to non-negative integers', () => {
    const engine = new AchievementEngine()
    engine.setSimCounters(-3, 12.8)
    expect(engine.getSimCount()).toBe(0)
    expect(engine.getBestSimEdge()).toBe(12)
  })
})
