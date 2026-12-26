import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import type { Translate } from '../../i18n/translate'
import { Lock } from 'lucide-react'
import { S17_STRATEGY, H17_STRATEGY } from '../../engine/strategy/basic-strategy-tables'
import type { StrategyAction, StrategyTable } from '../../engine/strategy/types'
import {
  ACTION_COLORS,
  ACTION_INK,
  ACTION_TEXT_COLORS,
  DEALER_KEYS,
  actionLabelKey,
  deviationForCell,
  formatTC,
  resolveAction,
  type ChartAction,
} from './chart-primitives'
import { useAppStore } from '../../store/app-store'
import { useIsPro } from '../../store/entitlement-store'
import { useUpgradePrompt } from '../../store/upgrade-prompt-store'

/** Legend labels, as translation keys. */
const ACTION_LABEL_KEY: Record<ChartAction, string> = {
  H: 'chart.action.H',
  S: 'chart.action.S',
  D: 'chart.action.D',
  SP: 'chart.action.SP',
  SU: 'chart.action.SU',
}

/**
 * What each action means, for the detail panel — as translation keys.
 *
 * These were five English sentences returned from a `switch`, which is one
 * more shape the JSX lint rule cannot see. The action's name is not repeated
 * in them: the line above already prints it.
 */
const ACTION_EXPLAIN_KEY: Record<ChartAction, string> = {
  H: 'chart.explain.H',
  S: 'chart.explain.S',
  D: 'chart.explain.D',
  SP: 'chart.explain.SP',
  SU: 'chart.explain.SU',
}

/**
 * The chart's columns. Under `sm` the whole chart fits a 390px phone: a 40px
 * hand column and ten columns sharing the rest (about 31px each), so every
 * dealer card from 2 to A is on screen at once. It used to keep 616px and
 * scroll each section sideways, with 7 to A behind a fade. From `sm` up it is
 * the chart it was.
 */
const CHART_COLUMNS = 'grid-cols-[40px_repeat(10,minmax(0,1fr))] sm:grid-cols-[72px_repeat(10,minmax(0,1fr))]'

/**
 * The hand column: pinned to the left edge of the scroll box, on the page's
 * own ground so the cells pass under it, and above a hovered cell (z-index 10).
 * The negative margin and the padding cover the scroll box's 8px of padding,
 * where a cell would otherwise show beside the label; the 1px ring of the
 * same colour closes the gap between two rows, through which the deviation
 * badges of the cells underneath showed as dashes.
 */
const STICKY_HAND = 'sticky left-0 z-20 -ml-2 pl-2 bg-casino-bg shadow-[0_0_0_1px_var(--color-casino-bg)] text-[0.6875rem] sm:text-xs font-semibold flex items-center justify-center p-0.5 sm:p-1 whitespace-nowrap'

/**
 * A selected cell, as its place in the chart: section, row, column. The
 * action is read from the table on every render rather than kept here, so
 * switching S17/H17 with a cell open shows the play of the table on screen.
 */
interface CellRef {
  si: number
  ri: number
  ci: number
}

/**
 * One cell's look when the keyboard is on it.
 *
 * The inline `outline: none` that stood on every cell beat the app's
 * focus ring, so tabbing through the chart showed nothing. The app's ring is
 * gold, which is weak on the yellow Stand fill and on a deviation cell that
 * already carries a gold inset — hence the cell's own: a white edge with a
 * dark line inside it, readable on all five fills. Inside the cell, because
 * the sticky hand column and the scroll box would cut a ring drawn outside.
 * Marked important: the app's `*:focus-visible` rule is unlayered and would
 * otherwise win over any utility.
 */
const CELL_FOCUS = 'focus-visible:outline-2! focus-visible:outline-white! focus-visible:-outline-offset-2! focus-visible:rounded! focus-visible:shadow-[inset_0_0_0_4px_#10100c]! focus-visible:z-10'

interface SectionRow {
  label: string
  cells: ChartAction[]
  /** The table's own entries, which also say what to do when the play is not on offer. */
  raw: StrategyAction[]
}

