import { createElement, useId } from 'react'
import type { AchievementTier } from '../../services/achievements/achievement-types'
import { awardGlyph } from './award-glyph'
import { AWARD_METAL as METAL, LOCKED_METAL as LOCKED } from './award-metal'


/**
 * An award as a medal: a coin in the award's tier metal — bronze, silver,
 * gold, diamond — with its icon struck into the field. Locked, it is the
 * same coin unstruck: dark, the icon a faint outline, so the collection reads
 * as a case of medals still to win rather than a grid of greyed stickers.
 *
 * Decorative (`aria-hidden`): every place that shows one names the award.
 *
 * @param icon - The award's catalogue emoji (mapped to a line icon)
 * @param tier - Bronze, silver, gold or diamond
 * @param unlocked - Earned (struck in metal) or not yet (dark)
 * @param size - Rendered width and height in px
 */
export function AwardMedal({ icon, tier, unlocked = true, size = 56 }: {
  icon: string
  tier: AchievementTier
  unlocked?: boolean
  size?: number
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const m = unlocked ? METAL[tier] : LOCKED
  return (
    <span
      aria-hidden
      className="relative inline-grid place-items-center shrink-0"
      style={{ width: size, height: size }}
      data-testid="award-medal"
      data-tier={tier}
      data-unlocked={unlocked ? 'true' : 'false'}
    >
      <svg viewBox="-30 -30 60 60" className="absolute inset-0 size-full">
        <AwardCoin id={id} tier={tier} unlocked={unlocked} />
      </svg>
      {/* A lookup, not a component made here: createElement keeps the icon's
          identity stable across renders. */}
      {createElement(awardGlyph(icon), {
        className: 'relative',
        size: Math.round(size * 0.4),
        strokeWidth: 2.1,
        color: unlocked ? m.hi : '#7a7f89',
        style: unlocked ? { filter: `drop-shadow(0 1px 0 rgba(0,0,0,0.6)) drop-shadow(0 0 3px ${m.base}66)` } : { opacity: 0.75 },
      })}
    </span>
  )
}

/** The coin's reeded edge: 48 short ticks between r 25 and r 28. */
const TICKS = Array.from({ length: 48 }, (_, i) => {
  const a = (i * Math.PI) / 24
  return `M${(Math.sin(a) * 25).toFixed(2)} ${(-Math.cos(a) * 25).toFixed(2)}L${(Math.sin(a) * 28).toFixed(2)} ${(-Math.cos(a) * 28).toFixed(2)}`
}).join('')

/**
 * The coin itself, without its icon, centred on (0, 0) with radius 28.5 —
 * for drawing inside another SVG (the profile picture of an award uses it,
 * so the picture is the same medal as on the awards page).
 *
 * @param id - A prefix for the gradient ids, unique on the page
 * @param tier - The award's metal
 * @param unlocked - Struck in metal, or the dark unstruck coin
 */
export function AwardCoin({ id, tier, unlocked = true }: { id: string; tier: AchievementTier; unlocked?: boolean }) {
  const m = unlocked ? METAL[tier] : LOCKED
  const ticks = TICKS
  return (
    <>
      <defs>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={m.hi} /><stop offset="0.3" stopColor={m.base} />
          <stop offset="0.58" stopColor={m.lo} /><stop offset="0.8" stopColor={m.base} />
          <stop offset="1" stopColor={m.hi} />
        </linearGradient>
        <radialGradient id={`${id}f`} cx="0.4" cy="0.32" r="0.8">
          <stop offset="0" stopColor={m.field[0]} /><stop offset="1" stopColor={m.field[1]} />
        </radialGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0.28" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.44" stopColor="#fff" stopOpacity={unlocked ? 0.28 : 0.06} />
          <stop offset="0.52" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle r="28.5" fill={`url(#${id}m)`} stroke="#000" strokeOpacity="0.55" strokeWidth="0.8" />
      <path d={ticks} stroke="#000" strokeOpacity="0.25" strokeWidth="0.7" />
      {/* Locked, the inner rim keeps a trace of the tier's metal, so a
          medal not started yet still says what it will be. */}
      <circle r="23" fill={`url(#${id}f)`} stroke={unlocked ? m.base : METAL[tier].base} strokeOpacity={unlocked ? 0.9 : 0.4} strokeWidth="1.2" />
      <circle r="21.2" fill="none" stroke="#000" strokeOpacity="0.35" strokeWidth="0.6" />
      {unlocked && tier === 'diamond' && (
        <path d="M0 -27.4 l1.4 2.2 l-1.4 2.2 l-1.4 -2.2 Z M0 27.4 l1.4 -2.2 l-1.4 -2.2 l-1.4 2.2 Z" fill="#fff" opacity="0.9" />
      )}
      <circle r="28.5" fill={`url(#${id}s)`} />
    </>
  )
}
