import { useId, type ReactNode } from 'react'
import { medalSpec, type MedalSpec } from '../../services/level-medal'

/** The medal is drawn in this box; the crown and rays reach above the coin. */
const VIEWBOX = '-80 -86 160 166'
/** Below this rendered width the fine detail is noise, so it is left out. */
const SMALL = 44

const SPADE = 'M0 -10 C 4 -5, 10 -1, 10 4 C 10 8, 6 10, 2 8 C 2.5 10.5, 3.5 12, 5 13 L -5 13 C -3.5 12, -2.5 10.5, -2 8 C -6 10, -10 8, -10 4 C -10 -1, -4 -5, 0 -10 Z'
const EDGE = '#2a1a04'

/** A point on a circle, angle in degrees clockwise from the top. */
function pt(deg: number, r: number): [number, number] {
  const a = (deg * Math.PI) / 180
  return [Math.sin(a) * r, -Math.cos(a) * r]
}
const f = (n: number) => n.toFixed(1)

/**
 * A level's medal: a struck coin in the level's metal — bronze, silver, gold,
 * then gold on crimson with a crown, then gold on black with diamonds and
 * rays. See `services/level-medal.ts` for what each group carries and why.
 *
 * Decorative by default (`aria-hidden`): every place that shows it also says
 * the level in words.
 *
 * @param level - The level, 1-25
 * @param size - Rendered width in px (the height follows)
 * @param fluid - Fill the parent's width instead of a fixed size
 * @param showNumber - Strike the number into the field; off when the caller
 *   draws its own (the level-up popup rolls it)
 * @param locked - A level not reached yet: the same medal, drained and dim
 * @param children - Drawn over the field, centred (the popup's rolling number)
 */
