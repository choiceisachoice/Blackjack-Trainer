import type { MedalGroup } from './level-medal'
import { minAnswersFor, provesAccuracy } from './accuracy-sample'
import { dayKey } from './date-utils'
import type { TrainingSessionResult } from './stats-types'

const STORAGE_KEY = 'bjt_level_xp'

/**
 * Tier of a level — its metal group: bronze 1-5, silver 6-10, gold 11-15,
 * royal 16-20, legend 21-25 (see `level-medal.ts`). The tiers used to be
 * beginner/mid/advanced/elite with breaks at 6, 11 and 18; they follow the
 * medal now, so the "new tier" moment and the change of metal are one event.
 */
export type LevelTier = MedalGroup

/** A single level definition. */
export interface LevelDefinition {
  /** Level number (1-25). */
  level: number
  /** Key for this level's name, under `levels` — `levels.l<level>`. */
  titleKey: string
  /** Total XP needed to reach this level. */
  xpRequired: number
  /** Tier category. */
  tier: LevelTier
  /** Primary color for this level title. */
  color: string
  /** Glow/shadow color for effects. */
  glowColor: string
}

/**
 * All 25 level definitions, ordered by ascending xpRequired.
 *
 * ## Why the curve was re-cut (Aug 2026)
 *
 * The old top end was decoration. Modelled against the XP actually available to
 * somebody training every day — roughly 330, across four sessions, a daily and
 * a share of a weekly — level 22 sat **3.7 years** away and level 25 **8.2
 * years**. That is not an ambitious ladder; it is eight levels nobody would
 * ever see, existing only in this file.
 *
 * For scale: the entire achievement catalogue, all 102 unlocked, paid 8,425 XP.
 * That did not reach level 9.
 *
 * The curve now tops out at 210,000. With the session rewards below (also
 * raised), daily training reaches 25 in roughly **15 months**, and three
 * sessions a week reach 20 in about **18 months**. The shape is unchanged —
 * quick early levels, a long tail — only the tail is finite now.
 *
 * Requirements were lowered, never raised. A rebalance must not take a level
 * away from somebody who already earned it.
 */
/*
 * ## Colours (9 Dec 2026)
 *
 * The rainbow ladder (grey → neon green → blue → violet → gold → ice) was
 * replaced by the metal one the medals use — see `level-medal.ts`. Within a
 * group each rung is a step lighter. Every colour still clears AA on the page,
 * the top bar and a card, and no two neighbours sit closer than 14 RGB units;
 * `level-system.contrast.test.ts` walks the whole table.
 */
