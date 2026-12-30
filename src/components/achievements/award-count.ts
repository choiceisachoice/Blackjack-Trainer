import type { Achievement, AchievementRequirementType } from '../../services/achievements/achievement-types'

/**
 * Requirements that count something one by one, so the percentage can be
 * turned back into "72 of 100". Hours, accuracies and winnings are left out:
 * their thresholds are not what the description says them in (3,000 minutes
 * is "50 hours"), or a part of them is not a number of anything.
 */
const COUNTED: ReadonlySet<AchievementRequirementType> = new Set<AchievementRequirementType>([
  'sessions', 'hands', 'streak', 'mode_complete', 'meta_unlocks', 'casino_grade_count',
  'daily_completed', 'weekly_completed', 'daily_streak', 'total_hands', 'perfect_sessions',
  'tracker_sessions', 'tracker_win_streak', 'session_streak', 'modes_in_day',
])

/**
 * How many of how many, for a locked award that counts something — or null.
 *
 * @param achievement - The award
 * @param percent - The engine's progress for it (0–100)
 */
export function awardCount(achievement: Achievement, percent: number): { done: number; total: number } | null {
  const { type, value } = achievement.requirement
  if (!COUNTED.has(type) || value <= 1 || !Number.isFinite(percent)) return null
  const done = Math.round((Math.max(0, Math.min(100, percent)) / 100) * value)
  // A locked award is never complete, whatever the rounding says.
  return { done: Math.min(done, value - 1), total: value }
}
