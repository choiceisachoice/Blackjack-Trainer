import { useEffect, useRef, useState, type RefObject } from 'react'
import { handLabel, formatPercent, trendScale, type TrendPoint, type HeatCell, type ModeAccuracy, type RadarAxis, type EdgePoint } from './analytics-derive'
import { useTranslation } from 'react-i18next'
import { ProgressBar } from '../common/ui'
import { activeLocale } from '../../i18n'
import { parseDayKey } from '../../services/date-utils'

/** A day key as a short date in the active language: "20 Sept", "20. Sept.". */
function shortDay(day: string): string {
  return parseDayKey(day).toLocaleDateString(activeLocale(), { day: 'numeric', month: 'short' })
}

/**
 * The width a chart is shown at, in pixels, so it can be drawn in them.
 *
 * A fixed view box stretched to its card (`preserveAspectRatio="none"`)
 * squeezes or widens everything in it: axis figures, the line's weight, and
 * the end dot, which came out as an ellipse.
 *
 * @param initial - The width assumed before the first measurement
 */
function useSvgWidth(initial: number): [RefObject<SVGSVGElement | null>, number] {
  const ref = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(initial)
  useEffect(() => {
    const svg = ref.current
    if (!svg || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      const w = Math.round(svg.getBoundingClientRect().width)
      if (w > 0) setWidth(w)
    })
    observer.observe(svg)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

/**
 * Hand-authored SVG chart primitives for the Analytics dashboard.
 *
 * They are intentionally dependency-free (no Recharts) so the visuals match the
 * dark-luxury design exactly and inherit theme colors through CSS variables.
 */

// Shared color tokens (resolve against the active theme via CSS variables).
const GRID = 'color-mix(in srgb, var(--color-contrast) 9%, transparent)'
const GRID_STRONG = 'color-mix(in srgb, var(--color-contrast) 16%, transparent)'
const FAINT = 'color-mix(in srgb, var(--color-content) 38%, transparent)'
const GOLD = 'var(--color-gold)'
const GOLD_BRIGHT = 'var(--color-gold-bright)'

/**
 * Catmull-Rom → cubic-bezier smoothing for a set of [x,y] points.
 *
 * @param pts - The points, left to right
 * @param bounds - Lowest and highest y the curve may reach. The smoothing
 *   overshoots past a peak or a dip, which drew an accuracy line above 100 %
 *   and under the axis; a Bézier stays inside its control points, so holding
 *   those in the band holds the curve in it.
 */
function smoothPath(pts: [number, number][], bounds?: [number, number]): string {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : ''
  const hold = (v: number) => (bounds ? Math.min(bounds[1], Math.max(bounds[0], v)) : v)
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] ?? p2
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = hold(p1[1] + (p2[1] - p0[1]) / 6)
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = hold(p2[1] - (p3[1] - p1[1]) / 6)
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`
  }
  return d
}

/**
 * Tiny inline sparkline for a KPI tile.
 *
 * At most 74px wide and narrower where the tile is: beside a pill that keeps
 * to one line there are about 60px left on a phone. The line and the end dot
 * are stroked in screen pixels (`non-scaling-stroke`), so the squeeze changes
 * the curve's width and nothing else.
 */
export function Sparkline({ data }: { data: number[] }) {
  if (data.length < 2) return <svg className="block w-full max-w-[74px]" height={26} aria-hidden="true" />
  const w = 74
  const h = 26
  const pad = 3
  const min = Math.min(...data)
  const max = Math.max(...data)
  const x = (i: number) => pad + (i * (w - pad * 2)) / (data.length - 1)
  const y = (v: number) => h - pad - (max === min ? 0.5 : (v - min) / (max - min)) * (h - pad * 2)
  const pts = data.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`)
  const line = 'M' + pts.join(' L')
  const area = `${line} L${x(data.length - 1)},${h} L${x(0)},${h} Z`
  return (
    <svg className="block w-full max-w-[74px]" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true" data-testid="sparkline">
      <path d={area} fill={GOLD} opacity={0.12} />
      <path d={line} fill="none" stroke={GOLD} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {/* The end dot: a zero-length round-capped stroke stays a circle at any width. */}
      <path d={`M${x(data.length - 1).toFixed(1)},${y(data[data.length - 1]).toFixed(1)} l0.01,0`} fill="none" stroke={GOLD} strokeWidth={4.4} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** Accuracy trend area chart with gridlines, a 90% goal line, and an emphasized endpoint. */
export function TrendChart({ points }: { points: TrendPoint[] }) {
  const { t } = useTranslation()
  // Drawn in the pixels it is shown at. The view box used to be a fixed 680
  // wide and stretched to the card (`preserveAspectRatio="none"`), so on a
  // phone the axis figures were squeezed to under half their width.
  const [svgRef, W] = useSvgWidth(680)
  const H = 230
  const padL = 34
  const padR = 12
  // Room for the end label above a last day at 100 %: it sits 13px over the
  // point and was cut by the top edge at 16.
  const padT = 26
  const padB = 26
  const { lo, ticks } = trendScale(points.map(p => p.accuracy))
  const hi = 100
  const x = (i: number) => padL + (i * (W - padL - padR)) / Math.max(1, points.length - 1)
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB)

  const P = points.map((p, i) => [x(i), y(p.accuracy)] as [number, number])
  const line = smoothPath(P, [y(hi), y(lo)])
  const area = `${line} L${x(points.length - 1)},${H - padB} L${x(0)},${H - padB} Z`
  const last = points[points.length - 1]
  // When it happened: the first and the last day, and the middle one where
  // there is room for three dates.
  const mid = Math.floor((points.length - 1) / 2)
  const dateTicks = [
    { i: 0, anchor: 'start' as const },
    ...(points.length >= 5 && W >= 420 ? [{ i: mid, anchor: 'middle' as const }] : []),
    { i: points.length - 1, anchor: 'end' as const },
  ]

  return (
    <svg ref={svgRef} className="block w-full" height={230} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={t('analytics.accuracyTrend')} data-testid="trend-chart">
      <defs>
        <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={GOLD} stopOpacity={0.32} />
          <stop offset="1" stopColor={GOLD} stopOpacity={0} />
        </linearGradient>
      </defs>
      {ticks.map(g => (
        <g key={g}>
          <line x1={padL} x2={W - padR} y1={y(g)} y2={y(g)} stroke={g === 90 ? GRID_STRONG : GRID} strokeWidth={1} strokeDasharray={g === 90 ? '4 4' : undefined} />
          <text x={padL - 8} y={y(g) + 3.5} textAnchor="end" fontSize={11} fill={FAINT}>{g}</text>
        </g>
      ))}
      <path d={area} fill="url(#trendFill)" />
      <path d={line} fill="none" stroke={GOLD_BRIGHT} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" data-testid="trend-line" />
      {points.length >= 2 && dateTicks.map(({ i, anchor }) => (
        <text key={i} x={x(i)} y={H - 7} textAnchor={anchor} fontSize={11} fill={FAINT} data-testid="trend-date">{shortDay(points[i].day)}</text>
      ))}
      {last && (
        <>
          <circle cx={x(points.length - 1)} cy={y(last.accuracy)} r={9} fill={GOLD} opacity={0.18} />
          <circle cx={x(points.length - 1)} cy={y(last.accuracy)} r={4.5} fill={GOLD_BRIGHT} />
          <text x={x(points.length - 1)} y={y(last.accuracy) - 13} textAnchor="end" fontSize={12} fontWeight={700} fill={GOLD_BRIGHT}>{formatPercent(last.accuracy / 100, 0)}</text>
        </>
      )}
    </svg>
  )
}

/** The radar's view box width, its label size in pixels, and the most that size may grow to in view-box units. */
const RADAR_BOX_WIDTH = 350
const RADAR_LABEL_PX = 10
const RADAR_LABEL_MAX = 12.5

const HEAT_SHADE: Record<number, string> = {
  0: 'color-mix(in srgb, var(--color-contrast) 8%, transparent)',
  1: 'color-mix(in srgb, var(--color-gold) 26%, transparent)',
  2: 'color-mix(in srgb, var(--color-gold) 45%, transparent)',
  3: 'color-mix(in srgb, var(--color-gold) 68%, transparent)',
  4: 'var(--color-gold)',
}

/**
 * Calendar heatmap: 7 day-rows × N week-columns.
 *
 * The cells share the panel's width (up to 22px each) instead of standing as
 * a fixed 232px block in a panel three times as wide, the months are named
 * above their first week, and every cell says its date and minutes — on
 * hover, to a screen reader, and on a tap in the line under the grid. It used
 * to carry the raw ISO date as a `title` and nothing else.
 */
export function Heatmap({ columns }: { columns: HeatCell[][] }) {
  const { t } = useTranslation()
  const [picked, setPicked] = useState<HeatCell | null>(null)
  const label = (c: HeatCell) =>
    c.minutes > 0
      ? t('analytics.heatCell', { date: shortDay(c.day), minutes: c.minutes })
      : t('analytics.heatCellNone', { date: shortDay(c.day) })
  // A month is named over the week its first day falls in; the first column
  // names its own unless the next month starts right beside it.
  const startsMonth = (col: HeatCell[]) => col.find(c => c.day.endsWith('-01'))
  const months = columns.map((col, w) => {
    const first = startsMonth(col)
    if (first) return first.day
    const crowded = columns.slice(1, 3).some(startsMonth)
    return w === 0 && !crowded && col[0] ? col[0].day : null
  })
  const template = { gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }
  return (
    <div className="mx-auto w-full max-w-[19.25rem]" data-testid="practice-heatmap">
      <div className="grid gap-1 mb-1 text-[0.6875rem] leading-4 text-content/40" style={template} aria-hidden="true">
        {months.map((day, w) => (
          <span key={w} className="whitespace-nowrap overflow-visible">
            {day ? parseDayKey(day).toLocaleDateString(activeLocale(), { month: 'short' }) : ''}
          </span>
        ))}
      </div>
      <div className="grid grid-rows-7 grid-flow-col gap-1" style={template}>
        {columns.flatMap((col, w) =>
          col.map((cell, d) => (
            // Not buttons: 84 of them would be 84 stops on the way through
            // the page with Tab. The label reaches a screen reader as it is;
            // the tap is for touch, where a `title` never shows.
            <div
              key={`${w}-${d}`}
              role="img"
              className={`aspect-square rounded-[3px] ${picked?.day === cell.day ? 'ring-1 ring-gold-bright' : ''}`}
              style={{ background: HEAT_SHADE[cell.level] }}
              title={label(cell)}
              aria-label={label(cell)}
              data-testid="heat-cell"
              onClick={() => setPicked(p => (p?.day === cell.day ? null : cell))}
            />
          )),
        )}
      </div>
      <p className="mt-2 min-h-4 text-xs leading-4 text-content/60" aria-live="polite" data-testid="heat-readout">
        {picked ? label(picked) : ''}
      </p>
    </div>
  )
}

/** Legend swatches for the heatmap intensity scale. */
export function HeatLegend() {
  const { t } = useTranslation()
  return (
    <span className="inline-flex items-center gap-1">
      {t('analytics.heatLess')}
      {[0, 1, 2, 3, 4].map(l => (
        <i key={l} className="inline-block w-3 h-3 rounded-[3px]" style={{ background: HEAT_SHADE[l] }} />
      ))}
      {t('analytics.heatMore')}
    </span>
  )
}

const barColor = (a: number): string =>
  a >= 0.85 ? 'var(--color-success)' : a >= 0.78 ? 'var(--color-gold)' : 'var(--color-warning)'

/** Horizontal accuracy-by-mode bars. */
export function ModeBars({ rows }: { rows: ModeAccuracy[] }) {
  const { t } = useTranslation()
  return (
    // One grid for all rows, not one per row: the name column is then as wide
    // as the longest name with its badge. At a fixed 130px the two rows that
    // carry a badge were the two whose names were cut ("Bet S…", "Deck-…").
    <div className="grid items-center gap-x-3 gap-y-3.5" style={{ gridTemplateColumns: 'minmax(0, max-content) minmax(72px, 1fr) max-content' }}>
      {rows.map(r => (
        <div key={r.mode} className="contents">
          <div className="min-w-0 text-[0.85rem] font-medium text-content flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="min-w-0 leading-snug">{t(r.labelKey)}</span>
            {r.tag && (
              <span
                className="shrink-0 text-[0.65rem] font-bold uppercase tracking-wide px-1.5 py-px rounded"
                style={{
                  color: r.tag === 'best' ? 'var(--color-success)' : 'var(--color-warning)',
                  background: r.tag === 'best'
                    ? 'color-mix(in srgb, var(--color-success) 15%, transparent)'
                    : 'color-mix(in srgb, var(--color-warning) 15%, transparent)',
                }}
              >
                {t(r.tag === 'best' ? 'analytics.tagStrong' : 'analytics.tagFocus')}
              </span>
            )}
          </div>
          <ProgressBar height={10} value={Math.round(r.accuracy * 100)} fill={barColor(r.accuracy)} glow={`color-mix(in srgb, ${barColor(r.accuracy)} 40%, transparent)`} />
          <div className="text-[0.85rem] font-bold text-right text-content whitespace-nowrap">{formatPercent(Math.round(r.accuracy * 100) / 100, 0)}</div>
        </div>
      ))}
    </div>
  )
}

/** Most-misplayed hands: amber→red bars keyed by miss-rate. */
export function WeakestHands({ hands }: { hands: { name: string; accuracy: number }[] }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-2.5" data-testid="weakest-hands">
      {hands.map(h => {
        const miss = Math.round((1 - h.accuracy) * 100)
        return (
          <div key={h.name} className="grid items-center gap-3" style={{ gridTemplateColumns: '1fr 90px minmax(40px, max-content)' }}>
            <span className="text-[0.85rem] font-medium text-content truncate">{handLabel(h.name, t)}</span>
            <ProgressBar height={8} value={miss} fill="linear-gradient(90deg, var(--color-warning), var(--color-error))" glow="color-mix(in srgb, var(--color-error) 40%, transparent)" />
            <span className="text-[0.85rem] font-bold text-right whitespace-nowrap" style={{ color: 'var(--color-error)' }}>{formatPercent(miss / 100, 0)}</span>
          </div>
        )
      })}
    </div>
  )
}

