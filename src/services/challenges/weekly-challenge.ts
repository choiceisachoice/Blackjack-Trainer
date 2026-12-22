import { countSessions, provesAccuracy } from '../accuracy-sample'
import type { TrainingSessionResult } from '../stats-types'
import type {
  WeeklyChallengeDefinition,
  WeeklyChallengeState,
  WeeklyChallengeStorage,
} from './challenge-types'
import { WEEKLY_CHALLENGE_POOL } from './weekly-challenge-pool'
import {
  selectChallenge,
  isReachable,
  isPaceable,
  hashToIndex as hashKeyToIndex,
  type LearnerContext,
} from './challenge-selection'
import { correctDeviations, sessionStreak } from './session-metrics'
import { mergeWeeklyChallenges, parseWeeklyChallenges } from './challenge-merge'
import { dayKey, weekStartKey, shiftDayKey } from '../date-utils'

const STORAGE_KEY = 'bjt_weekly_challenges'

/**
 * Core engine for the Weekly Challenge system.
 *
 * Deterministically selects one challenge per week (Mon–Sun) from the pool.
 * Tracks progress, completion, streaks, and XP via localStorage.
 */
export class WeeklyChallengeEngine {
  private storage: WeeklyChallengeStorage
  private context: LearnerContext
  private hydrateListeners = new Set<() => void>()

  /**
   * @param context Where the learner stands. Defaults to unplaced and free —
   *   the safe assumption until the store knows better.
   */
  constructor(context: LearnerContext = { stage: null, isPro: false }) {
    this.context = context
    this.storage = this.loadFromStorage()
    this.ensureThisWeeksChallenge()
  }

  /**
   * djb2 hash of a string → bounded index into a pool.
   * Deterministic: same string always returns the same index.
   */
  hashToIndex(str: string, poolSize: number): number {
    return hashKeyToIndex(str, poolSize)
  }

  /**
   * Tell the engine where the learner stands, so selection can fit them.
   *
   * Every mode-bound weekly challenge requires the Pro-gated Casino Session, so
   * without this a free account's weekly challenge was unwinnable outright
   * whenever the hash landed on one.
   */
  setLearnerContext(context: LearnerContext): void {
    this.context = context
    this.ensureThisWeeksChallenge()

    // Swapped only while nothing has been earned against it. "Does not fit"
    // includes the plan: seven daily challenges for someone who trains on
    // five days is as unwinnable as a locked screen.
    const current = this.getThisWeekChallenge()
    const fits = isReachable(current, context) && isPaceable(current, context, 'week')
    if (this.storage.current.progress === 0 && !this.storage.current.completed && !fits) {
      const replacement = selectChallenge(WEEKLY_CHALLENGE_POOL, this.getWeekId(), context, 'week')
      if (replacement.id !== current.id) {
        this.storage.current = { ...this.storage.current, challengeId: replacement.id }
        this.saveToStorage()
      }
    }
  }

  /**
   * Get the Monday (YYYY-MM-DD) of the current local week (ISO 8601).
   */
  getWeekId(): string {
    return weekStartKey()
  }

  /**
   * Get this week's challenge definition.
   *
   * Read back from storage once chosen, so a mid-week change of context cannot
   * swap out a challenge that already has progress against it.
   */
  getThisWeekChallenge(): WeeklyChallengeDefinition {
    const weekId = this.getWeekId()
    // Optional chaining is load-bearing: the constructor builds default storage
    // by asking for this week's challenge, so this runs once before `storage`
    // is assigned. No stored state then — selecting fresh is correct.
    const current = this.storage?.current
    if (current?.weekId === weekId) {
      const stored = WEEKLY_CHALLENGE_POOL.find(c => c.id === current.challengeId)
      if (stored) return stored
    }
    return selectChallenge(WEEKLY_CHALLENGE_POOL, weekId, this.context, 'week')
  }

  /** Get the current state for this week's challenge. */
  getState(): WeeklyChallengeState {
    this.ensureThisWeeksChallenge()
    return { ...this.storage.current }
  }

  /** Get total weekly challenges completed all-time. */
  getTotalCompleted(): number {
    return this.storage.totalCompleted
  }

  /** Get total XP earned from weekly challenges all-time. */
  getTotalXP(): number {
    return this.storage.totalXP
  }

  /**
   * Calculate the current weekly completion streak.
   *
   * Counts consecutive completed weeks backward from this week
   * (or last week if this week isn't completed yet).
   */
  getStreak(): number {
    const thisWeek = this.getWeekId()
    // As with the days: a week ahead belongs to an earlier time zone.
    const weeks = this.storage.completedWeeks.filter(w => w <= thisWeek).sort((a, b) => b.localeCompare(a))
    if (weeks.length === 0) return 0

    const lastWeek = this.getWeekIdOffset(-1)

    // Streak must start from this week or last week
    if (weeks[0] !== thisWeek && weeks[0] !== lastWeek) return 0

    const weekSet = new Set(weeks)
    let streak = 0
    let checkWeek = weeks[0] === thisWeek ? thisWeek : lastWeek

    while (weekSet.has(checkWeek)) {
      streak++
      // Move to previous Monday
      checkWeek = this.getPreviousMonday(checkWeek)
    }

    return streak
  }

