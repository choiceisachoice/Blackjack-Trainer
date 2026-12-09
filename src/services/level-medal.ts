/**
 * What a level's medal looks like — a pure description, drawn by `LevelMedal`.
 *
 * ## Why metal, and why five groups (9 Dec 2026)
 *
 * The ladder used to be a rainbow: grey, then a neon green at level 6, blue,
 * violet, gold, and an ice blue at the very top. The owner's verdict on level 6
 * was that it looked cheap, and the top of the ladder read grey-blue — the
 * opposite of what 210,000 XP should feel like. The brief: the higher the
 * level, the more royal, the more gold, the more Blackjack.
 *
 * So the medal climbs through metals everybody already ranks without being
 * told — bronze, silver, gold — and then through two steps past gold: royal
 * (gold on crimson, a crown, rubies) and legend (gold on black, diamonds,
 * rays). Five groups of five; within a group, one to five pips under the
 * number say which rung it is. Ornaments are added, never swapped: what a
 * level has, every higher level has too, so the climb reads at a glance.
 */

/** The five metal groups, lowest first. Also the level tiers. */
export const MEDAL_GROUPS = ['bronze', 'silver', 'gold', 'royal', 'legend'] as const

/** One of the five metal groups. */
export type MedalGroup = (typeof MEDAL_GROUPS)[number]

/** Everything `LevelMedal` needs to draw one level. */
export interface MedalSpec {
  /** The level, 1-25. */
  level: number
  /** Its metal group. */
  group: MedalGroup
  /** Its rung inside the group, 1-5 — drawn as that many pips. */
  rung: number
  /** Metal highlight, body and shadow — the three stops of the struck metal. */
  hi: string
  base: string
  lo: string
  /** The inner field, centre and edge. */
  field: readonly [string, string]
  /** Laurel branches around the rim (gold and above). */
  laurel: boolean
  /** A faint spade behind the number (silver and above). */
  spade: boolean
  /** A crown over the top of the medal (royal and above). */
  crown: boolean
  /** Two stones in the rim, rubies (royal) or diamonds (legend). */
  stones: 'ruby' | 'diamond' | null
  /** A ring of rays behind the medal (legend). */
  rays: boolean
}

const METAL: Record<MedalGroup, Pick<MedalSpec, 'hi' | 'base' | 'lo' | 'field'>> = {
  bronze: { hi: '#f3c08a', base: '#b87333', lo: '#5a3214', field: ['#6b3d1b', '#2a160a'] },
  silver: { hi: '#ffffff', base: '#b9c0ca', lo: '#5d636c', field: ['#4a4f57', '#1b1d21'] },
  gold:   { hi: '#fff3b0', base: '#d4a847', lo: '#7a5a14', field: ['#5e4612', '#221806'] },
  royal:  { hi: '#fff6c4', base: '#e3b23c', lo: '#7d5410', field: ['#8e1428', '#3a0610'] },
  legend: { hi: '#fff8d6', base: '#e9c15a', lo: '#6e4c0c', field: ['#1c1c1f', '#000000'] },
}

/**
 * The metal group of a level: 1-5 bronze, 6-10 silver, 11-15 gold,
 * 16-20 royal, 21-25 legend. Out-of-range levels clamp to the ends.
 *
 * @param level - The level, 1-25
 */
export function medalGroup(level: number): MedalGroup {
  const i = Math.min(MEDAL_GROUPS.length - 1, Math.max(0, Math.floor((level - 1) / 5)))
  return MEDAL_GROUPS[i]
}

/**
 * The full drawing spec for a level's medal.
 *
 * @param level - The level, 1-25 (clamped)
 */
export function medalSpec(level: number): MedalSpec {
  const l = Math.min(25, Math.max(1, Math.round(level)))
  const group = medalGroup(l)
  const rank = MEDAL_GROUPS.indexOf(group)
  return {
    level: l,
    group,
    rung: ((l - 1) % 5) + 1,
    ...METAL[group],
    spade: rank >= 1,
    laurel: rank >= 2,
    crown: rank >= 3,
    stones: rank >= 4 ? 'diamond' : rank >= 3 ? 'ruby' : null,
    rays: rank >= 4,
  }
}
