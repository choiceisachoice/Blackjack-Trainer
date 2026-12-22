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
    expect(screen.getByTestId('tc-decks-error')).toHaveTextContent(/at least 0\.25/)
    expect(screen.getByTestId('tc-decks')).toHaveAttribute('aria-invalid', 'true')
    type('tc-decks', '-2')
    expect(screen.getByTestId('tc-decks-error')).toBeInTheDocument()
    type('tc-running-count', '')
    expect(screen.getByTestId('tc-prompt')).toBeInTheDocument()
  })

  it('says in the answer panel what is wrong, not "enter a running count" when one is there', () => {
    renderCalc()
    type('tc-running-count', '7')
    type('tc-decks', '0')
    expect(screen.getByTestId('tc-prompt')).toHaveTextContent(/^Decks remaining: at least 0\.25/)
    // Under the field it is an alert; in the live panel it is not announced a second time.
    expect(screen.getByTestId('tc-prompt')).toHaveAttribute('aria-live', 'off')
    type('tc-running-count', '500')
    expect(screen.getByTestId('tc-prompt')).toHaveTextContent(/between −200 and \+200/)
    type('tc-running-count', '')
    expect(screen.getByTestId('tc-prompt')).toHaveTextContent('Enter a running count to see the true count.')
    // A count that is typed but cannot be read is not asked for again.
    type('tc-running-count', '1.5.2')
    expect(screen.getByTestId('tc-prompt')).toHaveTextContent(/^Enter the running count: a number between −200 and \+200/)
    fireEvent.click(screen.getByRole('button', { name: 'Cards dealt' }))
    type('tc-running-count', '7')
    type('tc-seen', '400')
    expect(screen.getByTestId('tc-prompt')).toHaveTextContent('Cards dealt: a whole number from 0 to 299.')
  })

  it('calls +1 to +1.5 about even, above an edge that is not the house’s', () => {
    renderCalc()
    type('tc-running-count', '3')
    type('tc-decks', '2')
    expect(screen.getByTestId('tc-value')).toHaveTextContent('+1.5')
    expect(screen.getByTestId('tc-meaning')).toHaveTextContent(/About even/)
    expect(screen.getByTestId('tc-meaning')).not.toHaveTextContent(/house/)
    expect(screen.getByTestId('tc-edge')).toHaveTextContent('about +0.3 %')
    expect(screen.getByTestId('tc-bet')).toHaveTextContent('1 × the minimum')
  })

  it('refuses a sliver of a deck and prints no edge for a count no shoe reaches', () => {
    renderCalc()
    type('tc-running-count', '7')
    type('tc-decks', '0.001')
    expect(screen.getByTestId('tc-result')).toHaveAttribute('data-ok', 'false')
    type('tc-running-count', '-200')
    type('tc-decks', '0.25')
    // One way of writing the number, in the sum and in the big figure.
    expect(screen.getByTestId('tc-value')).toHaveTextContent('−800')
    expect(screen.getByTestId('tc-formula')).toHaveTextContent('−200 ÷ 0.25 = −800 → −800')
    expect(screen.queryByTestId('tc-edge')).not.toBeInTheDocument()
    type('tc-running-count', '200')
    type('tc-decks', '0.25')
    expect(screen.getByTestId('tc-value')).toHaveTextContent('+800')
    // The + stepper of the cards mode stops a quarter deck before the end of the shoe.
    fireEvent.click(screen.getByRole('button', { name: 'Cards dealt' }))
    type('tc-seen', '299')
    fireEvent.click(screen.getByRole('button', { name: 'More: Cards dealt since the shuffle' }))
    expect(screen.getByTestId('tc-seen')).toHaveValue('299')
    expect(screen.getByTestId('tc-result')).toHaveAttribute('data-ok', 'true')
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
    expect(screen.getByTestId('tc-seen-error')).toHaveTextContent('0 to 299')
    fireEvent.click(screen.getByRole('button', { name: '8' }))
    expect(screen.getByTestId('tc-result')).toHaveAttribute('data-ok', 'true')
  })

  it('links to the chapter that explains the ramp', () => {
    renderCalc()
    expect(screen.getByTestId('tc-to-bet-spread')).toHaveAttribute('href', '/learn/bet-spread')
  })
})