export function LevelMedal({ level, size = 64, fluid = false, showNumber = true, locked = false, className, children }: {
  level: number
  size?: number
  fluid?: boolean
  showNumber?: boolean
  locked?: boolean
  className?: string
  children?: ReactNode
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const m = medalSpec(level)
  const small = !fluid && size < SMALL
  return (
    <span
      className={`relative inline-grid place-items-center shrink-0 ${className ?? ''}`}
      style={{ ...(fluid ? { width: '100%', aspectRatio: '160 / 166' } : { width: size, height: size * (166 / 160) }), filter: locked ? 'grayscale(0.9) brightness(0.68)' : undefined }}
      data-testid="level-medal"
      data-group={m.group}
    >
      <svg viewBox={VIEWBOX} className="absolute inset-0 size-full overflow-visible" aria-hidden>
        <MedalDefs id={id} m={m} />
        {m.rays && <Rays id={id} />}
        {m.laurel && <Laurel id={id} leaves={m.crown ? 6 : 5} />}
        <circle r="57" fill={`url(#${id}m)`} stroke="#000" strokeOpacity="0.6" strokeWidth="1.5" />
        {!small && <Reeding />}
        <circle r="47" fill={`url(#${id}f)`} stroke={`url(#${id}t)`} strokeWidth="3" />
        <circle r="43" fill="none" stroke="#000" strokeOpacity="0.35" />
        {m.spade && !small && (
          <path d={SPADE} transform="translate(0 -1) scale(2.6)" fill={m.crown ? '#000' : m.hi} opacity={m.crown ? 0.22 : 0.07} />
        )}
        {showNumber && (
          <text
            y={m.level >= 10 ? 15 : 18} textAnchor="middle" fontFamily="var(--font-sans)" fontWeight="800"
            fontSize={m.level >= 10 ? 44 : 52}
            // Bright on the dark field with a dark edge: struck in the field's
            // own metal, the "1" on bronze was all but invisible at 56px.
            fill={`url(#${id}n)`} stroke="#000" strokeOpacity="0.7" strokeWidth="3" paintOrder="stroke" strokeLinejoin="round"
          >
            {m.level}
          </text>
        )}
        {m.stones && (
          <>
            <circle cx="-52" cy="0" r="4.2" fill={`url(#${id}${m.stones === 'diamond' ? 'd' : 'r'})`} stroke={EDGE} />
            <circle cx="52" cy="0" r="4.2" fill={`url(#${id}${m.stones === 'diamond' ? 'd' : 'r'})`} stroke={EDGE} />
          </>
        )}
        {!small && <Pips id={id} rung={m.rung} />}
        <circle r="57" fill={`url(#${id}s)`} />
        {m.crown && <Crown id={id} legend={m.group === 'legend'} />}
      </svg>
      {children && <span className="relative">{children}</span>}
    </span>
  )
}

function MedalDefs({ id, m }: { id: string; m: MedalSpec }) {
  return (
    <defs>
      <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={m.hi} /><stop offset="0.28" stopColor={m.base} />
        <stop offset="0.55" stopColor={m.lo} /><stop offset="0.78" stopColor={m.base} />
        <stop offset="1" stopColor={m.hi} />
      </linearGradient>
      <linearGradient id={`${id}t`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={m.hi} /><stop offset="0.5" stopColor={m.base} /><stop offset="1" stopColor={m.lo} />
      </linearGradient>
      <linearGradient id={`${id}n`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" /><stop offset="0.45" stopColor={m.hi} /><stop offset="1" stopColor={m.base} />
      </linearGradient>
      <radialGradient id={`${id}f`} cx="0.4" cy="0.35" r="0.75">
        <stop offset="0" stopColor={m.field[0]} /><stop offset="1" stopColor={m.field[1]} />
      </radialGradient>
      <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0.25" stopColor="#fff" stopOpacity="0" />
        <stop offset="0.42" stopColor="#fff" stopOpacity="0.32" />
        <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={`${id}r`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ff6b7d" /><stop offset="0.5" stopColor="#c8102e" /><stop offset="1" stopColor="#5c0614" />
      </linearGradient>
      <linearGradient id={`${id}d`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffffff" /><stop offset="0.5" stopColor="#bfe9ff" /><stop offset="1" stopColor="#6fb8e0" />
      </linearGradient>
    </defs>
  )
}

/** The milled edge of a coin. */
function Reeding() {
  const d = Array.from({ length: 72 }, (_, i) => {
    const [x0, y0] = pt(i * 5, 50), [x1, y1] = pt(i * 5, 55)
    return `M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`
  }).join('')
  return <path d={d} stroke="#000" strokeOpacity="0.28" strokeWidth="1.2" />
}

/** One to five pips under the number: the rung inside the metal group. */
function Pips({ id, rung }: { id: string; rung: number }) {
  return (
    <>
      {Array.from({ length: rung }, (_, i) => {
        const [x, y] = pt(180 + (i - (rung - 1) / 2) * 11.5, 52)
        return <circle key={i} cx={f(x)} cy={f(y)} r="3.1" fill={`url(#${id}n)`} stroke="#000" strokeOpacity="0.6" strokeWidth="0.8" />
      })}
    </>
  )
}

/** Two laurel branches up the sides of the rim, leaves alternating in and out. */
function Laurel({ id, leaves }: { id: string; leaves: number }) {
  const r = 63
  const parts: ReactNode[] = []
  for (const side of [-1, 1]) {
    const from = 180 - side * 14, to = 180 - side * 128
    const [x0, y0] = pt(from, r), [x1, y1] = pt(to, r)
    parts.push(
      <path key={`s${side}`} d={`M${f(x0)} ${f(y0)} A${r} ${r} 0 0 ${side < 0 ? 1 : 0} ${f(x1)} ${f(y1)}`}
        fill="none" stroke={`url(#${id}t)`} strokeWidth="2" />,
    )
    for (let i = 0; i < leaves; i++) {
      const deg = from + ((to - from) * (i + 0.5)) / leaves
      for (const k of [-1, 1]) {
        const [x, y] = pt(deg, r + k * 5)
        const rot = (side < 0 ? deg + 180 : deg) + (side < 0 ? 1 : -1) * k * -28
        parts.push(
          <ellipse key={`${side}${i}${k}`} cx={f(x)} cy={f(y)} rx="7" ry="2.8"
            transform={`rotate(${f(rot)} ${f(x)} ${f(y)})`}
            fill={`url(#${id}t)`} stroke={EDGE} strokeWidth="0.7" />,
        )
      }
    }
    const [bx, by] = pt(to, r)
    parts.push(
      <ellipse key={`t${side}`} cx={f(bx)} cy={f(by)} rx="6" ry="2.6"
        transform={`rotate(${f(side < 0 ? to + 180 : to)} ${f(bx)} ${f(by)})`}
        fill={`url(#${id}t)`} stroke={EDGE} strokeWidth="0.7" />,
    )
  }
  return <>{parts}</>
}

/** A ring of rays behind the legend medals. */
function Rays({ id }: { id: string }) {
  const d = Array.from({ length: 24 }, (_, i) => {
    const deg = i * 15
    const [ax, ay] = pt(deg - 4, 58), [bx, by] = pt(deg, 76), [cx, cy] = pt(deg + 4, 58)
    return `M${f(ax)} ${f(ay)}L${f(bx)} ${f(by)}L${f(cx)} ${f(cy)}Z`
  }).join('')
  return <path d={d} fill={`url(#${id}t)`} opacity="0.55" />
}

/** The crown over royal and legend medals; legend's stones are diamonds. */
function Crown({ id, legend }: { id: string; legend: boolean }) {
  const gem = `url(#${id}${legend ? 'd' : 'r'})`
  return (
    <g transform={`translate(0 -62) scale(${legend ? 0.95 : 0.8})`}>
      <path d="M-22 8 L-26 -12 L-13 -2 L0 -18 L13 -2 L26 -12 L22 8 Z" fill={`url(#${id}t)`} stroke={EDGE} strokeWidth="1.6" strokeLinejoin="round" />
      <rect x="-23" y="6" width="46" height="7" rx="2" fill={`url(#${id}m)`} stroke={EDGE} strokeWidth="1.4" />
      <circle cx="-26" cy="-12" r="3" fill={`url(#${id}t)`} stroke={EDGE} />
      <circle cx="0" cy="-18" r="3.4" fill={`url(#${id}t)`} stroke={EDGE} />
      <circle cx="26" cy="-12" r="3" fill={`url(#${id}t)`} stroke={EDGE} />
      <circle cx="0" cy="9.5" r="2.6" fill={gem} />
      <circle cx="-12" cy="9.5" r="2" fill={gem} />
      <circle cx="12" cy="9.5" r="2" fill={gem} />
    </g>
  )
}