  /**
   * Get time remaining until the end of the week (Sunday 23:59:59).
   */
  getTimeRemaining(): { days: number; hours: number; minutes: number } {
    const now = new Date()
    const day = now.getDay() // 0=Sun, 1=Mon, …, 6=Sat (local)
    const daysUntilSunday = day === 0 ? 0 : 7 - day
    // End of week = Sunday 23:59:59 local time
    const endOfWeek = new Date(
      now.getFullYear(), now.getMonth(), now.getDate() + daysUntilSunday,
      23, 59, 59,
    )

    const diffMs = Math.max(0, endOfWeek.getTime() - now.getTime())
    const totalMinutes = Math.floor(diffMs / 60000)
    const totalHours = Math.floor(totalMinutes / 60)
    const days = Math.floor(totalHours / 24)
    const hours = totalHours % 24
    const minutes = totalMinutes % 60

    return { days, hours, minutes }
  }

  /**
   * Update challenge progress based on a completed session.
   *
   * @param session The just-completed session.
   * @param allWeekSessions All sessions recorded this week (including the new one).
   * @returns `true` if the challenge was just completed by this update.
   */
  updateProgress(
    session: TrainingSessionResult,
    allWeekSessions: TrainingSessionResult[],
  ): boolean {
    this.adoptOtherTabs()
    this.ensureThisWeeksChallenge()

    // Already completed — no-op
    if (this.storage.current.completed) return false

    const challenge = this.getThisWeekChallenge()
    const wasBelowTarget = this.storage.current.progress < challenge.target

    this.computeProgress(challenge, session, allWeekSessions)

    const nowComplete = this.storage.current.progress >= challenge.target

    if (wasBelowTarget && nowComplete) {
      this.storage.current.completed = true
      this.storage.current.completedAt = new Date().toISOString()
      const weekId = this.getWeekId()
      if (!this.storage.completedWeeks.includes(weekId)) {
        this.storage.completedWeeks.push(weekId)
      }
      this.storage.totalCompleted++
      this.storage.totalXP += challenge.xpReward
      this.saveToStorage()
      return true
    }

    this.saveToStorage()
    return false
  }

  /** Everything this device knows, as it travels to the account. */
  getStorage(): WeeklyChallengeStorage {
    this.ensureThisWeeksChallenge()
    return { ...this.storage, current: { ...this.storage.current }, completedWeeks: [...this.storage.completedWeeks] }
  }

  /**
   * Put the state merged with the account's copy on this device. Pays nothing:
   * the XP of what was completed elsewhere arrives with the account's level.
   *
   * @param merged - From `challenge-merge.ts`
   */
  hydrate(merged: WeeklyChallengeStorage): void {
    this.storage = { ...merged, current: { ...merged.current }, completedWeeks: [...merged.completedWeeks] }
    this.ensureThisWeeksChallenge()
    this.markCompletedElsewhere()
    this.saveToStorage()
    this.hydrateListeners.forEach(l => l())
  }

  /**
   * Hear about a merge with the account, to redraw.
   *
   * @param listener - Called after each {@link hydrate}
   * @returns A function that stops listening
   */
  onHydrated(listener: () => void): () => void {
    this.hydrateListeners.add(listener)
    return () => { this.hydrateListeners.delete(listener) }
  }

  /** Reload state from localStorage (useful after external mutation in tests). */
  reloadFromStorage(): void {
    this.storage = this.loadFromStorage()
  }

  /** Clear all weekly challenge data from localStorage. */
  resetAll(): void {
    localStorage.removeItem(STORAGE_KEY)
    this.storage = {
      current: this.createFreshState(),
      completedWeeks: [],
      totalCompleted: 0,
      totalXP: 0,
    }
  }

  // ── Private ─────────────────────────────────────────────────