export const LEVELS: LevelDefinition[] = [
  // Bronze — levels 1-5
  { level: 1, titleKey: 'levels.l1', xpRequired: 0, tier: 'bronze', color: '#b9784a', glowColor: 'rgba(185,120,74,0.3)' },
  { level: 2, titleKey: 'levels.l2', xpRequired: 50, tier: 'bronze', color: '#c4834f', glowColor: 'rgba(196,131,79,0.3)' },
  { level: 3, titleKey: 'levels.l3', xpRequired: 200, tier: 'bronze', color: '#cd8d58', glowColor: 'rgba(205,141,88,0.3)' },
  { level: 4, titleKey: 'levels.l4', xpRequired: 450, tier: 'bronze', color: '#d69862', glowColor: 'rgba(214,152,98,0.3)' },
  { level: 5, titleKey: 'levels.l5', xpRequired: 850, tier: 'bronze', color: '#dea36d', glowColor: 'rgba(222,163,109,0.3)' },

  // Silver — levels 6-10
  { level: 6, titleKey: 'levels.l6', xpRequired: 1_400, tier: 'silver', color: '#a3aab4', glowColor: 'rgba(163,170,180,0.3)' },
  { level: 7, titleKey: 'levels.l7', xpRequired: 2_200, tier: 'silver', color: '#b2b9c2', glowColor: 'rgba(178,185,194,0.3)' },
  { level: 8, titleKey: 'levels.l8', xpRequired: 3_300, tier: 'silver', color: '#c1c7cf', glowColor: 'rgba(193,199,207,0.3)' },
  { level: 9, titleKey: 'levels.l9', xpRequired: 4_800, tier: 'silver', color: '#d0d5db', glowColor: 'rgba(208,213,219,0.3)' },
  { level: 10, titleKey: 'levels.l10', xpRequired: 6_800, tier: 'silver', color: '#dfe3e8', glowColor: 'rgba(223,227,232,0.3)' },

  // Gold — levels 11-15
  { level: 11, titleKey: 'levels.l11', xpRequired: 9_400, tier: 'gold', color: '#c99a35', glowColor: 'rgba(201,154,53,0.4)' },
  { level: 12, titleKey: 'levels.l12', xpRequired: 12_800, tier: 'gold', color: '#d2a53e', glowColor: 'rgba(210,165,62,0.4)' },
  { level: 13, titleKey: 'levels.l13', xpRequired: 17_000, tier: 'gold', color: '#dbaf47', glowColor: 'rgba(219,175,71,0.4)' },
  { level: 14, titleKey: 'levels.l14', xpRequired: 22_000, tier: 'gold', color: '#e3ba52', glowColor: 'rgba(227,186,82,0.4)' },
  { level: 15, titleKey: 'levels.l15', xpRequired: 28_000, tier: 'gold', color: '#ebc55e', glowColor: 'rgba(235,197,94,0.4)' },

  // Royal (gold on crimson, crowned) — levels 16-20
  { level: 16, titleKey: 'levels.l16', xpRequired: 35_500, tier: 'royal', color: '#e9b13f', glowColor: 'rgba(233,177,63,0.4)' },
  { level: 17, titleKey: 'levels.l17', xpRequired: 44_500, tier: 'royal', color: '#eebb4c', glowColor: 'rgba(238,187,76,0.4)' },
  { level: 18, titleKey: 'levels.l18', xpRequired: 55_000, tier: 'royal', color: '#f2c55a', glowColor: 'rgba(242,197,90,0.4)' },
  { level: 19, titleKey: 'levels.l19', xpRequired: 67_500, tier: 'royal', color: '#f5ce68', glowColor: 'rgba(245,206,104,0.4)' },
  { level: 20, titleKey: 'levels.l20', xpRequired: 82_000, tier: 'royal', color: '#f8d777', glowColor: 'rgba(248,215,119,0.4)' },

  // Legend (gold on black) — levels 21-25
  { level: 21, titleKey: 'levels.l21', xpRequired: 99_000, tier: 'legend', color: '#f9dc84', glowColor: 'rgba(249,220,132,0.4)' },
  { level: 22, titleKey: 'levels.l22', xpRequired: 119_000, tier: 'legend', color: '#fbe292', glowColor: 'rgba(251,226,146,0.4)' },
  { level: 23, titleKey: 'levels.l23', xpRequired: 143_000, tier: 'legend', color: '#fce8a0', glowColor: 'rgba(252,232,160,0.4)' },
  { level: 24, titleKey: 'levels.l24', xpRequired: 172_000, tier: 'legend', color: '#fdedae', glowColor: 'rgba(253,237,174,0.4)' },
  { level: 25, titleKey: 'levels.l25', xpRequired: 210_000, tier: 'legend', color: '#fff3bd', glowColor: 'rgba(255,243,189,0.4)' },
]

/**
 * What an achievement pays, by tier.
 *
 * Training is not in this table any more: a session is paid by what was
 * answered correctly in it (`sessionXP`), not by a fixed amount for having
 * finished one.
 */
export const XP_REWARDS = {
  achievementBronze: 25,
  achievementSilver: 50,
  achievementGold: 100,
  achievementDiamond: 200,
} as const

/**
 * XP for one correct answer, by mode.
 *
 * An answer is not the same amount of work everywhere. In the Speed Drill one
 * "answer" is a whole run of cards counted and totalled; at the casino table
 * it is a decision made while holding a count; a flashcard is a few seconds.
 */
export const XP_PER_CORRECT: Record<TrainingSessionResult['mode'], number> = {
  speedDrill: 12,
  casinoSession: 3,
  tableCounting: 2,
  deviationFlashCards: 2,
  deviationAtTable: 2,
  betSpread: 2,
  deckEstimation: 2,
}

/** The most one mode's training pays in one day. */
export const DAILY_MODE_XP_CAP = 150

/** Result of an addXP operation. */
export interface AddXPResult {
  /** Whether the player leveled up. */
  leveledUp: boolean
  /** The new level (only set if leveledUp). */
  newLevel?: LevelDefinition
  /** The previous level (only set if leveledUp). */
  oldLevel?: LevelDefinition
}

/** Progress toward the next level. */
export interface LevelProgress {
  /** XP earned within the current level. */
  current: number
  /** XP required to reach the next level. */
  required: number
  /** Percentage (0-100) toward the next level. */
  percent: number
}

/** What a session pays, and what the day's limit did to it. */
export interface SessionXP {
  /** What is credited. */
  amount: number
  /** What the answers were worth before the day's limit. */
  earned: number
  /** The day's limit for this mode took some or all of it. */
  capped: boolean
  /**
   * The part of `amount` paid for the correct answers themselves, and the part
   * the accuracy factor added on top. `base + bonus === amount`, always: when
   * the day's limit cuts a session short the answers are paid first and the
   * bonus gets what is left, so the lines of the toast add up to the credit.
   */
  base: number
  bonus: number
}

