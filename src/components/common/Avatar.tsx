import { useId } from 'react'
import { createElement, type ReactNode } from 'react'
import {
  Award, Coins, Crown, Dices, Flame, Gem, Hourglass, Medal, ScrollText, Shield, Sparkles, Star, Target, Trophy, Zap,
  type LucideIcon,
} from 'lucide-react'
import {
  avatarDef, achievementAvatarTier,
  type AchievementAvatarSource, type AvatarId, type BaseAvatarId,
} from '../../services/avatar-catalog'
import { medalSpec, type MedalSpec } from '../../services/level-medal'
import { AwardCoin } from '../achievements/AwardMedal'
import { awardInk } from '../achievements/award-metal'

/**
 * A profile picture drawn by the app.
 *
 * Three families, one canvas: the twelve base pictures (suits, chips, court
 * cards), the twenty-four level pictures (in the five metals of the level
 * medals — bronze cards up to the legend's crown, see `LevelArt`), and the
 * fifteen achievement pictures (the award's own medal from the awards page).
 * With no preset the tile shows the person's initial on gold.
 *
 * Everything is SVG at a 64-unit design size and scaled by `size`, so the
 * same mark serves the 22px nav button and the 64px profile header.
 */
export function Avatar({ id, initial, size = 64, className = '' }: {
  id: AvatarId | null
  /** Shown when there is no preset. One character; anything longer is cut. */
  initial: string
  size?: number
  className?: string
}) {
  const box = { width: size, height: size }
  const radius = Math.round(size * 0.28)

  if (id === null) {
    return (
      <span
        aria-hidden
        className={`grid place-items-center font-extrabold text-on-gold bg-gradient-to-b from-gold-bright to-gold shrink-0 ${className}`}
        style={{ ...box, borderRadius: radius, fontSize: size * 0.42 }}
      >
        {initial.trim().charAt(0).toUpperCase()}
      </span>
    )
  }

  return (
    <svg
      aria-hidden
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={`shrink-0 ${className}`}
      style={{ borderRadius: radius }}
    >
      <AvatarArt id={id} />
    </svg>
  )
}

const RED = 'var(--color-chip-red)'
const GOLD = 'var(--color-gold)'
const INK = '#10100c'
const FACE = '#f8f6f0'

type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs'
const SUIT_GLYPH: Record<Suit, string> = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' }
const SUIT_ORDER: Suit[] = ['clubs', 'diamonds', 'spades', 'hearts']
const isRed = (s: Suit) => s === 'hearts' || s === 'diamonds'

/** The picture for one id, on a 64×64 canvas. */
function AvatarArt({ id }: { id: AvatarId }) {
  const { unlock } = avatarDef(id)
  if (unlock.kind === 'level') return <LevelArt level={unlock.level} />
  if (unlock.kind === 'achievement') return <AchievementArt source={unlock.achievementId} />
  return <BaseArt id={id as BaseAvatarId} />
}

function BaseArt({ id }: { id: BaseAvatarId }) {
  switch (id) {
    case 'spade':
    case 'heart':
    case 'diamond':
    case 'club': {
      const glyph = { spade: '♠', heart: '♥', diamond: '♦', club: '♣' }[id]
      const red = id === 'heart' || id === 'diamond'
      return (
        <>
          <SuitTile />
          <text x="32" y="46" textAnchor="middle" fontSize="38" fill={red ? RED : GOLD}>{glyph}</text>
        </>
      )
    }
    case 'chip-red':
    case 'chip-blue':
    case 'chip-green':
    case 'chip-black':
      return <Chip fill={`var(--color-${id})`} label="$" />
    case 'ace-spades':
    case 'king-hearts':
    case 'queen-diamonds':
    case 'jack-clubs': {
      const [rank, suit] = id.split('-') as [string, Suit]
      const letter = { ace: 'A', king: 'K', queen: 'Q', jack: 'J' }[rank] ?? '?'
      return <CardFace rank={letter} suit={suit} />
    }
  }
}

