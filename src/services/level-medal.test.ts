import { describe, it, expect } from 'vitest'
import { MEDAL_GROUPS, medalGroup, medalSpec } from './level-medal'
import { LEVELS } from './level-system'

describe('medalGroup', () => {
  it('climbs bronze, silver, gold, royal, legend in groups of five', () => {
    const groups = LEVELS.map(l => medalGroup(l.level))
    expect(groups.slice(0, 5)).toEqual(Array(5).fill('bronze'))
    expect(groups.slice(5, 10)).toEqual(Array(5).fill('silver'))
    expect(groups.slice(10, 15)).toEqual(Array(5).fill('gold'))
    expect(groups.slice(15, 20)).toEqual(Array(5).fill('royal'))
    expect(groups.slice(20, 25)).toEqual(Array(5).fill('legend'))
  })

  it('clamps levels outside the ladder', () => {
    expect(medalGroup(0)).toBe('bronze')
    expect(medalGroup(99)).toBe('legend')
  })

  it('is the level tier, so the tier ceremony and the medal change together', () => {
    for (const l of LEVELS) expect(l.tier).toBe(medalGroup(l.level))
  })
})

describe('medalSpec', () => {
  it('counts the rung inside the group as 1-5', () => {
    expect(LEVELS.map(l => medalSpec(l.level).rung)).toEqual(
      Array.from({ length: 25 }, (_, i) => (i % 5) + 1),
    )
  })

  it('only ever adds ornaments on the way up', () => {
    const flags = ['spade', 'laurel', 'crown', 'rays'] as const
    for (let l = 2; l <= 25; l++) {
      const prev = medalSpec(l - 1), cur = medalSpec(l)
      for (const f of flags) if (prev[f]) expect(cur[f], `${f} at ${l}`).toBe(true)
      if (prev.stones) expect(cur.stones).not.toBeNull()
    }
  })

  it('crowns the royal and legend groups, and only those', () => {
    expect(medalSpec(15).crown).toBe(false)
    expect(medalSpec(16).crown).toBe(true)
    expect(medalSpec(16).stones).toBe('ruby')
    expect(medalSpec(21).stones).toBe('diamond')
    expect(medalSpec(25).rays).toBe(true)
  })

  it('gives every group its own metal', () => {
    const bases = MEDAL_GROUPS.map(g => medalSpec(MEDAL_GROUPS.indexOf(g) * 5 + 1).base)
    expect(new Set(bases).size).toBe(MEDAL_GROUPS.length)
  })
})
