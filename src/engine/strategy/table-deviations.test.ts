import { describe, expect, it } from 'vitest'
import { Action } from '../rules/types'
import { H17_STRATEGY, S17_STRATEGY } from './basic-strategy-tables'
import { H17_INDEX } from '../counting/deviations'
import { ALL_DEVIATIONS, deviationHoldsOn, deviationNamed, deviationsFor, isNoSurrenderIndex, lookupBasicAction } from './table-deviations'

describe('table-deviations', () => {
  it('uses the whole list at an S17 table', () => {
    expect(deviationsFor(S17_STRATEGY)).toEqual(ALL_DEVIATIONS)
    expect(ALL_DEVIATIONS).toHaveLength(22)
    for (const dev of ALL_DEVIATIONS) expect(deviationHoldsOn(dev, S17_STRATEGY), dev.name).toBe(true)
  })

  it('uses the same 22 hands at an H17 table, with four indices of its own', () => {
    const h17 = deviationsFor(H17_STRATEGY)
    expect(h17.map(d => d.name)).toEqual(ALL_DEVIATIONS.map(d => d.name))
    for (const dev of h17) expect(deviationHoldsOn(dev, H17_STRATEGY), dev.name).toBe(true)
    const changed = h17.filter((d, i) => d.trueCountThreshold !== ALL_DEVIATIONS[i].trueCountThreshold)
    expect(Object.fromEntries(changed.map(d => [d.name, d.trueCountThreshold])))
      .toEqual({ '10 vs A': 3, '11 vs A': -1, '12 vs 6': -3, '15 vs A': -1 })
    // Every name in the override is a real deviation; a typo would be silent.
    expect(changed).toHaveLength(Object.keys(H17_INDEX).length)
    // The plays themselves are the same under both rules.
    h17.forEach((d, i) => expect([d.actionAbove, d.actionBelow]).toEqual([ALL_DEVIATIONS[i].actionAbove, ALL_DEVIATIONS[i].actionBelow]))
  })

  it('would not accept the S17 index for the two hands the H17 chart already plays', () => {
    expect(ALL_DEVIATIONS.filter(d => !deviationHoldsOn(d, H17_STRATEGY)).map(d => d.name)).toEqual(['11 vs A', '15 vs A'])
    expect(lookupBasicAction('11', 'A', H17_STRATEGY)).toBe(Action.Double)
    expect(lookupBasicAction('15', 'A', H17_STRATEGY)).toBe(Action.Surrender)
  })

  it('finds a deviation by name with the index of the table', () => {
    expect(deviationNamed('12 vs 6', false)?.trueCountThreshold).toBe(-1)
    expect(deviationNamed('12 vs 6', true)?.trueCountThreshold).toBe(-3)
    expect(deviationNamed('nope', true)).toBeUndefined()
  })

  it('knows the stand indices that need a table without surrender', () => {
    expect(ALL_DEVIATIONS.filter(d => isNoSurrenderIndex(d, S17_STRATEGY)).map(d => d.name))
      .toEqual(['16 vs 10', '15 vs 10', '16 vs 9'])
  })
})