/** The dark tile behind a suit: lit from above, a gold hairline set in from the edge so the rounding never cuts it. */
function SuitTile() {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  return (
    <>
      <defs>
        <radialGradient id={`${id}b`} cx="0.5" cy="0.3" r="0.85">
          <stop offset="0" stopColor="#23262c" /><stop offset="1" stopColor="#0c0d10" />
        </radialGradient>
      </defs>
      <rect width="64" height="64" fill={`url(#${id}b)`} />
      <rect x="4.5" y="4.5" width="55" height="55" rx="11" fill="none" stroke={GOLD} strokeOpacity="0.4" />
    </>
  )
}

/** A casino chip: body, six edge spots, an inner ring, a label. */
function Chip({ fill, label, labelFill = '#ffffff' }: { fill: string; label: string; labelFill?: string }) {
  return (
    <>
      <rect width="64" height="64" fill="var(--color-surface-2)" />
      <circle cx="32" cy="32" r="28" fill={fill} />
      <circle cx="32" cy="32" r="25" fill="none" stroke="#ffffff" strokeWidth="6" strokeDasharray="8 18.2" strokeOpacity="0.9" />
      <circle cx="32" cy="32" r="17" fill="none" stroke="#ffffff" strokeWidth="1.5" strokeOpacity="0.7" />
      <circle cx="32" cy="32" r="15" fill={fill} />
      <text x="32" y="37" textAnchor="middle" fontSize={label.length > 1 ? 11 : 13} fontWeight="700" fill={labelFill} fillOpacity="0.92" fontFamily="var(--font-sans)">{label}</text>
    </>
  )
}

/** A card face: rank and pip in the corner, the pip large in the body. */
function CardFace({ rank, suit, frame }: { rank: string; suit: Suit; frame?: string }) {
  const ink = isRed(suit) ? '#c41e3a' : INK
  const glyph = SUIT_GLYPH[suit]
  const wide = rank.length > 1
  return (
    <>
      <rect width="64" height="64" fill={FACE} />
      {/* The bronze cards of the level ladder carry a metal frame: the same
          face as the base cards, visibly earned. */}
      {frame
        ? <rect x="3" y="3" width="58" height="58" rx="9" fill="none" stroke={frame} strokeWidth="2.6" />
        : <rect x="0.5" y="0.5" width="63" height="63" fill="none" stroke={INK} strokeOpacity="0.15" />}
      <text x={wide ? 6 : 8} y="22" fontSize={wide ? 15 : 17} fontWeight="800" fill={ink} fontFamily="var(--font-sans)">{rank}</text>
      <text x="8" y="36" fontSize="13" fill={ink}>{glyph}</text>
      <text x="46" y="52" textAnchor="middle" fontSize="26" fill={ink}>{glyph}</text>
    </>
  )
}

/**
 * The level ladder in the five metals of the level medals, so a picture
 * agrees with the medal it was earned with:
 *
 * - **Bronze, 2–5** — the beginner's cards: white faces in a bronze frame.
 * - **Silver, 6–10** — the night deck: black faces, silver pips and frame.
 * - **Gold, 11–15** — the court in gold foil (jack, queen, king, ace), then
 *   the first coin.
 * - **Royal, 16–20** — crimson ground: wreathed coin, star, shield, the
 *   wreathed shield, the gem.
 * - **Legend, 21–25** — black ground and rays: the blazing 21, then the
 *   crowns, each carrying more, and 25 carrying everything.
 *
 * Every metal is a gradient (highlight, body, shadow) from `medalSpec`, the
 * same three colours the medal itself is struck in.
 */
function LevelArt({ level }: { level: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const m = medalSpec(level)
  const suit = SUIT_ORDER[(level - 2) % SUIT_ORDER.length]
  const metal = `url(#${uid}m)`
  const defs = <MetalDefs id={uid} m={m} />
  if (level <= 5) return <>{defs}<CardFace rank={String(level)} suit={suit} frame={metal} /></>
  if (level <= 10) return <>{defs}<NightCard rank={String(level)} suit={suit} metal={metal} /></>
  if (level <= 14) {
    const rank = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }[level] ?? '?'
    return <>{defs}<NightCard rank={rank} suit={suit} metal={metal} court /></>
  }
  return <>{defs}<Regalia level={level} id={uid} m={m} /></>
}

