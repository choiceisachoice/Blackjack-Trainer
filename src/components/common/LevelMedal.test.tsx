import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LevelMedal } from './LevelMedal'

describe('LevelMedal', () => {
  it('strikes the level number and names its metal group', () => {
    render(<LevelMedal level={7} />)
    const medal = screen.getByTestId('level-medal')
    expect(medal.dataset.group).toBe('silver')
    expect(medal.querySelector('text')?.textContent).toBe('7')
  })

  it('crowns a royal level and leaves a gold one bare', () => {
    const { container, rerender } = render(<LevelMedal level={15} />)
    const crowns = () => container.querySelectorAll('path[d^="M-22 8"]').length
    expect(crowns()).toBe(0)
    rerender(<LevelMedal level={16} />)
    expect(crowns()).toBe(1)
  })

  it('leaves the number out when the caller draws its own', () => {
    render(<LevelMedal level={3} showNumber={false}><span>roll</span></LevelMedal>)
    expect(screen.getByTestId('level-medal').querySelector('text')).toBeNull()
    expect(screen.getByText('roll')).toBeTruthy()
  })

  it('keeps gradient ids unique when two medals share a page', () => {
    const { container } = render(<><LevelMedal level={1} /><LevelMedal level={1} /></>)
    const ids = [...container.querySelectorAll('[id]')].map(e => e.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-zA-Z0-9_-]+$/)
  })

  it('drains a locked level', () => {
    render(<LevelMedal level={20} locked />)
    expect(screen.getByTestId('level-medal').style.filter).toContain('grayscale')
  })
})
