import type { AchievementTier } from '../../services/achievements/achievement-types'

/** The struck metal of each award tier: highlight, body, shadow, field. */
export const AWARD_METAL: Record<AchievementTier, { hi: string; base: string; lo: string; field: [string, string] }> = {
  bronze:  { hi: '#f3c08a', base: '#b87333', lo: '#5a3214', field: ['#4a2a12', '#1e1007'] },
  silver:  { hi: '#ffffff', base: '#b9c0ca', lo: '#5d636c', field: ['#3a3e45', '#16181b'] },
  gold:    { hi: '#fff3b0', base: '#d4a847', lo: '#7a5a14', field: ['#4a370d', '#1c1405'] },
  diamond: { hi: '#ffffff', base: '#bfe9ff', lo: '#4f8fb3', field: ['#16303f', '#070f15'] },
}
/** A locked award: the same coin, unstruck — dark metal, the icon faint. */
export const LOCKED_METAL = { hi: '#4a4d54', base: '#2c2f35', lo: '#16181c', field: ['#1a1c20', '#0e0f12'] as [string, string] }

/**
 * The highlight colour an award's icon is struck in.
 *
 * @param tier - Bronze, silver, gold or diamond
 */
export function awardInk(tier: AchievementTier): string {
  return AWARD_METAL[tier].hi
}