/** The gradients a level picture is drawn with: metal, its tile ground, a glow. */
function MetalDefs({ id, m }: { id: string; m: MedalSpec }) {
  return (
    <defs>
      <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={m.hi} /><stop offset="0.35" stopColor={m.base} />
        <stop offset="0.62" stopColor={m.lo} /><stop offset="0.85" stopColor={m.base} />
        <stop offset="1" stopColor={m.hi} />
      </linearGradient>
      <radialGradient id={`${id}f`} cx="0.5" cy="0.38" r="0.75">
        <stop offset="0" stopColor={m.field[0]} /><stop offset="1" stopColor={m.field[1]} />
      </radialGradient>
      <radialGradient id={`${id}g`} cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor={m.base} stopOpacity="0.45" /><stop offset="1" stopColor={m.base} stopOpacity="0" />
      </radialGradient>
    </defs>
  )
}

/** The night deck: black face, pips and frame in the metal; the court gets a double frame and a large letter. */
function NightCard({ rank, suit, metal, court = false }: { rank: string; suit: Suit; metal: string; court?: boolean }) {
  const glyph = SUIT_GLYPH[suit]
  const wide = rank.length > 1
  return (
    <>
      <rect width="64" height="64" fill="#0f1113" />
      <rect x="3" y="3" width="58" height="58" rx="9" fill="none" stroke={metal} strokeWidth={court ? 2.6 : 1.8} />
      {court && <rect x="7" y="7" width="50" height="50" rx="6" fill="none" stroke={metal} strokeWidth="0.9" strokeOpacity="0.7" />}
      <text x={wide ? 9 : 10} y="24" fontSize={wide ? 14 : 16} fontWeight="800" fill={metal} fontFamily="var(--font-sans)">{rank}</text>
      <text x="10" y="37" fontSize="12" fill={metal}>{glyph}</text>
      {court
        ? <text x="38" y="52" textAnchor="middle" fontSize="28" fontWeight="800" fill={metal} fontFamily="var(--font-sans)">{rank}</text>
        : <text x="44" y="51" textAnchor="middle" fontSize="24" fill={metal}>{glyph}</text>}
    </>
  )
}

const f1 = (n: number) => n.toFixed(2)
const at = (deg: number, r: number): [number, number] => {
  const a = (deg * Math.PI) / 180
  return [32 + r * Math.cos(a), 32 + r * Math.sin(a)]
}

/** Thin tapering rays out from the centre, behind whatever sits on top. */
function Rays({ fill, count = 16, opacity = 0.5 }: { fill: string; count?: number; opacity?: number }) {
  const d = Array.from({ length: count }, (_, i) => {
    const deg = (360 / count) * i - 90
    const [ax, ay] = at(deg - 3.2, 22), [bx, by] = at(deg, 33), [cx, cy] = at(deg + 3.2, 22)
    return `M${f1(ax)} ${f1(ay)}L${f1(bx)} ${f1(by)}L${f1(cx)} ${f1(cy)}Z`
  }).join('')
  return <path d={d} fill={fill} opacity={opacity} />
}

/** Two laurel branches rising from the bottom along a circle of radius `r`: a stem, pointed leaves on both sides. */
function Laurel({ fill, r = 25, leaves = 6 }: { fill: string; r?: number; leaves?: number }) {
  const parts: ReactNode[] = []
  for (const side of [-1, 1]) {
    // Bottom is 90°; the left branch climbs to 210°, the right to -30°.
    const from = 90 - side * 22, to = 90 - side * 122
    const [x0, y0] = at(from, r), [x1, y1] = at(to, r)
    parts.push(
      <path key={`s${side}`} d={`M${f1(x0)} ${f1(y0)} A${r} ${r} 0 0 ${side < 0 ? 1 : 0} ${f1(x1)} ${f1(y1)}`}
        fill="none" stroke={fill} strokeWidth="1.1" strokeLinecap="round" />,
    )
    for (let i = 0; i < leaves; i++) {
      const deg = from + ((to - from) * (i + 0.6)) / leaves
      const heading = deg + (side < 0 ? 90 : -90) // the direction the branch grows
      for (const k of [-1, 1]) {
        const [x, y] = at(deg, r + k * 1.2)
        const tilt = heading + k * (side < 0 ? -32 : 32)
        parts.push(
          <path key={`${side}${i}${k}`} d="M0 0 Q3.4 -2 7.2 0 Q3.4 2 0 0Z" fill={fill}
            transform={`translate(${f1(x)} ${f1(y)}) rotate(${f1(tilt)})`} />,
        )
      }
    }
    parts.push(
      <path key={`t${side}`} d="M0 0 Q3 -1.8 6.4 0 Q3 1.8 0 0Z" fill={fill}
        transform={`translate(${f1(x1)} ${f1(y1)}) rotate(${f1(to + (side < 0 ? 90 : -90))})`} />,
    )
  }
  return <g>{parts}</g>
}