/** Radial skill profile (pentagon) over 5 training areas. */
export function SkillRadar({ axes }: { axes: RadarAxis[] }) {
  const { t } = useTranslation()
  // The labels are set in view-box units, so they shrink with the drawing:
  // on a 360px phone the 350-unit box is 286px wide and 10 units came out as
  // 8.2px. The label size is scaled back up by the same factor, so it reads
  // at 10px whatever the drawing's width (capped, so it cannot outgrow the
  // room the box leaves beside the pentagon).
  const svgRef = useRef<SVGSVGElement>(null)
  const [labelSize, setLabelSize] = useState(RADAR_LABEL_PX)
  useEffect(() => {
    const svg = svgRef.current
    if (!svg || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      const width = svg.getBoundingClientRect().width
      if (width <= 0) return
      const size = Math.min(RADAR_LABEL_MAX, Math.max(RADAR_LABEL_PX, (RADAR_LABEL_PX * RADAR_BOX_WIDTH) / width))
      setLabelSize(Math.round(size * 10) / 10)
    })
    observer.observe(svg)
    return () => observer.disconnect()
  }, [])
  const cx = 140
  const cy = 104
  const R = 82
  const n = axes.length
  const ang = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n
  const pt = (i: number, r: number): [number, number] => [cx + Math.cos(ang(i)) * r, cy + Math.sin(ang(i)) * r]

  const ringPoly = (f: number) => axes.map((_, i) => pt(i, R * f).map(v => v.toFixed(1)).join(',')).join(' ')
  // Only practised areas are drawn: an untrained one has no value, and a
  // vertex at the centre would read as a score of 0.
  const trained = axes.flatMap((a, i) => (a.value === null ? [] : [{ i, value: a.value }]))
  const dataPoly = trained.map(({ i, value }) => pt(i, (R * value) / 100).map(v => v.toFixed(1)).join(',')).join(' ')

  return (
    // The view box is wider than the pentagon by the length of a label on
    // each side. The labels are anchored outwards from the corners, so at
    // "0 0 280 220" the two side ones ran out of the box and were cut
    // ("ischspiel", "Abweichu").
    // Drawn at its own size where there is room (350 units → 350px), so the
    // labels keep the 10px they were set in; it only scales down on a phone.
    <svg ref={svgRef} className="basis-[350px] grow-0 shrink min-w-0 max-w-full overflow-visible" viewBox={`-40 0 ${RADAR_BOX_WIDTH} 220`} role="img" aria-label={t('analytics.skillProfile')} data-testid="skill-radar">
      <defs>
        <radialGradient id="radarFill">
          <stop offset="0" stopColor={GOLD} stopOpacity={0.45} />
          <stop offset="1" stopColor={GOLD} stopOpacity={0.12} />
        </radialGradient>
      </defs>
      {[0.25, 0.5, 0.75, 1].map(f => (
        <polygon key={f} points={ringPoly(f)} fill="none" stroke={GRID} strokeWidth={1} />
      ))}
      {axes.map((a, i) => {
        const [ex, ey] = pt(i, R)
        const [lx, ly] = pt(i, R + 16)
        const anchor = Math.abs(lx - cx) < 6 ? 'middle' : lx > cx ? 'start' : 'end'
        return (
          <g key={a.axis}>
            <line x1={cx} y1={cy} x2={ex.toFixed(1)} y2={ey.toFixed(1)} stroke={GRID} strokeWidth={1} />
            <text x={lx.toFixed(1)} y={(ly + 3).toFixed(1)} textAnchor={anchor} fontSize={labelSize} fontWeight={600} fill={FAINT} fillOpacity={a.value === null ? 0.5 : 1}>{t(a.axis)}</text>
          </g>
        )
      })}
      {trained.length >= 2 && (
        <polygon points={dataPoly} fill="url(#radarFill)" stroke={GOLD_BRIGHT} strokeWidth={2} strokeLinejoin="round" data-testid="radar-shape" />
      )}
      {trained.map(({ i, value }) => {
        const [px, py] = pt(i, (R * value) / 100)
        return <circle key={axes[i].axis} cx={px.toFixed(1)} cy={py.toFixed(1)} r={2.6} fill={GOLD_BRIGHT} />
      })}
    </svg>
  )
}