/**
 * What a cell says to do where its play is not possible, or null.
 *
 * The cell shows "Double" or "Surrender" and the table grades the fallback:
 * a three-card soft 18 against a 4 stands, a three-card 11 hits, 8,8 against
 * an ace splits where there is no surrender. The chart never said which, so a
 * learner who studied it was marked wrong for something it had not told them.
 */
function fallbackOf(raw: StrategyAction): { key: 'chart.ifNoDouble' | 'chart.ifNoSurrender'; action: ChartAction } | null {
  switch (raw) {
    case 'D': return { key: 'chart.ifNoDouble', action: 'H' }
    case 'Ds': return { key: 'chart.ifNoDouble', action: 'S' }
    case 'Rh': return { key: 'chart.ifNoSurrender', action: 'H' }
    case 'Rs': return { key: 'chart.ifNoSurrender', action: 'S' }
    case 'Rp': return { key: 'chart.ifNoSurrender', action: 'SP' }
    default: return null
  }
}

/**
 * What kind of hand a section holds — for the spoken name of a cell. "16 vs
 * 10" read aloud is ambiguous between a hard 16 and nothing in particular;
 * "Hard 16 vs 10: Surrender" is the sentence a player would say.
 */
type HandKind = 'hard' | 'soft' | 'pair'

interface ChartSection {
  title: string
  kind: HandKind
  rows: SectionRow[]
}

/** Build all 4 chart sections from a strategy table. */
function buildSections(table: StrategyTable, t: Translate): ChartSection[] {
  const { hardTotals, softTotals, pairs } = table

  function buildRow(key: string, label: string, table: Record<string, Record<string, StrategyAction>>): SectionRow {
    const row = table[key]
    return {
      label,
      cells: DEALER_KEYS.map(dk => resolveAction(row[dk])),
      raw: DEALER_KEYS.map(dk => row[dk]),
    }
  }

  const hardHighRows = ['17', '16', '15', '14', '13', '12'].map(k => buildRow(k, k, hardTotals))
  const hardLowRows = ['11', '10', '9'].map(k => buildRow(k, k, hardTotals))
  hardLowRows.push({
    label: '5-8',
    cells: DEALER_KEYS.map(() => 'H' as ChartAction),
    raw: DEALER_KEYS.map(() => 'H' as StrategyAction),
  })

  const softRows = ['A,9', 'A,8', 'A,7', 'A,6', 'A,5', 'A,4', 'A,3', 'A,2'].map(k => {
    const num = k.split(',')[1]
    return buildRow(k, `A,${num}`, softTotals)
  })

  const pairOrder = ['A,A', '10,10', '9,9', '8,8', '7,7', '6,6', '5,5', '4,4', '3,3', '2,2']
  const pairRows = pairOrder.map(k => {
    const num = k.split(',')[0]
    const displayLabel = num === 'A' ? 'A,A' : `${num},${num}`
    return buildRow(k, displayLabel, pairs)
  })

  return [
    { title: t('chart.s1'), kind: 'hard', rows: hardHighRows },
    { title: t('chart.s2'), kind: 'hard', rows: hardLowRows },
    { title: t('chart.s3'), kind: 'soft', rows: softRows },
    { title: t('chart.s4'), kind: 'pair', rows: pairRows },
  ]
}

/** Props of {@link StrategyChart}. Everything is optional; the app passes none. */
export interface StrategyChartProps {
  /** The element for the title (see the component's doc). */
  heading?: 'h1' | 'h2'
  /**
   * The title, when the page wants its own words. The public page's `<h1>`
   * carries the term people search ("Blackjack Strategy Chart"); inside the
   * app the screen keeps its short name.
   */
  title?: string
  /** The line under the title, likewise. */
  subtitle?: string
  /** Extra controls beside the rule toggle — the public page's print button. */
  actions?: ReactNode
  /**
   * The dealer rule, when the page holds it (the public page shows a summary
   * beside the chart that has to follow the switch). Left out, the chart
   * keeps the rule itself and starts from the rules selected in the app.
   */
  h17?: boolean
  /** Told whenever the S17/H17 switch is used. */
  onH17Change?: (h17: boolean) => void
}