/** A four-point sparkle. */
function Sparkle({ x, y, r, color }: { x: number; y: number; r: number; color: string }) {
  return (
    <path
      d={`M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r}Z`}
      fill={color}
    />
  )
}

/** A five-point star centred at (x, y). */
function starPoints(x: number, y: number, r: number): string {
  return Array.from({ length: 10 }, (_, i) => {
    const rad = i % 2 === 0 ? r : r * 0.45
    const a = (-90 + i * 36) * (Math.PI / 180)
    return `${f1(x + rad * Math.cos(a))},${f1(y + rad * Math.sin(a))}`
  }).join(' ')
}

/** A crown with stones on its points, drawn on the 64 canvas and scaled about its centre. */
function CrownShape({ metal, stone, y = 0, scale = 1 }: { metal: string; stone: string; y?: number; scale?: number }) {
  return (
    <g transform={`translate(${32 - 32 * scale} ${y}) scale(${scale})`}>
      <path d="M11 44 L13 20 L23.5 31 L32 13 L40.5 31 L51 20 L53 44 Z" fill={metal} stroke="#000" strokeOpacity="0.45" strokeWidth="0.9" strokeLinejoin="round" />
      <rect x="10" y="43" width="44" height="7" rx="1.6" fill={metal} stroke="#000" strokeOpacity="0.45" strokeWidth="0.9" />
      <circle cx="13" cy="19" r="2.7" fill={stone} stroke="#000" strokeOpacity="0.4" strokeWidth="0.6" />
      <circle cx="32" cy="12" r="3.1" fill={stone} stroke="#000" strokeOpacity="0.4" strokeWidth="0.6" />
      <circle cx="51" cy="19" r="2.7" fill={stone} stroke="#000" strokeOpacity="0.4" strokeWidth="0.6" />
      <circle cx="22" cy="46.5" r="1.6" fill={stone} />
      <circle cx="32" cy="46.5" r="1.9" fill={stone} />
      <circle cx="42" cy="46.5" r="1.6" fill={stone} />
    </g>
  )
}

/** The level number, struck: metal type with a dark edge so it reads on any ground. */
function Numeral({ level, x = 32, y, size, fill }: { level: number; x?: number; y: number; size: number; fill: string }) {
  return (
    <text x={x} y={y} textAnchor="middle" fontSize={size} fontWeight="800" fill={fill} fontFamily="var(--font-sans)"
      stroke="#000" strokeOpacity="0.55" strokeWidth={size / 14} paintOrder="stroke">
      {level}
    </text>
  )
}

/** A small plaque under a crown carrying the number — inside the canvas, so the rounding never cuts it. */
function Plaque({ level, metal }: { level: number; metal: string }) {
  return (
    <>
      <rect x="21" y="49.5" width="22" height="10" rx="2.5" fill="#0b0b0d" stroke={metal} strokeWidth="1" />
      <text x="32" y="57.6" textAnchor="middle" fontSize="8.2" fontWeight="800" fill={metal} fontFamily="var(--font-sans)">{level}</text>
    </>
  )
}

/** The ground of a regalia tile: the medal's field colour, with a metal hairline set in from the edge. */
function Ground({ id, frame = true }: { id: string; frame?: boolean }) {
  return (
    <>
      <rect width="64" height="64" fill={`url(#${id}f)`} />
      {frame && <rect x="3.5" y="3.5" width="57" height="57" rx="10" fill="none" stroke={`url(#${id}m)`} strokeOpacity="0.55" strokeWidth="0.9" />}
    </>
  )
}

