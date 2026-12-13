import { describe, it, expect } from 'vitest'
import { wholeRungs, reachedLength, ROADMAP_PAD, ROADMAP_STEP, ROADMAP_FADE } from './roadmap-window'

/** The row's full width: padding, 25 rungs (the last without its gap), padding. */
const ROW = 2 * ROADMAP_PAD + 24 * ROADMAP_STEP + 92

describe('wholeRungs', () => {
  it('shows every rung that is clear of the fade when the strip is at the start', () => {
    // 44 padding + 5 rungs of 96 (last one 92 wide) + 44 fade = 564
    expect(wholeRungs(0, 564, 25)).toEqual([0, 4])
    expect(wholeRungs(0, 563, 25)).toEqual([0, 3])
  })

  it('drops a rung the left fade reaches into', () => {
    // Scrolled so that rung 6 starts exactly where the fade ends.
    const clearOf6 = 6 * ROADMAP_STEP
    expect(wholeRungs(clearOf6, 600, 25)[0]).toBe(6)
    expect(wholeRungs(clearOf6 + 1, 600, 25)[0]).toBe(7)
    expect(wholeRungs(clearOf6 - 50, 600, 25)[0]).toBe(6)
  })

  it('hides the name that lay half dissolved in the right fade', () => {
    // Measured on the awards page at 1440: strip 1138 wide, scrolled 537.
    // Rung 16's label ended at 1672 of 1675, inside the fade from 1631 on.
    expect(wholeRungs(537, 1138, 25)[1]).toBe(15)
    // The right fade starts at scrollLeft + width − 44; the last named rung ends before it.
    const [, last] = wholeRungs(537, 1138, 25)
    expect(ROADMAP_PAD + last * ROADMAP_STEP + 92).toBeLessThanOrEqual(537 + 1138 - ROADMAP_FADE)
  })

  it('keeps the first and the last name at the two ends of the scroll', () => {
    expect(wholeRungs(0, 800, 25)[0]).toBe(0)
    expect(wholeRungs(ROW - 800, 800, 25)[1]).toBe(24)
  })

  it('never runs past the ladder', () => {
    expect(wholeRungs(5000, 800, 25)[1]).toBe(24)
    expect(wholeRungs(0, 99999, 25)).toEqual([0, 24])
  })
})

describe('reachedLength', () => {
  it('ends in the middle of the current level’s rung', () => {
    expect(reachedLength(1)).toBe(ROADMAP_PAD + 46)
    expect(reachedLength(12)).toBe(ROADMAP_PAD + 11 * ROADMAP_STEP + 46)
  })

  it('grows with the level, so level 2 and level 20 do not look alike', () => {
    expect(reachedLength(20) - reachedLength(2)).toBe(18 * ROADMAP_STEP)
  })
})