/**
 * What a session's answers are worth, before the day's limit.
 *
 * Paid per **correct answer**, so a session is worth what was done in it:
 * twenty flashcards in one sitting and twenty across four are the same XP.
 * Accuracy multiplies it (x1.25 from 85 %, x1.5 from 95 %) once the session is
 * large enough for its accuracy to mean anything — the sample the awards and
 * the plan already ask for (`minAnswersFor`).
 *
 * What this replaced paid 25 XP for finishing any session, plus up to 70 for
 * its accuracy whatever its size: three correct flashcards were 95 XP, and the
 * cheapest way up the ladder was many short sessions. A casino session also
 * paid for its profit, which is luck.
 *
 * @param session - The finished session
 */
export function sessionXPEarned(session: TrainingSessionResult): number {
  const correct = Math.max(0, Math.min(session.correctAnswers, session.totalQuestions))
  if (correct === 0) return 0
  const base = correct * (XP_PER_CORRECT[session.mode] ?? 2)
  // `provesAccuracy` as well: a "Drill these hands" round is paid per answer
  // and gets no accuracy factor, whatever its length.
  const proven = session.totalQuestions >= minAnswersFor(session.mode) && provesAccuracy(session)
  const accuracy = session.totalQuestions > 0 ? correct / session.totalQuestions : 0
  const factor = !proven ? 1 : accuracy >= 0.95 ? 1.5 : accuracy >= 0.85 ? 1.25 : 1
  return Math.round(base * factor)
}

/**
 * What a session pays once the day's limit is applied.
 *
 * One mode pays at most `DAILY_MODE_XP_CAP` in a day. The limit is worked out
 * from the day's own sessions rather than kept in a counter, so it cannot be
 * reset by signing out and it is the same on every device.
 *
 * @param session - The finished session
 * @param earlier - Sessions recorded before it (any day, any mode)
 */
export function sessionXP(session: TrainingSessionResult, earlier: TrainingSessionResult[] = []): SessionXP {
  const earned = sessionXPEarned(session)
  const day = dayKey(session.timestamp)
  let paidToday = 0
  for (const s of earlier) {
    if (s.id === session.id || s.mode !== session.mode || dayKey(s.timestamp) !== day) continue
    paidToday = Math.min(DAILY_MODE_XP_CAP, paidToday + sessionXPEarned(s))
  }
  const amount = Math.max(0, Math.min(earned, DAILY_MODE_XP_CAP - paidToday))
  const correct = Math.max(0, Math.min(session.correctAnswers, session.totalQuestions))
  const base = Math.min(amount, correct * (XP_PER_CORRECT[session.mode] ?? 2))
  return { amount, earned, capped: amount < earned, base, bonus: amount - base }
}

/** What beating a personal best pays. */
export const PERSONAL_BEST_XP = 50
/** Proven sessions a mode needs before a "best" means anything. */
export const PERSONAL_BEST_MIN_HISTORY = 3

/**
 * The award for a new personal best in a mode, or 0.
 *
 * The second half of the XP proposal: mastery pays most, and getting better
 * at a drill than you have ever been is mastery the app can measure. Three
 * rules keep it from being farmed:
 *
 *  - only a session large enough to prove its accuracy can set a best, and
 *    only against at least three earlier ones that were — the first good
 *    session is a start, not a record;
 *  - the best has to rise by a whole percentage point;
 *  - once a day per mode. A best is beaten upwards, so it pays a handful of
 *    times in a mode's whole life, and then never again at 100%.
 *
 * @param session - The finished session
 * @param earlier - Sessions recorded before it
 */
export function personalBestXP(session: TrainingSessionResult, earlier: TrainingSessionResult[] = []): number {
  if (session.mode === 'casinoSession') return 0
  // The one judgement the plan and the awards use, so a "Drill these hands"
  // round can neither set a best nor be the history one is measured against.
  const proven = (s: TrainingSessionResult) => provesAccuracy(s)
  if (!proven(session)) return 0
  const before = earlier.filter(s => s.id !== session.id && s.mode === session.mode && proven(s) && s.timestamp < session.timestamp)
  if (before.length < PERSONAL_BEST_MIN_HISTORY) return 0
  const pct = (s: TrainingSessionResult) => Math.floor((s.totalQuestions > 0 ? s.correctAnswers / s.totalQuestions : 0) * 100)
  const best = Math.max(...before.map(pct))
  if (pct(session) < best + 1) return 0
  // Already paid today? Then an earlier session today beat the best before it.
  const day = dayKey(session.timestamp)
  const today = before.filter(s => dayKey(s.timestamp) === day).sort((a, b) => a.timestamp.localeCompare(b.timestamp))
  for (const s of today) {
    const prior = before.filter(o => o.timestamp < s.timestamp)
    if (prior.length >= PERSONAL_BEST_MIN_HISTORY && pct(s) >= Math.max(...prior.map(pct)) + 1) return 0
  }
  return PERSONAL_BEST_XP
}

