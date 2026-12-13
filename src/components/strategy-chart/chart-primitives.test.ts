import { describe, it, expect } from 'vitest'
import { ILLUSTRIOUS_18 } from '../../engine/counting/deviations'
import { S17_STRATEGY, H17_STRATEGY } from '../../engine/strategy/basic-strategy-tables'
import {
  ACTION_COLORS,
  ACTION_INK,
  ACTION_TEXT_COLORS,
  deviationForCell,
  actionLabelKey,
  DEALER_KEYS,
  DEVIATION_CELLS,
  formatTC,
  resolveAction,
} from './chart-primitives'
import { ALL_DEVIATIONS, deviationHoldsOn } from '../../engine/strategy/table-deviations'

describe('chart-primitives', () => {
  it('maps every engine action to a display code, and conditional ones to their base', () => {
    expect(resolveAction('H')).toBe('H')
    expect(resolveAction('S')).toBe('S')
    expect(resolveAction('D')).toBe('D')
    expect(resolveAction('Ds')).toBe('D')
    expect(resolveAction('P')).toBe('SP')
    expect(resolveAction('Rh')).toBe('SU')
    expect(resolveAction('Rs')).toBe('SU')
  })

  it('has a fill for every display code and one dark ink for all of them', () => {
    for (const code of ['H', 'S', 'D', 'SP', 'SU'] as const) {
      expect(ACTION_COLORS[code]).toMatch(/^#[0-9a-f]{6}$/)
    }
    expect(ACTION_INK).toBe('#10100c')
  })

  it('lists the dealer upcards in table order, ace last', () => {
    expect([...DEALER_KEYS]).toEqual(['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'])
  })

  it('formats the true count with an explicit sign', () => {
    expect(formatTC(2)).toBe('+2')
    expect(formatTC(0)).toBe('0')
    expect(formatTC(-1)).toBe('−1')
  })

  it('derives the deviation map from the engine, leaving insurance out', () => {
    // Every Illustrious 18 play except insurance ('*') lands on a chart cell.
    const plays = ILLUSTRIOUS_18.filter(d => d.playerHand !== '*')
    expect(Object.keys(DEVIATION_CELLS)).toHaveLength(plays.length)
    expect(DEVIATION_CELLS['*|A']).toBeUndefined()
  })

  it('maps the engine action names onto the chart label keys, and passes the rest through', () => {
    expect(actionLabelKey('Hit')).toBe('chart.action.H')
    expect(actionLabelKey('Stand')).toBe('chart.action.S')
    expect(actionLabelKey('Double')).toBe('chart.action.D')
    expect(actionLabelKey('Split')).toBe('chart.action.SP')
    expect(actionLabelKey('Surrender')).toBe('chart.action.SU')
    // No cell code exists for this; it must not become a missing-key string.
    expect(actionLabelKey('Insurance')).toBe('Insurance')
  })

  it('carries the play the landing page shows: 16 vs 10 stands from TC 0', () => {
    // This is the cell the showcase highlights, so it is pinned here — if the
    // engine's list changes, the landing must follow, not silently drift.
    const dev = DEVIATION_CELLS['16|10']
    expect(dev).toBeDefined()
    expect(dev.threshold).toBe(0)
    // `above` is the engine's Action, shown verbatim by the chart — not a StrategyAction code.
    expect(dev.above).toBe('Stand')
    // …and the basic-strategy cell under it is a different play, which is what
    // makes it a deviation worth showing.
    expect(resolveAction(S17_STRATEGY.hardTotals['16']['10'])).not.toBe('S')
  })

  it('keeps every Illustrious 18 badge on the S17 chart', () => {
    const tableFor = (hand: string) => (hand.includes(',') ? S17_STRATEGY.pairs : S17_STRATEGY.hardTotals)
    for (const [key, dev] of Object.entries(DEVIATION_CELLS)) {
      const [hand, dealer] = key.split('|')
      const base = resolveAction(tableFor(hand)[hand][dealer])
      expect(deviationForCell(hand, dealer, base), key).toBe(dev)
    }
  })

  it('drops the badge where the H17 cell already says the higher-count play', () => {
    // H17 doubles 11 against an ace as basic strategy; "from +1 double, below
    // that hit" on that cell told the reader two plays for one hand.
    const h17 = resolveAction(H17_STRATEGY.hardTotals['11']['A'])
    expect(h17).toBe('D')
    expect(deviationForCell('11', 'A', h17)).toBeUndefined()
    // The same cell under S17 is a hit, and keeps its index.
    expect(deviationForCell('11', 'A', resolveAction(S17_STRATEGY.hardTotals['11']['A']))?.threshold).toBe(1)
    // Every other H17 cell keeps what it had.
    expect(deviationForCell('16', '10', resolveAction(H17_STRATEGY.hardTotals['16']['10']))).toBeDefined()
    expect(deviationForCell('12', '4', resolveAction(H17_STRATEGY.hardTotals['12']['4']))?.threshold).toBe(0)
    expect(deviationForCell('17', '2', 'S')).toBeUndefined()
  })

  it.each([['S17', S17_STRATEGY], ['H17', H17_STRATEGY]] as const)('%s: a cell has a badge exactly where the table is graded by that index', (_name, table) => {
    for (const dev of ALL_DEVIATIONS.filter(d => d.isIllustrious18 && d.playerHand !== '*')) {
      const row = dev.playerHand.includes(',') ? table.pairs[dev.playerHand] : table.hardTotals[dev.playerHand]
      const cell = deviationForCell(dev.playerHand, dev.dealerUpcard, resolveAction(row[dev.dealerUpcard]))
      expect(cell !== undefined, dev.name).toBe(deviationHoldsOn(dev, table))
    }
  })

  it('has a text colour per action that is readable on the dark panel', () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    // The panel: white at 10% over the page ground.
    const panel = lum('#1f2022')
    for (const colour of Object.values(ACTION_TEXT_COLORS)) {
      expect((lum(colour) + 0.05) / (panel + 0.05), colour).toBeGreaterThanOrEqual(4.5)
    }
  })
})