/**
 * Interactive Basic Strategy chart generated from the engine strategy tables.
 * Displays 4 sections with colored cells, hover effects, and click-to-detail.
 * Automatically switches between S17 and H17 based on selected casino rules.
 *
 * @param heading - The element for the title. `h1` where the chart is the
 *   screen — in the app and on the public page, where a search engine reads
 *   the first heading as its subject; `h2` (the default) below another title.
 */
export function StrategyChart({
  heading: Heading = 'h2',
  title,
  subtitle,
  actions,
  h17: h17Prop,
  onH17Change,
}: StrategyChartProps = {}) {
  // One level below the title, so the outline never skips (h1 → h2, h2 → h3).
  const SectionHeading = Heading === 'h1' ? 'h2' : 'h3'
  const { t } = useTranslation()
  const [selectedRef, setSelectedRef] = useState<CellRef | null>(null)
  const dealerHitsSoft17 = useAppStore(s => s.selectedRules.dealerHitsSoft17)
  // In-page rule override (defaults to the globally selected rules).
  const [h17Own, setH17Own] = useState(dealerHitsSoft17)
  const h17 = h17Prop ?? h17Own
  const setH17 = (next: boolean) => {
    setH17Own(next)
    onH17Change?.(next)
  }
  const isPro = useIsPro()
  const showUpgrade = useUpgradePrompt(s => s.show)
  // The deviations overlay is a Pro feature; free users see the base chart and
  // a locked toggle that opens the paywall.
  const [showDeviationsPref, setShowDeviationsPref] = useState(true)
  const showDeviations = isPro && showDeviationsPref
  const table = h17 ? H17_STRATEGY : S17_STRATEGY
  const sections = buildSections(table, t)
  const ruleLabel = h17 ? 'H17' : 'S17'

  /** The spoken name of a cell: "Hard 16 vs 10: Surrender". */
  const cellName = (kind: HandKind, hand: string, dealer: string, action: ChartAction) =>
    t('chartPage.cellLabel', {
      hand: t(`chartPage.hand.${kind}`, { hand }),
      dealer,
      action: t(ACTION_LABEL_KEY[action]),
    })

  const selectedRow = selectedRef ? sections[selectedRef.si].rows[selectedRef.ri] : undefined
  const selected = selectedRef && selectedRow
    ? {
        hand: selectedRow.label,
        dealer: DEALER_KEYS[selectedRef.ci],
        action: selectedRow.cells[selectedRef.ci],
        kind: sections[selectedRef.si].kind,
      }
    : null
  const selectedFallback = selectedRef && selectedRow ? fallbackOf(selectedRow.raw[selectedRef.ci]) : null
  const fallbackLine = selectedFallback
    ? t(selectedFallback.key, { action: t(ACTION_LABEL_KEY[selectedFallback.action]) })
    : ''
  const selectedDev = selected && showDeviations
    ? deviationForCell(selected.hand, selected.dealer, selected.action, h17)
    : undefined
  const selectedKey = selectedRef ? `${selectedRef.si}-${selectedRef.ri}-${selectedRef.ci}` : null

  // What a screen reader is told when a cell is opened. The panel is far from
  // the cell and a region that arrives together with its text is often not
  // read out, so the sentence goes into a region that is always there.
  const announcement = selected
    ? [
        cellName(selected.kind, selected.hand, selected.dealer, selected.action) + '.',
        t(ACTION_EXPLAIN_KEY[selected.action]),
        fallbackLine,
        selectedDev
          ? [
              t('chart.countDeviation') + ':',
              selected.action === 'SU' ? t('chart.withoutSurrender') : '',
              t('chart.deviationRule', { tc: formatTC(selectedDev.threshold), action: t(actionLabelKey(selectedDev.above)) }).replace(/<\/?b>/g, ''),
              t('chart.belowThat', { action: t(actionLabelKey(selectedDev.below)) }),
            ].filter(Boolean).join(' ')
          : '',
      ].filter(Boolean).join(' ')
    : ''

  const rootRef = useRef<HTMLDivElement>(null)
  const detailRef = useRef<HTMLDivElement>(null)
  const focusCell = (key: string) =>
    rootRef.current?.querySelector<HTMLElement>(`[data-cell="${key}"]`)?.focus()

  // One Tab stop per table instead of one per cell (280 of them stood between
  // the chart and everything under it). Each table remembers the cell the
  // keyboard was last on; the arrow keys move from there.
  const [rover, setRover] = useState<Record<number, string>>({})
  const onCellKey = (e: KeyboardEvent<HTMLButtonElement>, si: number, ri: number, ci: number) => {
    let [s, r, c] = [si, ri, ci]
    switch (e.key) {
      case 'ArrowRight': c = Math.min(DEALER_KEYS.length - 1, ci + 1); break
      case 'ArrowLeft': c = Math.max(0, ci - 1); break
      case 'ArrowDown':
        if (ri + 1 < sections[si].rows.length) r = ri + 1
        else if (si + 1 < sections.length) { s = si + 1; r = 0 }
        break
      case 'ArrowUp':
        if (ri > 0) r = ri - 1
        else if (si > 0) { s = si - 1; r = sections[s].rows.length - 1 }
        break
      case 'Home': c = 0; break
      case 'End': c = DEALER_KEYS.length - 1; break
      default: return
    }
    e.preventDefault()
    focusCell(`${s}-${r}-${c}`)
  }

  /** Close the panel; the keyboard goes back to the cell it came from. */
  const dismiss = () => {
    const key = selectedKey
    const inPanel = detailRef.current?.contains(document.activeElement) ?? false
    setSelectedRef(null)
    if (key && inPanel) focusCell(key)
  }

  // From `sm` up the explanation of a cell is under four tables: clicking a
  // cell near the top changed nothing in sight, so the panel is brought into
  // view when it changes. On a phone it is a sheet at the foot of the screen
  // and nothing scrolls — there the same scroll took the page 1,100px away
  // from the cell that was tapped.
  useEffect(() => {
    if (!selectedKey) return
    if (typeof window.matchMedia === 'function' && !window.matchMedia('(min-width: 640px)').matches) return
    detailRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [selectedKey])

  // Whether the chart continues past the right edge of its scroll box. On a
  // phone it is 616px in 374, and nothing said so: the last four dealer
  // columns were simply not there. While this is true the edge fades out.
  const scrollRef = useRef<HTMLDivElement>(null)
  const [moreRight, setMoreRight] = useState(false)
  useEffect(() => {
    const box = scrollRef.current
    if (!box) return
    const update = () => setMoreRight(box.scrollLeft + box.clientWidth < box.scrollWidth - 1)
    update()
    box.addEventListener('scroll', update, { passive: true })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(box)
    return () => {
      box.removeEventListener('scroll', update)
      observer?.disconnect()
    }
  }, [])

  return (
    // The data-chart-* hooks are for the public page's print sheet, which
    // restyles the chart for paper without the chart knowing about paper.
    <div
      ref={rootRef}
      className="flex-1 p-4 md:p-6 max-w-4xl mx-auto w-full"
      data-chart-root=""
      // Escape closes the panel while the keyboard is in the chart. The
      // upgrade dialog is drawn outside this element and keeps its own.
      onKeyDown={e => { if (e.key === 'Escape' && selectedRef) dismiss() }}
    >
      {/* Header */}
      <div className="text-center mb-5" data-chart-header="">
        <Heading className="text-2xl md:text-3xl font-extrabold text-gold-gradient">{title ?? t('chart.title')}</Heading>
        <p className="mt-1 text-sm text-content/50">{subtitle ?? t('chart.sub')}</p>
      </div>

      {/* Controls: rule toggle + deviations overlay */}
      <div className="flex flex-wrap items-center justify-center gap-2 mb-4" data-chart-controls="">
        <div className="inline-flex p-0.5 rounded-lg bg-contrast/5 border border-contrast/10" role="group" aria-label={t('chart.dealerRule')}>
          {([['S17', false], ['H17', true]] as const).map(([label, isH17]) => (
            <button
              key={label}
              onClick={() => setH17(isH17)}
              aria-pressed={h17 === isH17}
              className={`px-3 py-1.5 [@media(pointer:coarse)]:min-h-10 rounded-md text-xs font-semibold cursor-pointer transition-colors
                ${h17 === isH17 ? 'bg-gold text-on-gold' : 'text-content/60 hover:text-content'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          onClick={() => {
            if (isPro) setShowDeviationsPref(v => !v)
            else showUpgrade(t('chart.proHeadline'))
          }}
          aria-pressed={showDeviations}
          data-testid="toggle-deviations"
          className={`inline-flex items-center gap-2 px-3 py-1.5 [@media(pointer:coarse)]:min-h-10 rounded-lg text-xs font-semibold border cursor-pointer transition-colors
            ${showDeviations ? 'bg-gold/20 text-gold border-gold/40' : 'bg-contrast/5 text-content/50 border-contrast/10 hover:text-content/70'}`}
        >
          {isPro
            ? <span className={`w-2 h-2 rounded-full ${showDeviations ? 'bg-gold' : 'bg-content/30'}`} />
            : <Lock size={12} className="text-gold/70" />}
          {t('chart.deviationsToggle')}
        </button>
        {actions}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-2 mb-4 justify-center" data-chart-legend="">
        {(Object.keys(ACTION_LABEL_KEY) as ChartAction[]).map(action => (
          <span
            key={action}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold"
            style={{ backgroundColor: ACTION_COLORS[action], color: ACTION_INK }}
          >
            {action} = {t(ACTION_LABEL_KEY[action])}
          </span>
        ))}
        {showDeviations && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold text-content" style={{ border: '2px solid var(--color-gold-bright)' }} data-chart-dev-legend="">
            <span className="grid place-items-center rounded-full text-on-gold font-extrabold leading-none" style={{ width: '16px', height: '16px', fontSize: '10px', backgroundColor: 'var(--color-gold-bright)' }}>#</span>
            {t('chart.countDeviation')}
          </span>
        )}
      </div>

      {/* Which table this is, on screen and on paper in the same words. The
          line used to end in "select any cell for details", a second time
          within 80px of the subtitle that already says so. */}
      <p className="text-center text-content/40 text-xs mb-4" data-chart-print-rules="">
        {t('chartPage.printRules', { rules: ruleLabel })}
      </p>

      {/* Scrollable chart area. The padding is room for what hangs over a
          cell's edge — the deviation badge sits 4px outside its top right
          corner, and a scroll box cuts at its padding edge, so in the last
          column (11 v A, 10 v A) half of each badge was gone. */}
      <div className="relative -mx-2">
      <div
        ref={scrollRef}
        data-testid="chart-scroll"
        className="overflow-x-auto overflow-y-hidden"
      >
        {/* The padding is on the content, not on the scroll box: a sticky
            column pins to the box's padding edge, and with the padding out
            there the cells showed through an 8px strip to its left. */}
        <div className="p-2 sm:min-w-[616px]" data-chart-sections="">
          {sections.map((section, si) => (
            // A real table, so a search engine and a screen reader get the
            // rows and columns the eye gets from the grid. The table elements
            // are restyled as grid rows (display: block / grid), and browsers
            // have been known to drop table semantics when the display
            // changes — hence the explicit roles, which say the same thing a
            // second time and survive any stylesheet.
            <table key={section.title} role="table" className="block mb-5" data-chart-section="">
              {/* The title and the hand column stay put while the dealer
                  columns scroll under them: scrolled to the right, a row of
                  colours without its hand is not a chart. */}
              <caption role="caption" className="block sticky left-0 w-max text-left mb-2">
                <SectionHeading className="text-sm font-semibold text-gold">{section.title}</SectionHeading>
                <span className="sr-only">{t('chartPage.captionHint')}</span>
              </caption>

              {/* Header row */}
              <thead role="rowgroup" className="block">
                <tr role="row" className={`grid gap-px mb-px ${CHART_COLUMNS}`}>
                  <th scope="col" role="columnheader" className={`${STICKY_HAND} text-content/50`}>
                    {t('chart.handHeader')}
                  </th>
                  {DEALER_KEYS.map(dk => (
                    <th
                      key={dk}
                      scope="col"
                      role="columnheader"
                      aria-label={t('chartPage.dealerColumn', { card: dk })}
                      className="text-[0.6875rem] sm:text-xs font-semibold text-content/80 sm:text-content/70 flex items-center justify-center p-1 bg-contrast/10 rounded"
                      data-chart-dealer=""
                    >
                      {dk}
                    </th>
                  ))}
                </tr>
              </thead>

              {/* Data rows */}
              <tbody role="rowgroup" className="block">
              {section.rows.map((row, ri) => (
                <tr key={row.label} role="row" className={`grid gap-px mb-px ${CHART_COLUMNS}`}>
                  <th scope="row" role="rowheader" className={`${STICKY_HAND} text-content/70`} data-testid="chart-hand">
                    {row.label}
                  </th>
                  {row.cells.map((action, ci) => {
                    const dealer = DEALER_KEYS[ci]
                    const key = `${si}-${ri}-${ci}`
                    const isSelected = selectedKey === key
                    const dev = showDeviations ? deviationForCell(row.label, dealer, action, h17) : undefined
                    const name = cellName(section.kind, row.label, dealer, action)
                    return (
                      <td key={dealer} role="cell" className="flex p-0">
                      <button
                        onClick={() => setSelectedRef({ si, ri, ci })}
                        data-testid="chart-cell"
                        data-cell={key}
                        tabIndex={(rover[si] ?? '0-0') === `${ri}-${ci}` ? 0 : -1}
                        onFocus={() => setRover(prev => (prev[si] === `${ri}-${ci}` ? prev : { ...prev, [si]: `${ri}-${ci}` }))}
                        onKeyDown={e => onCellKey(e, si, ri, ci)}
                        aria-label={dev ? `${name} · ${t('chart.countDeviation')} ${dev.index}` : name}
                        className={`relative flex-1 flex items-center justify-center rounded text-[0.6875rem] sm:text-xs font-bold cursor-pointer transition-all duration-100
                          min-h-8 sm:min-h-0 py-1 sm:py-1.5 px-0 sm:px-0.5 [@media(pointer:coarse)]:min-h-8
                          ${dev ? 'shadow-[inset_0_0_0_2px_#f0cd82]' : ''} ${CELL_FOCUS}`}
                        style={{
                          backgroundColor: ACTION_COLORS[action],
                          color: ACTION_INK,
                          // Only the selected cell sets an outline. Setting
                          // "none" on the others is what hid the focus ring.
                          ...(isSelected ? { outline: '2px solid white', outlineOffset: '-1px' } : null),
                        }}
                        onMouseEnter={e => {
                          e.currentTarget.style.filter = 'brightness(1.2)'
                          e.currentTarget.style.transform = 'scale(1.05)'
                          e.currentTarget.style.zIndex = '10'
                        }}
                        onMouseLeave={e => {
                          e.currentTarget.style.filter = ''
                          e.currentTarget.style.transform = ''
                          e.currentTarget.style.zIndex = ''
                        }}
                      >
                        {action}
                        {dev && (
                          <span
                            aria-hidden
                            data-chart-dev=""
                            className="absolute -top-1 -right-1 grid place-items-center rounded-full font-extrabold text-black leading-none
                              min-w-[13px] h-[13px] text-[8px] sm:min-w-4 sm:h-4 sm:text-[10px] px-px sm:px-0.5"
                            style={{ backgroundColor: '#f0cd82', boxShadow: '0 0 6px rgba(240,205,130,0.7)' }}
                          >
                            {dev.index}
                          </span>
                        )}
                      </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
              </tbody>
            </table>
          ))}
        </div>
      </div>
        {moreRight && (
          <div
            aria-hidden
            data-testid="chart-more-right"
            className="pointer-events-none absolute inset-y-0 right-0 w-10 z-30"
            style={{ background: 'linear-gradient(to left, var(--color-casino-bg), transparent)' }}
          />
        )}
      </div>

      <p className="sr-only" role="status" aria-live="polite" data-testid="chart-announce">{announcement}</p>

      {/* Detail Panel. In the flow from `sm` up; below that a sheet at the
          foot of the screen, above the cookie bar and the home indicator and
          under every dialog, so the tapped cell stays where it is. */}
      {selected && (
        <div
          ref={detailRef}
          data-testid="chart-detail"
          className="p-4 rounded-xl border border-contrast/20 text-center
            sm:mt-4 sm:bg-contrast/10 sm:scroll-mb-6
            max-sm:fixed max-sm:inset-x-3 max-sm:z-40 max-sm:bg-surface-2 max-sm:shadow-[0_-10px_32px_rgba(0,0,0,0.65)]
            max-sm:bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px)+var(--cookie-bar,0px))]
            max-sm:motion-safe:animate-[rise-in_0.2s_cubic-bezier(0.22,1,0.36,1)_both]">
          <p className="text-content text-sm font-semibold mb-1">
            {t('chart.yourHand')} <span className="text-gold">{selected.hand}</span>
            {' '}{t('chart.vsDealer')} <span className="text-gold">{selected.dealer}</span>
          </p>
          <p
            className="text-sm font-bold mb-1"
            style={{ color: ACTION_TEXT_COLORS[selected.action] }}
          >
            {selected.action} &mdash; {t(ACTION_LABEL_KEY[selected.action])}
          </p>
          <p className="text-content/50 text-xs">
            {t(ACTION_EXPLAIN_KEY[selected.action])}
          </p>
          {fallbackLine && (
            <p data-testid="chart-fallback" className="text-content/70 text-xs mt-1">{fallbackLine}</p>
          )}
          {selectedDev && (
            <div className="mt-3 pt-3 border-t border-contrast/15">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold-bright">
                <span
                  className="grid place-items-center rounded-full text-black font-extrabold"
                  style={{ minWidth: '16px', height: '16px', fontSize: '10px', backgroundColor: '#f0cd82' }}
                >
                  {selectedDev.index}
                </span>
                {t('chart.countDeviation')}
              </p>
              <p className="text-content/70 text-xs mt-1">
                {/* The cell says Surrender and the index says Stand or Hit:
                    both are right, for different tables. 16 v 10, 15 v 10 and
                    16 v 9 are no-surrender indices — they replace the *hit*
                    a player falls back on where surrender is not offered. */}
                {selected.action === 'SU' && (
                  <span className="text-content/50">{t('chart.withoutSurrender')} </span>
                )}
                <Trans
                  i18nKey="chart.deviationRule"
                  values={{ tc: formatTC(selectedDev.threshold), action: t(actionLabelKey(selectedDev.above)) }}
                  components={{ b: <b className="text-content" /> }}
                />
                <span className="text-content/40"> {t('chart.belowThat', { action: t(actionLabelKey(selectedDev.below)) })}</span>
              </p>
            </div>
          )}
          <button
            onClick={dismiss}
            className="mt-1 inline-flex items-center justify-center min-h-10 px-4 text-xs text-content/40 hover:text-content/70 cursor-pointer transition-colors"
          >
            {t('common.dismiss')}
          </button>
        </div>
      )}
      {/* Room under the last table for the phone's sheet, so it never covers
          rows that cannot be scrolled clear of it. */}
      {selected && <div className="sm:hidden h-60" aria-hidden />}
    </div>
  )
}
