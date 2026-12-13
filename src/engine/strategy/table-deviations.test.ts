import { describe, expect, it } from 'vitest'
import { Action } from '../rules/types'
import { H17_STRATEGY, S17_STRATEGY } from './basic-strategy-tables'
import { ALL_DEVIATIONS, deviationHoldsOn, deviationsFor, isNoSurrenderIndex, lookupBasicAction } from './table-deviations'

describe('table-deviations', () => {
  it('uses the whole list at an S17 table', () => {
    expect(deviationsFor(S17_STRATEGY)).toEqual(ALL_DEVIATIONS)
    expect(ALL_DEVIATIONS).toHaveLength(22)
    for (const dev of ALL_DEVIATIONS) expect(deviationHoldsOn(dev, S17_STRATEGY), dev.name).toBe(true)
  })

  it('leaves out the two indices the H17 chart contradicts, and nothing else', () => {
    const kept = deviationsFor(H17_STRATEGY).map(d => d.name)
    const dropped = ALL_DEVIATIONS.map(d => d.name).filter(n => !kept.includes(n))
    expect(dropped).toEqual(['11 vs A', '15 vs A'])
    // Because the H17 chart plays those hands that way at every count already.
    expect(lookupBasicAction('11', 'A', H17_STRATEGY)).toBe(Action.Double)
    expect(lookupBasicAction('15', 'A', H17_STRATEGY)).toBe(Action.Surrender)
  })

  it('knows the stand indices that need a table without surrender', () => {
    expect(ALL_DEVIATIONS.filter(d => isNoSurrenderIndex(d, S17_STRATEGY)).map(d => d.name))
      .toEqual(['16 vs 10', '15 vs 10', '16 vs 9'])
  })
})
