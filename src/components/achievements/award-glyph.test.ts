import { describe, it, expect } from 'vitest'
import { Award, Flame, Timer } from 'lucide-react'
import { awardGlyph, hasAwardGlyph } from './award-glyph'
import { ALL_ACHIEVEMENTS } from '../../services/achievements/achievement-list'

describe('awardGlyph', () => {
  it('gives every award in the catalogue its own icon, none the fallback', () => {
    const missing = ALL_ACHIEVEMENTS.filter(a => !hasAwardGlyph(a.icon)).map(a => `${a.id} ${a.icon}`)
    expect(missing).toEqual([])
  })

  it('ignores the emoji variation selector', () => {
    expect(awardGlyph('⏱️')).toBe(Timer)
    expect(awardGlyph('⏱')).toBe(Timer)
  })

  it('maps known emoji and falls back to a ribbon for unknown ones', () => {
    expect(awardGlyph('🔥')).toBe(Flame)
    expect(awardGlyph('🦄')).toBe(Award)
  })
})