/** A struck coin of radius `r` at the centre: metal rim with reeding, a field, the number. */
function Coin({ id, level, r, numberSize, dy = 0 }: { id: string; level: number; r: number; numberSize: number; dy?: number }) {
  const metal = `url(#${id}m)`
  const ticks = Array.from({ length: 36 }, (_, i) => {
    const [ax, ay] = at(i * 10, r - 3.4), [bx, by] = at(i * 10, r - 0.8)
    return `M${f1(ax)} ${f1(ay + dy)}L${f1(bx)} ${f1(by + dy)}`
  }).join('')
  return (
    <>
      <circle cx="32" cy={32 + dy} r={r} fill={metal} stroke="#000" strokeOpacity="0.5" strokeWidth="0.8" />
      <path d={ticks} stroke="#000" strokeOpacity="0.25" strokeWidth="0.6" />
      <circle cx="32" cy={32 + dy} r={r - 4.5} fill={`url(#${id}f)`} stroke={metal} strokeWidth="1" />
      <Numeral level={level} y={32 + dy + numberSize * 0.36} size={numberSize} fill={metal} />
    </>
  )
}

/**
 * Levels 15 to 25: regalia, not cards — each carrying more than the last,
 * all struck in the level's metal on the level's ground.
 */
function Regalia({ level, id, m }: { level: number; id: string; m: MedalSpec }) {
  const metal = `url(#${id}m)`
  const glow = <circle cx="32" cy="32" r="32" fill={`url(#${id}g)`} />
  const shield = 'M32 6 L54 13.5 V31 C54 44.5 44.5 53.5 32 58.5 C19.5 53.5 10 44.5 10 31 V13.5 Z'
  const shieldIn = 'M32 11 L49 17 V31 C49 41.5 41.5 48.5 32 52.5 C22.5 48.5 15 41.5 15 31 V17 Z'
  const small = 'translate(32 32) scale(0.74) translate(-32 -32)'
  switch (level) {
    case 15: // the gold coin
      return <><Ground id={id} />{glow}<Coin id={id} level={level} r={26} numberSize={21} /></>
    case 16: // the coin, wreathed — royal ground from here
      return <><Ground id={id} /><Laurel fill={metal} r={25.5} /><Coin id={id} level={level} r={18.5} numberSize={16} /></>
    case 17: // the star
      return (
        <>
          <Ground id={id} />{glow}
          <polygon points={starPoints(32, 34, 28)} fill={metal} stroke="#000" strokeOpacity="0.5" strokeWidth="0.9" strokeLinejoin="round" />
          <polygon points={starPoints(32, 34, 20)} fill={`url(#${id}f)`} />
          <Numeral level={level} y={39.5} size={14} fill={metal} />
        </>
      )
    case 18: // the shield
      return (
        <>
          <Ground id={id} />
          <path d={shield} fill={metal} stroke="#000" strokeOpacity="0.5" strokeWidth="0.9" />
          <path d={shieldIn} fill={`url(#${id}f)`} stroke="#000" strokeOpacity="0.35" strokeWidth="0.6" />
          <Numeral level={level} y={39} size={19} fill={metal} />
        </>
      )
    case 19: // the shield, wreathed
      return (
        <>
          <Ground id={id} />
          <Laurel fill={metal} r={26} />
          <g transform={small}>
            <path d={shield} fill={metal} stroke="#000" strokeOpacity="0.5" strokeWidth="1.1" />
            <path d={shieldIn} fill={`url(#${id}f)`} />
            <Numeral level={level} y={39} size={19} fill={metal} />
          </g>
        </>
      )
    case 20: // the gem
      return (
        <>
          <Ground id={id} />{glow}
          <polygon points="32,6 55,20 47,57 17,57 9,20" fill={metal} stroke="#000" strokeOpacity="0.5" strokeWidth="0.9" strokeLinejoin="round" />
          <g stroke="#000" strokeOpacity="0.3" strokeWidth="0.9" fill="none">
            <polyline points="9,20 22,24 32,6 42,24 55,20" />
            <polyline points="22,24 17,57 32,34 47,57 42,24 32,34 22,24" />
          </g>
          <rect x="21" y="36" width="22" height="13" rx="3" fill={`url(#${id}f)`} stroke={metal} strokeWidth="0.9" />
          <text x="32" y="46" textAnchor="middle" fontSize="10.5" fontWeight="800" fill={metal} fontFamily="var(--font-sans)">{level}</text>
        </>
      )
    case 21: // twenty-one — the blazing hand, legend from here
      return (
        <>
          <Ground id={id} />{glow}
          <Rays fill={metal} count={20} opacity={0.6} />
          <Coin id={id} level={level} r={21} numberSize={19} />
          <Sparkle x={11} y={12} r={3.6} color={m.hi} />
          <Sparkle x={53} y={53} r={3.6} color={m.hi} />
        </>
      )
    case 22: // the crown
      return <><Ground id={id} />{glow}<CrownShape metal={metal} stone="#bfe9ff" y={-1} scale={0.92} /><Plaque level={level} metal={metal} /></>
    case 23: // the crown, wreathed
      return <><Ground id={id} /><Laurel fill={metal} r={26} /><CrownShape metal={metal} stone="#bfe9ff" y={4} scale={0.66} /><Plaque level={level} metal={metal} /></>
    case 24: // the crown, wreathed and rayed
      return (
        <>
          <Ground id={id} />{glow}
          <Rays fill={metal} count={16} opacity={0.45} />
          <Laurel fill={metal} r={26} />
          <CrownShape metal={metal} stone="#bfe9ff" y={4} scale={0.66} />
          <Plaque level={level} metal={metal} />
        </>
      )
    default: // 25 — the grandmaster: everything, with diamonds
      return (
        <>
          <Ground id={id} frame={false} />{glow}
          <Rays fill={metal} count={24} opacity={0.6} />
          <circle cx="32" cy="32" r="29.5" fill="none" stroke={metal} strokeWidth="1.4" />
          <circle cx="32" cy="32" r="27.4" fill="none" stroke="#bfe9ff" strokeOpacity="0.55" strokeWidth="0.7" />
          <Laurel fill={metal} r={25} />
          <CrownShape metal={metal} stone="#ffffff" y={4} scale={0.64} />
          <Plaque level={level} metal={metal} />
          <Sparkle x={10} y={10} r={4} color="#e8f8ff" />
          <Sparkle x={54} y={10} r={3} color={m.hi} />
          <Sparkle x={54} y={54} r={4} color="#e8f8ff" />
          <Sparkle x={10} y={54} r={3} color={m.hi} />
        </>
      )
  }
}

