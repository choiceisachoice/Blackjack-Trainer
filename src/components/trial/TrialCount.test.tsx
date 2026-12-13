import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { TrialCount } from './TrialCount'
import type { SettledHand } from './trial-verdict'
import { Rank, Suit, type Card } from '../../engine/shoe/types'
import type { PlayerHandRecord } from '../../engine/casino-session/types'

const c = (rank: Rank, suit: Suit = Suit.Spades): Card => ({ rank, suit })

/** A settled hand: the player's cards and the dealer's, nothing else read. */
function hand(player: Card[], dealer: Card[]): SettledHand {
  return { record: { dealerFinalCards: dealer } as PlayerHandRecord, hands: [player] }
}

/** Twelve low cards and nothing else: +12 over 300 cards left, a true count of +2. */
const HIGH_COUNT = [
  hand([c(Rank.Two), c(Rank.Three), c(Rank.Four)], [c(Rank.Five), c(Rank.Six), c(Rank.Two)]),
  hand([c(Rank.Three), c(Rank.Four), c(Rank.Five)], [c(Rank.Six), c(Rank.Two), c(Rank.Three)]),
]

const show = (round: SettledHand[], onDone = vi.fn()) => {
  render(<TrialCount round={round} numDecks={6} onDone={onDone} />)
  return onDone
}

afterEach(cleanup)

describe('TrialCount — the question', () => {
  it('asks for the running count, with the Hi-Lo values beside it, and a way out', () => {
    show(HIGH_COUNT)
    expect(screen.getByTestId('try-count-ask')).toHaveTextContent('What’s the running count now?')
    expect(screen.getByTestId('try-count-ask')).toHaveTextContent('2–6 · +1')
    expect(screen.getByTestId('try-count-input')).toHaveValue('0')
    expect(screen.getByTestId('try-count-skip')).toBeInTheDocument()
  })

  it('steps the answer up and down, signed', () => {
    show(HIGH_COUNT)
    fireEvent.click(screen.getByTestId('try-count-more'))
    fireEvent.click(screen.getByTestId('try-count-more'))
    expect(screen.getByTestId('try-count-input')).toHaveValue('+2')
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByTestId('try-count-less'))
    expect(screen.getByTestId('try-count-input')).toHaveValue('−1')
  })

  it('does not take what is not a number', () => {
    show(HIGH_COUNT)
    fireEvent.change(screen.getByTestId('try-count-input'), { target: { value: 'lots' } })
    expect(screen.getByTestId('try-count-submit')).toBeDisabled()
    fireEvent.submit(screen.getByTestId('try-count-ask'))
    expect(screen.queryByTestId('try-count-reveal')).not.toBeInTheDocument()
  })
})

describe('TrialCount — the answer', () => {
  it('shows the count, how it is made up, the true count and the counter’s raise', () => {
    show(HIGH_COUNT)
    fireEvent.change(screen.getByTestId('try-count-input'), { target: { value: '10' } })
    fireEvent.click(screen.getByTestId('try-count-submit'))
    expect(screen.getByTestId('try-count-rc')).toHaveTextContent('+12')
    expect(screen.getByTestId('try-count-reveal')).toHaveTextContent('Running count of all 12 cards')
    expect(screen.getByTestId('try-count-breakdown')).toHaveTextContent('12 × +1 · 0 × 0 · 0 × −1')
    expect(screen.getByTestId('try-count-answer')).toHaveTextContent('You said +10.')
    expect(screen.getByTestId('try-count-tc')).toHaveTextContent('True count: +12 ÷ 5.8 decks left ≈ +2')
    expect(screen.getByTestId('try-count-advice')).toHaveTextContent('At +2 the cards left favour you: a counter raises the bet to 2 units.')
  })

  it('marks an exact answer', () => {
    show(HIGH_COUNT)
    fireEvent.change(screen.getByTestId('try-count-input'), { target: { value: '+12' } })
    fireEvent.click(screen.getByTestId('try-count-submit'))
    expect(screen.getByTestId('try-count-answer')).toHaveTextContent('You said +12 — spot on.')
  })

  it('answers a skip without a verdict, and moves on to the summary', () => {
    const onDone = show([hand([c(Rank.King), c(Rank.Nine)], [c(Rank.Ace), c(Rank.Seven)])])
    fireEvent.click(screen.getByTestId('try-count-skip'))
    expect(screen.getByTestId('try-count-rc')).toHaveTextContent('−2')
    expect(screen.getByTestId('try-count-answer')).toHaveTextContent('No answer')
    expect(screen.getByTestId('try-count-advice')).toHaveTextContent('At −0.5 the cards left favour the house: a counter bets the minimum.')
    fireEvent.click(screen.getByTestId('try-count-done'))
    expect(onDone).toHaveBeenCalledTimes(1)
  })
})

describe('TrialCount — what the field takes', () => {
  it('keeps a sign and three digits, so nothing unreadable can sit in it', () => {
    show(HIGH_COUNT)
    const input = screen.getByTestId('try-count-input')
    fireEvent.change(input, { target: { value: 'abc' } })
    expect(input).toHaveValue('')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    fireEvent.change(input, { target: { value: '1.5' } })
    expect(input).toHaveValue('1')
    fireEvent.change(input, { target: { value: '1234' } })
    expect(input).toHaveValue('123')
    fireEvent.change(input, { target: { value: '-4' } })
    expect(input).toHaveValue('−4')
    expect(input).toHaveAttribute('aria-invalid', 'false')
    expect(screen.getByTestId('try-count-submit')).toBeEnabled()
  })
})

describe('TrialCount — with the keyboard alone', () => {
  const pointer = (fine: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({
    matches: fine, media: query, addEventListener: () => {}, removeEventListener: () => {},
  }))
  afterEach(() => { vi.unstubAllGlobals() })

  it('puts the focus in the field with a mouse and keyboard, and on the way on after the answer', () => {
    pointer(true)
    show(HIGH_COUNT)
    expect(screen.getByTestId('try-count-input')).toHaveFocus()
    fireEvent.change(screen.getByTestId('try-count-input'), { target: { value: '12' } })
    fireEvent.submit(screen.getByTestId('try-count-ask'))
    expect(screen.getByTestId('try-count-done')).toHaveFocus()
  })

  it('opens no on-screen keyboard on a touch screen', () => {
    pointer(false)
    show(HIGH_COUNT)
    expect(screen.getByTestId('try-count-input')).not.toHaveFocus()
    fireEvent.click(screen.getByTestId('try-count-skip'))
    expect(screen.getByTestId('try-count-done')).toHaveFocus()
  })

  it('does not let a held Enter answer the question or skip the count', () => {
    pointer(true)
    show(HIGH_COUNT)
    // fireEvent returns false when the default (submit, click) was prevented.
    expect(fireEvent.keyDown(screen.getByTestId('try-count-input'), { key: 'Enter', repeat: true })).toBe(false)
    expect(fireEvent.keyDown(screen.getByTestId('try-count-input'), { key: 'Enter' })).toBe(true)
    fireEvent.submit(screen.getByTestId('try-count-ask'))
    expect(fireEvent.keyDown(screen.getByTestId('try-count-done'), { key: 'Enter', repeat: true })).toBe(false)
    expect(fireEvent.keyDown(screen.getByTestId('try-count-done'), { key: 'Enter' })).toBe(true)
  })
})
