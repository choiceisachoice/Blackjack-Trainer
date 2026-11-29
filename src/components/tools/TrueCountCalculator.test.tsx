import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { TrueCountCalculator } from './TrueCountCalculator'

afterEach(cleanup)

const renderCalc = () => render(<MemoryRouter><TrueCountCalculator header={<h1>True Count Calculator</h1>} /></MemoryRouter>)
const type = (testId: string, value: string) => fireEvent.change(screen.getByTestId(testId), { target: { value } })

describe('TrueCountCalculator', () => {
  it('opens on a worked example, so the first screen already has an answer', () => {
    renderCalc()
    expect(screen.getByTestId('tc-value')).toHaveTextContent('+2')
    expect(screen.getByTestId('tc-formula')).toHaveTextContent('6 ÷ 3 = 2 → +2')
    expect(screen.getByTestId('tc-bet')).toHaveTextContent('2 × the minimum')
    expect(screen.getByTestId('tc-ladder').querySelector('[data-active]')).toHaveTextContent('+2')
  })

  it('divides as the numbers change and rounds to the nearest half', () => {
    renderCalc()
    type('tc-running-count', '7')
    expect(screen.getByTestId('tc-value')).toHaveTextContent('+2.5')
    expect(screen.getByTestId('tc-formula')).toHaveTextContent('7 ÷ 3 = 2.33 → +2.5')
    // +2.5 bets like +2: the ramp floors.
    expect(screen.getByTestId('tc-bet')).toHaveTextContent('2 × the minimum')
    type('tc-running-count', '−4')
    type('tc-decks', '2')
    expect(screen.getByTestId('tc-value')).toHaveTextContent('−2')
    expect(screen.getByTestId('tc-meaning')).toHaveTextContent(/house still has the edge/)
  })

  it('reads a German decimal comma', () => {
    renderCalc()
    type('tc-decks', '1,5')
    expect(screen.getByTestId('tc-value')).toHaveTextContent('+4')
    expect(screen.getByTestId('tc-bet')).toHaveTextContent('8 × the minimum')
  })

  it('steps with − and +', () => {
    renderCalc()
    fireEvent.click(screen.getByRole('button', { name: 'More: Running count' }))
    expect(screen.getByTestId('tc-running-count')).toHaveValue('7')
    fireEvent.click(screen.getByRole('button', { name: 'Less: Decks remaining' }))
    expect(screen.getByTestId('tc-decks')).toHaveValue('2.5')
  })

  it('refuses no decks or negative decks instead of dividing by zero', () => {
    renderCalc()
    type('tc-decks', '0')
    expect(screen.getByTestId('tc-result')).toHaveAttribute('data-ok', 'false')
    expect(screen.getByTestId('tc-decks-error')).toHaveTextContent(/more than 0/)
    expect(screen.getByTestId('tc-decks')).toHaveAttribute('aria-invalid', 'true')
    type('tc-decks', '-2')
    expect(screen.getByTestId('tc-decks-error')).toBeInTheDocument()
    type('tc-running-count', '')
    expect(screen.getByTestId('tc-prompt')).toBeInTheDocument()
  })

  it('works from cards dealt in a shoe of N decks', () => {
    renderCalc()
    fireEvent.click(screen.getByRole('button', { name: 'Cards dealt' }))
    // The example: six decks, 156 cards dealt, three left.
    expect(screen.getByText('That leaves 3 decks.')).toBeInTheDocument()
    expect(screen.getByTestId('tc-value')).toHaveTextContent('+2')
    type('tc-seen', '208')
    expect(screen.getByTestId('tc-value')).toHaveTextContent('+3')
    type('tc-seen', '312')
    expect(screen.getByTestId('tc-seen-error')).toHaveTextContent('0 to 311')
    fireEvent.click(screen.getByRole('button', { name: '8' }))
    expect(screen.getByTestId('tc-result')).toHaveAttribute('data-ok', 'true')
  })

  it('links to the chapter that explains the ramp', () => {
    renderCalc()
    expect(screen.getByTestId('tc-to-bet-spread')).toHaveAttribute('href', '/learn/bet-spread')
  })
})