/**
 * The mark struck into each achievement picture — one per picture, so no two
 * look alike (the awards themselves share icons: several are trophies).
 */
const ACHIEVEMENT_MARK: Record<AchievementAvatarSource, LucideIcon> = {
  legendary: Flame,
  six_systems: Zap,
  casino_triple_threat: Target,
  casino_pro: Trophy,
  five_hundred_sessions: Medal,
  ten_perfects: Star,
  mega_profit: Gem,
  unbreakable: Shield,
  deviation_sage: ScrollText,
  tracker_100_sessions: Crown,
  tracker_profit_10000: Coins,
  platinum_collector: Sparkles,
  master_collector: Award,
  hundred_hours: Hourglass,
  ten_thousand_hands: Dices,
}

/**
 * An achievement picture is the award's own medal, as on the awards page —
 * the same coin and metal, with the picture's own mark — on a dark tile lit
 * in the tier's colour.
 */
function AchievementArt({ source }: { source: AchievementAvatarSource }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const tier = achievementAvatarTier(source)
  const ink = awardInk(tier)
  return (
    <>
      <defs>
        <radialGradient id={`${id}t`} cx="0.5" cy="0.42" r="0.7">
          <stop offset="0" stopColor={tier === 'diamond' ? '#1d3746' : '#3a2d10'} /><stop offset="1" stopColor="#0a0b0d" />
        </radialGradient>
      </defs>
      <rect width="64" height="64" fill={`url(#${id}t)`} />
      <g transform="translate(32 32) scale(0.98)">
        <AwardCoin id={id} tier={tier} />
      </g>
      {/* The icon, with a dark copy one unit lower as its struck edge. */}
      {createElement(ACHIEVEMENT_MARK[source], { x: 19.5, y: 20.5, width: 25, height: 25, color: '#000', strokeWidth: 2.2, opacity: 0.55 })}
      {createElement(ACHIEVEMENT_MARK[source], { x: 19.5, y: 19.5, width: 25, height: 25, color: ink, strokeWidth: 2.2 })}
    </>
  )
}
