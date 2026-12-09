import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AwardMedal } from './AwardMedal'

describe('AwardMedal', () => {
  it('draws the tier and whether it is won', () => {
    render(<AwardMedal icon="🔥" tier="gold" />)
    const m = screen.getByTestId('award-medal')
    expect(m.dataset.tier).toBe('gold')
    expect(m.dataset.unlocked).toBe('true')
    expect(m.getAttribute('aria-hidden')).toBe('true')
  })

  it('strikes a line icon, never the emoji', () => {
    render(<AwardMedal icon="🔥" tier="bronze" />)
    expect(screen.getByTestId('award-medal').textContent).not.toContain('🔥')
    expect(screen.getByTestId('award-medal').querySelectorAll('svg').length).toBe(2)
  })

  it('marks a locked award', () => {
    render(<AwardMedal icon="🎯" tier="diamond" unlocked={false} />)
    expect(screen.getByTestId('award-medal').dataset.unlocked).toBe('false')
  })

  it('keeps gradient ids unique across medals', () => {
    const { container } = render(<><AwardMedal icon="🔥" tier="gold" /><AwardMedal icon="🔥" tier="gold" /></>)
    const ids = [...container.querySelectorAll('[id]')].map(e => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