/** Cumulative net-result (simulated bankroll) area chart. */
export function EdgeChart({ points }: { points: EdgePoint[] }) {
  const { t } = useTranslation()
  // Drawn in the pixels it is shown at, like the trend chart: stretched from
  // a 400-unit box, the end dot was an ellipse and the line thicker across
  // than down.
  const [svgRef, W] = useSvgWidth(400)
  const H = 132
  const padT = 12
  const padB = 14
  const padX = 4
  const vals = points.map(p => p.cumulative)
  const lo = Math.min(0, ...vals)
  const hi = Math.max(0, ...vals)
  const span = hi - lo || 1
  const x = (i: number) => padX + (i * (W - padX * 2)) / Math.max(1, points.length - 1)
  const y = (v: number) => padT + (1 - (v - lo) / span) * (H - padT - padB)
  const up = (points[points.length - 1]?.cumulative ?? 0) >= 0
  const color = up ? 'var(--color-success)' : 'var(--color-error)'

  const P = points.map((p, i) => `${x(i).toFixed(1)},${y(p.cumulative).toFixed(1)}`)
  const line = 'M' + P.join(' L')
  const area = `${line} L${x(points.length - 1)},${H - padB} L${x(0)},${H - padB} Z`

  return (
    <svg ref={svgRef} className="block w-full" height={132} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={t('analytics.simulatedEdge')} data-testid="edge-chart">
      <defs>
        <linearGradient id="edgeFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity={0.3} />
          <stop offset="1" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <line x1={padX} x2={W - padX} y1={y(0)} y2={y(0)} stroke={GRID} strokeWidth={1} strokeDasharray="3 3" />
      <path d={area} fill="url(#edgeFill)" />
      <path d={line} fill="none" stroke={color} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(points.length - 1)} cy={y(points[points.length - 1]?.cumulative ?? 0)} r={4} fill={color} />
    </svg>
  )
}
