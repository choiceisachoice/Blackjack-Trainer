import type { AchievementTier } from '../../services/achievements/achievement-types'

/** The struck metal of each award tier: highlight, body, shadow, field. */
export const AWARD_METAL: Record<AchievementTier, { hi: string; base: string; lo: string; field: [string, string] }> = {
  bronze:  { hi: '#f3c08a', base: '#b87333', lo: '#5a3214', field: ['#4a2a12', '#1e1007'] },
  silver:  { hi: '#ffffff', base: '#b9c0ca', lo: '#5d636c', field: ['#3a3e45', '#16181b'] },
  gold:    { hi: '#fff3b0', base: '#d4a847', lo: '#7a5a14', field: ['#4a370d', '#1c1405'] },
  diamond: { hi: '#ffffff', base: '#bfe9ff', lo: '#4f8fb3', field: ['#16303f', '#070f15'] },
}
/**
 * A locked award: the same coin, unstruck — dark metal, the icon faint.
 * Kept for the places that need one "locked" colour; the medal itself uses
 * `LOCKED_BY_TIER`, so a locked gold award still looks like gold to come.
 */
export const LOCKED_METAL = { hi: '#4a4d54', base: '#2c2f35', lo: '#16181c', field: ['#1a1c20', '#0e0f12'] as [string, string] }

/**
 * Each tier's metal with the light turned down: what a locked award is cast
 * in. Before 22 Dec 2026 every locked award was the same grey disc, 81 of
 * them in a row, and nothing said which were the gold ones worth chasing.
 */
export const LOCKED_BY_TIER: Record<AchievementTier, { hi: string; base: string; lo: string; field: [string, string] }> = {
  bronze:  { hi: '#8a6446', base: '#553a26', lo: '#241810', field: ['#211812', '#0f0b08'] },
  silver:  { hi: '#8b9099', base: '#50545c', lo: '#212328', field: ['#1c1e22', '#0d0e10'] },
  gold:    { hi: '#9a8040', base: '#5e4c1f', lo: '#28200c', field: ['#221c0d', '#0f0c05'] },
  diamond: { hi: '#7d9cad', base: '#3f5b6c', lo: '#18252d', field: ['#122028', '#080e12'] },
}

/**
 * The highlight colour an award's icon is struck in.
 *
 * @param tier - Bronze, silver, gold or diamond
 */
export function awardInk(tier: AchievementTier): string {
  return AWARD_METAL[tier].hi
}