  private computeProgress(
    challenge: WeeklyChallengeDefinition,
    session: TrainingSessionResult,
    allWeekSessions: TrainingSessionResult[],
  ): void {
    const filtered = challenge.requiredMode
      ? allWeekSessions.filter(s => s.mode === challenge.requiredMode)
      : allWeekSessions

    switch (challenge.type) {
      case 'play_sessions':
        this.storage.current.progress = countSessions(filtered)
        break

      case 'play_hands':
        this.storage.current.progress = filtered.reduce(
          (sum, s) => sum + s.totalQuestions, 0,
        )
        break

      case 'play_minutes':
        this.storage.current.progress = Math.floor(
          filtered.reduce((sum, s) => sum + s.durationSeconds, 0) / 60,
        )
        break

      case 'deviation_correct':
        this.storage.current.progress = allWeekSessions.reduce((sum, s) => sum + correctDeviations(s), 0)
        break

      case 'earn_profit': {
        const totalProfit = filtered.reduce((sum, s) => {
          if (s.details.type === 'casinoSession') {
            return sum + s.details.netProfit
          }
          return sum
        }, 0)
        this.storage.current.progress = Math.max(0, totalProfit)
        break
      }

      case 'unique_days': {
        // The learner's own calendar days. The timestamp is UTC: sliced, an
        // evening and the next morning in New York were one "day", and two
        // sessions either side of 19:00 were two.
        const dates = new Set(
          filtered.map(s => dayKey(s.timestamp)),
        )
        this.storage.current.progress = dates.size
        break
      }

      case 'unique_modes': {
        const modes = new Set(
          filtered.map(s => s.mode),
        )
        this.storage.current.progress = modes.size
        break
      }

      case 'sessions_with_accuracy': {
        const minAcc = (challenge.minAccuracy ?? 0) / 100
        const qualifying = filtered.filter(s => provesAccuracy(s) && s.accuracy >= minAcc)
        this.storage.current.progress = qualifying.length
        break
      }

      case 'daily_challenges_completed': {
        this.storage.current.progress = this.countDailyChallengesThisWeek()
        break
      }

      case 'win_streak': {
        // Keep max bestStreak across all qualifying sessions
        if (challenge.requiredMode && session.mode !== challenge.requiredMode) break
        const maxStreak = filtered.reduce(
          (max, s) => Math.max(max, sessionStreak(s)), 0,
        )
        this.storage.current.progress = Math.max(
          this.storage.current.progress, maxStreak,
        )
        break
      }

      default:
        break
    }
  }

  /**
   * Count daily challenges completed during the current week
   * by reading the daily challenge localStorage.
   */
  private countDailyChallengesThisWeek(): number {
    try {
      const raw = localStorage.getItem('bjt_daily_challenge')
      if (!raw) return 0
      const data = JSON.parse(raw)
      if (!Array.isArray(data.completedDates)) return 0

      // Day keys are `YYYY-MM-DD` on the same local calendar, so a plain
      // lexicographic range is exact — no Date parsing, no timezone to get wrong.
      const weekId = this.getWeekId()
      const nextMonday = shiftDayKey(weekId, 7)

      return data.completedDates.filter(
        (dateStr: string) => dateStr >= weekId && dateStr < nextMonday,
      ).length
    } catch {
      return 0
    }
  }

  private ensureThisWeeksChallenge(): void {
    const weekId = this.getWeekId()
    if (this.storage.current.weekId !== weekId) {
      this.storage.current = this.createFreshState()
      this.markCompletedElsewhere()
      this.saveToStorage()
    }
  }

  private createFreshState(): WeeklyChallengeState {
    const weekId = this.getWeekId()
    // Picked anew, as for the day: not the previous account's pick.
    const challenge = selectChallenge(WEEKLY_CHALLENGE_POOL, weekId, this.context, 'week')
    return {
      challengeId: challenge.id,
      weekId,
      progress: 0,
      completed: false,
      completedAt: null,
    }
  }

  /**
   * Get the Monday of N weeks offset from the current week.
   */
  private getWeekIdOffset(offsetWeeks: number): string {
    return shiftDayKey(this.getWeekId(), offsetWeeks * 7)
  }

  /** Get the Monday before a given Monday date string. */
  private getPreviousMonday(mondayStr: string): string {
    return shiftDayKey(mondayStr, -7)
  }

  /**
   * A week already in the completed list is completed, whatever the running
   * state says: it was finished on another device, and is not paid twice.
   */
  private markCompletedElsewhere(): void {
    const { current, completedWeeks } = this.storage
    if (current.completed || !completedWeeks.includes(current.weekId)) return
    this.storage.current = { ...current, progress: this.getThisWeekChallenge().target, completed: true }
  }

  private loadFromStorage(): WeeklyChallengeStorage {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return this.createDefaultStorage()
      const parsed = JSON.parse(raw) as WeeklyChallengeStorage
      if (!parsed.current || !Array.isArray(parsed.completedWeeks)) {
        return this.createDefaultStorage()
      }
      return parsed
    } catch {
      return this.createDefaultStorage()
    }
  }

  /**
   * Never throws: blocked storage or a full quota must not take the session,
   * or the merge with the account, down with it. The state still counts for
   * this run and goes to the account.
   */
  private saveToStorage(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.storage))
    } catch (e) {
      console.error('challenge progress could not be persisted; it still counts for this run', e)
    }
  }

  /**
   * Take in what another tab wrote since. Each tab holds its own copy, and one
   * that had not heard of a completion paid for it a second time.
   */
  private adoptOtherTabs(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) this.storage = mergeWeeklyChallenges(this.storage, parseWeeklyChallenges(JSON.parse(raw)), true)
    } catch {
      /* unreadable — this tab's own state stands */
    }
  }

  private createDefaultStorage(): WeeklyChallengeStorage {
    return {
      current: this.createFreshState(),
      completedWeeks: [],
      totalCompleted: 0,
      totalXP: 0,
    }
  }
}

/** Singleton instance for app-wide use. */
export const weeklyChallengeEngine = new WeeklyChallengeEngine()