/**
 * XP credited for a training session.
 *
 * @param session - The finished session
 * @param earlier - Sessions recorded before it, for the day's limit
 */
export function calculateSessionXP(session: TrainingSessionResult, earlier: TrainingSessionResult[] = []): number {
  return sessionXP(session, earlier).amount
}

/**
 * Core level system engine.
 *
 * Tracks total XP, computes the current level, and detects level-ups.
 * Persists total XP to localStorage.
 */
export class LevelSystem {
  private totalXP: number = 0

  constructor() {
    this.load()
  }

  /** Get the current level definition based on total XP. */
  getLevel(): LevelDefinition {
    for (let i = LEVELS.length - 1; i >= 0; i--) {
      if (this.totalXP >= LEVELS[i].xpRequired) {
        return LEVELS[i]
      }
    }
    return LEVELS[0]
  }

  /** Get progress toward the next level. */
  getProgressToNext(): LevelProgress {
    const currentLevel = this.getLevel()
    const nextLevel = LEVELS.find(l => l.level === currentLevel.level + 1)

    if (!nextLevel) {
      return { current: 0, required: 0, percent: 100 }
    }

    const xpInCurrentLevel = this.totalXP - currentLevel.xpRequired
    const xpNeededForNext = nextLevel.xpRequired - currentLevel.xpRequired

    return {
      current: xpInCurrentLevel,
      required: xpNeededForNext,
      percent: Math.floor((xpInCurrentLevel / xpNeededForNext) * 100),
    }
  }

  /**
   * Add XP and detect level-up.
   *
   * @returns Info about whether a level-up occurred.
   */
  addXP(amount: number): AddXPResult {
    // Read-modify-write against storage, not against the cached number: a
    // second tab adds XP to the same key, and adding to a copy loaded when this
    // tab opened wrote the other tab's award away.
    this.syncFromStorage()
    const oldLevel = this.getLevel()
    this.totalXP += amount
    this.save()
    const newLevel = this.getLevel()

    if (newLevel.level > oldLevel.level) {
      return { leveledUp: true, newLevel, oldLevel }
    }
    return { leveledUp: false }
  }

  /** Get the total accumulated XP. */
  getTotalXP(): number {
    return this.totalXP
  }

  /** Overwrite the total XP (used when hydrating from the cloud). Persists. */
  setTotalXP(xp: number): void {
    this.totalXP = Math.max(0, Math.floor(xp))
    this.save()
  }

  /** Clear all level data. */
  resetAll(): void {
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch { /* storage unavailable — nothing persisted */ }
    this.totalXP = 0
    this.seen = null
  }

  /** Reload XP from localStorage. */
  reload(): void {
    this.load()
  }

  // ── Private ─────────────────────────────────────────────

  /**
   * The stored value as this instance last read or wrote it. Lets `addXP` tell
   * "another tab wrote since" (adopt theirs) from "our own write failed" (keep
   * ours) — re-reading blindly would drop XP a full quota kept from landing.
   */
  private seen: string | null = null

  /**
   * Never throws. A full quota or blocked storage used to throw out of
   * `addXP`, which runs before the session is saved: the session, its
   * challenge progress and its cloud push were lost over a cached number.
   * The XP still counts for this run, and the next sign-in merge sends it.
   */
  private save(): void {
    const value = String(this.totalXP)
    try {
      localStorage.setItem(STORAGE_KEY, value)
      this.seen = value
    } catch (e) {
      console.error('level XP could not be persisted; it still counts for this run', e)
    }
  }

  private readStored(): string | null {
    try {
      return localStorage.getItem(STORAGE_KEY)
    } catch {
      return this.seen
    }
  }

  private load(): void {
    const saved = this.readStored()
    this.seen = saved
    this.totalXP = saved ? (parseInt(saved, 10) || 0) : 0
  }

  /** Adopt the stored total if someone else (another tab, a wipe) changed it. */
  private syncFromStorage(): void {
    if (this.readStored() !== this.seen) this.load()
  }
}

/** Singleton instance for app-wide use. */
export const levelSystem = new LevelSystem()
