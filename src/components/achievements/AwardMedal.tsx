import { createElement, useId } from 'react'
import type { AchievementTier } from '../../services/achievements/achievement-types'
import { awardGlyph } from './award-glyph'
import { AWARD_METAL as METAL, LOCKED_BY_TIER as LOCKED } from './award-metal'

/**
 * An award as a medal: a coin in the award's tier metal with its icon struck
 * into the field. Each tier has its own outline, so the four read apart
 * without colour — bronze a plain coin, silver a scalloped one, gold a
 * twelve-point star, diamond a cut stone with eight sides.
 *
 * Locked, it is the same medal with the light turned down and a small lock
 * on its rim: still bronze, silver, gold or diamond, so the collection reads
 * as medals to win rather than a row of grey discs.
 *
 * Decorative (`aria-hidden`): every place that shows one names the award.
 *
 * @param icon - The award's catalogue emoji (mapped to a line icon)
 * @param tier - Bronze, silver, gold or diamond
 * @param unlocked - Earned (struck in metal) or not yet (dimmed, with a lock)
 * @param size - Rendered width and height in px
 */
export function AwardMedal({ icon, tier, unlocked = true, size = 56 }: {
  icon: string
  tier: AchievementTier
  unlocked?: boolean
  size?: number
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const m = unlocked ? METAL[tier] : LOCKED[tier]
  return (
    <span
      aria-hidden
      className="relative inline-grid place-items-center shrink-0"
      style={{ width: size, height: size, filter: unlocked ? `drop-shadow(0 ${Math.max(1, Math.round(size / 28))}px ${Math.round(size / 9)}px ${METAL[tier].base}40)` : undefined }}
      data-testid="award-medal"
      data-tier={tier}
      data-unlocked={unlocked ? 'true' : 'false'}
    >
      <svg viewBox="-30 -30 60 60" className="absolute inset-0 size-full">
        <AwardCoin id={id} tier={tier} unlocked={unlocked} />
        {!unlocked && <LockMark tier={tier} />}
      </svg>
      {/* A lookup, not a component made here: createElement keeps the icon's
          identity stable across renders. */}
      {createElement(awardGlyph(icon), {
        className: 'relative',
        size: Math.round(size * 0.36),
        strokeWidth: 2.1,
        color: m.hi,
        style: unlocked ? { filter: `drop-shadow(0 1px 0 rgba(0,0,0,0.6)) drop-shadow(0 0 3px ${m.base}66)` } : { opacity: 0.85 },
      })}
    </span>
  )
}

const n2 = (n: number) => n.toFixed(2)
/** A point on a circle, angle in turns clockwise from the top. */
function at(turn: number, r: number): string {
  const a = turn * 2 * Math.PI
  return `${n2(Math.sin(a) * r)} ${n2(-Math.cos(a) * r)}`
}

/** Silver: sixteen soft scallops. */
const SCALLOP = (() => {
  const lobes = 16
  let d = `M${at(0, 26.4)}`
  for (let i = 0; i < lobes; i++) d += `Q${at((i + 0.5) / lobes, 31.2)} ${at((i + 1) / lobes, 26.4)}`
  return d + 'Z'
})()
/** Gold: a twelve-point star. */
const STAR = Array.from({ length: 24 }, (_, i) => `${i === 0 ? 'M' : 'L'}${at(i / 24, i % 2 === 0 ? 29 : 24.6)}`).join('') + 'Z'
/** Diamond: an octagon, flat side up. */
const OCTAGON = Array.from({ length: 8 }, (_, i) => `${i === 0 ? 'M' : 'L'}${at((i + 0.5) / 8, 29.4)}`).join('') + 'Z'
/** The cut stone's facets: from each corner in to the field. */
const FACETS = Array.from({ length: 8 }, (_, i) => `M${at((i + 0.5) / 8, 29.4)}L${at((i + 0.5) / 8, 21.5)}`).join('')
/** Bronze: the coin's reeded edge, 48 short ticks. */
const TICKS = Array.from({ length: 48 }, (_, i) => `M${at(i / 48, 25)}L${at(i / 48, 28)}`).join('')

const OUTLINE: Record<AchievementTier, string | null> = { bronze: null, silver: SCALLOP, gold: STAR, diamond: OCTAGON }

/**
 * The medal itself, without its icon, centred on (0, 0) inside a 60-unit box
 * — for drawing inside another SVG (the profile picture of an award uses it,
 * so the picture is the same medal as on the awards page).
 *
 * @param id - A prefix for the gradient ids, unique on the page
 * @param tier - The award's metal, which also picks the outline
 * @param unlocked - Struck in metal, or the same medal dimmed
 */
export function AwardCoin({ id, tier, unlocked = true }: { id: string; tier: AchievementTier; unlocked?: boolean }) {
  const m = unlocked ? METAL[tier] : LOCKED[tier]
  const outline = OUTLINE[tier]
  const body = `url(#${id}m)`
  return (
    <>
      <defs>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={m.hi} /><stop offset="0.3" stopColor={m.base} />
          <stop offset="0.58" stopColor={m.lo} /><stop offset="0.8" stopColor={m.base} />
          <stop offset="1" stopColor={m.hi} />
        </linearGradient>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={m.hi} /><stop offset="0.55" stopColor={m.base} /><stop offset="1" stopColor={m.lo} />
        </linearGradient>
        <radialGradient id={`${id}f`} cx="0.4" cy="0.3" r="0.85">
          <stop offset="0" stopColor={m.field[0]} /><stop offset="1" stopColor={m.field[1]} />
        </radialGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0.26" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.43" stopColor="#fff" stopOpacity={unlocked ? 0.34 : 0.07} />
          <stop offset="0.52" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {outline
        ? <path d={outline} fill={body} stroke="#000" strokeOpacity="0.55" strokeWidth="0.8" strokeLinejoin="round" />
        : <circle r="28.5" fill={body} stroke="#000" strokeOpacity="0.55" strokeWidth="0.8" />}
      {tier === 'bronze' && <path d={TICKS} stroke="#000" strokeOpacity="0.25" strokeWidth="0.7" />}
      {tier === 'diamond' && <path d={FACETS} stroke={m.hi} strokeOpacity={unlocked ? 0.55 : 0.3} strokeWidth="0.6" />}
      {/* The raised lip round the field, lit from above. */}
      <circle r="22.6" fill={`url(#${id}l)`} stroke="#000" strokeOpacity="0.45" strokeWidth="0.6" />
      <circle r="20.2" fill={`url(#${id}f)`} stroke="#000" strokeOpacity="0.5" strokeWidth="0.7" />
      <path d={`M${at(-0.2, 21.4)}A21.4 21.4 0 0 1 ${at(0.08, 21.4)}`} fill="none" stroke="#fff" strokeOpacity={unlocked ? 0.55 : 0.12} strokeWidth="0.9" strokeLinecap="round" />
      {unlocked && tier === 'diamond' && (
        <path d="M17 -21 l1.1 3 l3 1.1 l-3 1.1 l-1.1 3 l-1.1 -3 l-3 -1.1 l3 -1.1 Z" fill="#fff" opacity="0.95" />
      )}
      {outline
        ? <path d={outline} fill={`url(#${id}s)`} />
        : <circle r="28.5" fill={`url(#${id}s)`} />}
    </>
  )
}

/** The small lock on a medal not won yet, on the rim at the lower right. */
function LockMark({ tier }: { tier: AchievementTier }) {
  const ink = METAL[tier].base
  return (
    <g transform="translate(19.5 19.5)">
      <circle r="8.2" fill="#0b0c0e" stroke={ink} strokeOpacity="0.7" strokeWidth="1" />
      <path d="M-2.6 -0.8 v-1.6 a2.6 2.6 0 0 1 5.2 0 v1.6" fill="none" stroke={ink} strokeWidth="1.3" strokeLinecap="round" />
      <rect x="-3.7" y="-0.9" width="7.4" height="5.6" rx="1.3" fill={ink} />
    </g>
  )
}
