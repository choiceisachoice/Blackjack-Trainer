import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { DeckChoices } from './DeckChoices'

const OPTIONS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6]

describe('DeckChoices', () => {
  it('offers every option in order and answers with the one tapped', () => {
    const onAnswer = vi.fn()
    render(<DeckChoices options={OPTIONS} onAnswer={onAnswer} answered={null} />)
    const buttons = screen.getAllByRole('button')
    expect(buttons.map(b => b.textContent)).toEqual(['0.5', '1', '1.5', '2', '2.5', '3', '3.5', '4', '4.5', '5', '5.5', '6'])
    fireEvent.click(screen.getByTestId('deck-3.5'))
    expect(onAnswer).toHaveBeenCalledWith(3.5)
  })

  it('shows where the keyboard is while the question is open, and not once answered', () => {
    const { rerender } = render(<DeckChoices options={OPTIONS} onAnswer={() => {}} answered={null} highlighted={3.5} />)
    expect(screen.getByTestId('deck-3.5')).toHaveAttribute('data-highlighted', 'true')
    expect(screen.getByTestId('deck-3')).not.toHaveAttribute('data-highlighted')
    rerender(<DeckChoices options={OPTIONS} onAnswer={() => {}} answered={{ guess: 3.5, actual: 3.4 }} highlighted={3.5} />)
    expect(screen.getByTestId('deck-3.5')).not.toHaveAttribute('data-highlighted')
  })

  it('gives sixteen answers a row of eight between six to a row and one row', () => {
    const sixteen = Array.from({ length: 16 }, (_, i) => (i + 1) / 2)
    const { rerender } = render(<DeckChoices options={sixteen} onAnswer={() => {}} answered={null} />)
    expect(screen.getByTestId('deck-choices').className).toContain('@lg:grid-cols-8')
    expect(screen.getByTestId('deck-choices').className).toContain('@[46rem]:grid-cols-[repeat(var(--n),minmax(0,1fr))]')
    rerender(<DeckChoices options={OPTIONS} onAnswer={() => {}} answered={null} />)
    expect(screen.getByTestId('deck-choices').className).not.toContain('grid-cols-8')
  })

  it('takes no more answers once answered', () => {
    const onAnswer = vi.fn()
    render(<DeckChoices options={OPTIONS} onAnswer={onAnswer} answered={{ guess: 2.5, actual: 3.6 }} />)
    fireEvent.click(screen.getByTestId('deck-4'))
    expect(onAnswer).not.toHaveBeenCalled()
    expect(screen.getByTestId('deck-4')).toBeDisabled()
  })

  it('marks the choice and every value that would have counted', () => {
    render(<DeckChoices options={OPTIONS} onAnswer={() => {}} answered={{ guess: 2.5, actual: 3.6 }} />)
    expect(screen.getByTestId('deck-2.5')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('deck-2.5').className).toMatch(/text-error/)
    // 3.5 and 4 lie within half a deck of 3.6; 3 does not.
    expect(screen.getByTestId('deck-3.5').className).toMatch(/border-success/)
    expect(screen.getByTestId('deck-4').className).toMatch(/border-success/)
    expect(screen.getByTestId('deck-3').className).not.toMatch(/success/)
  })

  it('marks a right choice green', () => {
    render(<DeckChoices options={OPTIONS} onAnswer={() => {}} answered={{ guess: 3.5, actual: 3.6 }} />)
    expect(screen.getByTestId('deck-3.5').className).toMatch(/text-success/)
  })
})
