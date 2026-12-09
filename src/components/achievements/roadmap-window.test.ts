import { describe, it, expect } from 'vitest'
import { wholeRungs, ROADMAP_PAD, ROADMAP_STEP } from './roadmap-window'

describe('wholeRungs', () => {
  it('shows every rung that fits when the strip is at the start', () => {
    // 44 padding + 5 rungs of 96 (last one 92 wide) = 520
    expect(wholeRungs(0, 520, 25)).toEqual([0, 4])
    expect(wholeRungs(0, 519, 25)).toEqual([0, 3])
  })

  it('drops a rung the left edge cuts through', () => {
    const atRung6 = ROADMAP_PAD + 6 * ROADMAP_STEP
    expect(wholeRungs(atRung6, 600, 25)[0]).toBe(6)
    expect(wholeRungs(atRung6 + 1, 600, 25)[0]).toBe(7)
    expect(wholeRungs(atRung6 - 50, 600, 25)[0]).toBe(6)
  })

  it('never runs past the ladder', () => {
    expect(wholeRungs(5000, 800, 25)[1]).toBe(24)
    expect(wholeRungs(0, 99999, 25)).toEqual([0, 24])
  })
})
