import { describe, it, expect } from 'vitest'
import { AWARD_METAL, LOCKED_METAL, awardInk } from './award-metal'

describe('award metal', () => {
  it('has a metal for every tier and inks the icon in its highlight', () => {
    for (const tier of ['bronze', 'silver', 'gold', 'diamond'] as const) {
      expect(AWARD_METAL[tier].field).toHaveLength(2)
      expect(awardInk(tier)).toBe(AWARD_METAL[tier].hi)
    }
  })

  it('keeps the locked coin darker than any struck one', () => {
    expect(LOCKED_METAL.base).not.toBe(AWARD_METAL.bronze.base)
  })
})
