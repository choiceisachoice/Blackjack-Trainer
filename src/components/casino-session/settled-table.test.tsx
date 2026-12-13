import React from 'react'
import { render, screen, fireEvent, act, cleanup, within } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { CasinoSession } from './CasinoSession'
import { useAppStore } from '../../store/app-store'
import { useCasinoSessionTrackerStore } from '../../store/casino-session-tracker-store'
import { Shoe } from '../../engine/shoe/shoe'
import { Rank, Suit, type Card } from '../../engine/shoe/types'

/**
 * The table from the bet to the review, as the player sees the money
 * (audit, 12 Dec 2026): the bar must not call an open bet a loss, the settled
 * felt must stay settled while the hand is reviewed, a split must say which
 * hand won, and a review of several boxes must name them as the felt does.
 */
vi.mock('framer-motion', () => {
  const strip = (props: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(props).filter(([k]) => k.startsWith('data-') || ['className', 'style', 'onClick', 'id', 'role'].includes(k)))
  return {
    motion: new Proxy({}, {
      get: (_t, tag: string) => ({ children, ...p }: React.PropsWithChildren<Record<string, unknown>>) =>
        React.createElement(tag, strip(p), children),
    }),
    AnimatePresence: ({ children }: React.PropsWithChildren) => <>{children}</>,
    MotionConfig: ({ children }: React.PropsWithChildren) => <>{children}</>,
    LayoutGroup: ({ children }: React.PropsWithChildren) => <>{children}</>,
    useReducedMotion: () => false,
    useAnimationControls: () => ({ set: () => {}, start: () => {} }),
  }
})
vi.mock('../../services/casino-ambient', () => ({
  casinoAmbient: { start: vi.fn(), stop: vi.fn(), playing: false, volume: 0.15 },
}))
vi.mock('../table/ShoeProgress', () => ({ ShoeHousing: () => <div />, DiscardTray: () => <div /> }))
vi.mock('../../services/sound-engine', () => ({
  soundEngine: new Proxy({ enabled: false, volume: 0 }, { get: (t, k) => (k in t ? t[k as keyof typeof t] : () => {}) }),
}))
vi.mock('../../store/level-store', () => ({
  useLevelStore: { getState: () => ({ addSessionXP: vi.fn(), addChallengeXP: vi.fn(), addAchievementXP: vi.fn(), addAchievementsXP: vi.fn() }) },
}))

const c = (rank: Rank, suit: Suit = Suit.Hearts): Card => ({ rank, suit })
const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

/** The shoe deals exactly these, in order, then repeats. */
function stack(cards: Card[]) {
  let n = 0
  vi.spyOn(Shoe.prototype, 'deal').mockImplementation(() => cards[n++ % cards.length])
}

const openSeats = () => [...document.querySelectorAll<HTMLElement>('[data-testid^="seat-open-"]')]

/** Sit down alone at a table with the review after every hand; `style` picks the play style's button. */
function sitDown({ hands = 1, style = 'Just Blackjack' }: { hands?: number; style?: string } = {}) {
  render(<CasinoSession />)
  fireEvent.click(within(screen.getByRole('group', { name: 'Bots at the table' })).getByRole('button', { name: '0' }))
  fireEvent.click(within(screen.getByRole('group', { name: 'Session Length' })).getByRole('button', { name: 'Unlimited' }))
  fireEvent.click(screen.getByRole('button', { name: style }))
  if (hands > 1) fireEvent.click(screen.getByTestId('toggle-multi-hand'))
  fireEvent.click(screen.getByTestId('start-session'))
  tick(100)
  for (let i = 1; i < hands; i++) fireEvent.click(openSeats()[0])
  fireEvent.click(screen.getByText('+$25'))
}

const net = () => screen.getByTestId('hud-session-net')
const netFigure = () => net().querySelector('span')!

describe('the table from the bet to the review', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useAppStore.getState().setMode('casinoSession')
    useAppStore.setState({ dealingSpeed: 'normal' })
    useCasinoSessionTrackerStore.setState({ sessions: [], startingBankroll: 0 })
  })
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('does not book an open bet, a double or a split as a session loss', () => {
    // 5,6 against a 9: doubled, a ten makes 21; the dealer has 9,8.
    stack([c(Rank.Five), c(Rank.Nine, Suit.Clubs), c(Rank.Six), c(Rank.Eight, Suit.Diamonds), c(Rank.Ten, Suit.Spades)])
    sitDown()
    expect(net()).toHaveTextContent('$0')
    fireEvent.click(screen.getByTestId('confirm-bet'))
    tick(10_000)
    // The bet is on the felt, not lost: the bankroll is $25 down, the session is not.
    expect(screen.getByTestId('hud-bankroll')).toHaveTextContent('$4,975')
    expect(net()).toHaveTextContent('$0')
    expect(netFigure().className).toContain('text-success')
    expect(screen.getByTestId('hud-bankroll').className).toContain('text-success')

    fireEvent.click(screen.getByTestId('action-double'))
    tick(300)
    expect(screen.getByTestId('hud-bankroll')).toHaveTextContent('$4,950')
    expect(net()).toHaveTextContent('$0')

    tick(10_000)
    // Settled: 21 beats 17 on a doubled $25.
    expect(net()).toHaveTextContent('$50')
    expect(screen.getByTestId('hud-bankroll')).toHaveTextContent('$5,050')
  })

  it('shows a lost hand as lost in the bar once it is settled', () => {
    // 10,6 stood on against 10,7.
    stack([c(Rank.Ten), c(Rank.Ten, Suit.Clubs), c(Rank.Six), c(Rank.Seven, Suit.Diamonds)])
    sitDown()
    fireEvent.click(screen.getByTestId('confirm-bet'))
    tick(10_000)
    fireEvent.click(screen.getByTestId('action-stand'))
    tick(10_000)
    expect(net()).toHaveTextContent('−$25')
    expect(netFigure().className).toContain('text-error')
  })

  it('keeps the felt as it was settled while the hand is reviewed', () => {
    stack([c(Rank.Ten), c(Rank.Ten, Suit.Clubs), c(Rank.Six), c(Rank.Seven, Suit.Diamonds)])
    sitDown()
    fireEvent.click(screen.getByTestId('confirm-bet'))
    tick(10_000)
    fireEvent.click(screen.getByTestId('action-stand'))
    tick(10_000)
    expect(screen.getByTestId('bet-stack')).toHaveAttribute('data-outcome', 'loss')

    fireEvent.click(screen.getByTestId('next-hand'))
    tick(500)
    // The review is up, and the dealer still has the chips.
    expect(screen.getByTestId('hand-review')).toBeInTheDocument()
    expect(screen.getByTestId('bet-stack')).toHaveAttribute('data-outcome', 'loss')
    expect(screen.getByTestId('human-settlement')).toHaveTextContent('Loss −$25')

    fireEvent.click(screen.getAllByTestId('next-hand')[0])
    tick(500)
    // The next bet: the last round is off the felt.
    expect(screen.getByTestId('betting-controls')).toBeInTheDocument()
    expect(screen.queryByTestId('human-settlement')).toBeNull()
    expect(screen.getByTestId('bet-stack')).not.toHaveAttribute('data-outcome')
  })

  it('says for each hand of a split how it ended', () => {
    // 8,8 against a 7: split; 8+10 = 18 and 8+6 = 14, both stood on; dealer 7,10 = 17.
    stack([
      c(Rank.Eight), c(Rank.Seven, Suit.Clubs), c(Rank.Eight, Suit.Spades), c(Rank.Ten, Suit.Diamonds),
      c(Rank.Ten, Suit.Spades), c(Rank.Six, Suit.Clubs),
    ])
    sitDown()
    fireEvent.click(screen.getByTestId('confirm-bet'))
    tick(10_000)
    fireEvent.click(screen.getByTestId('action-split'))
    tick(3000)
    fireEvent.click(screen.getByTestId('action-stand'))
    tick(3000)
    fireEvent.click(screen.getByTestId('action-stand'))
    tick(10_000)

    // 18 wins (the plate), 14 loses (the word); the box is even.
    const hands = screen.getAllByTestId('split-hand')
    expect(within(hands[0]).getByTestId('hand-banner')).toHaveAttribute('data-moment', 'win')
    expect(within(hands[1]).getByTestId('split-hand-result')).toHaveAttribute('data-result', 'loss')
    expect(screen.getByTestId('human-settlement')).toHaveTextContent('Push $0')
    expect(net()).toHaveTextContent('$0')
  })

  it('names the player once across several boxes, and numbers the boxes for the whole round', () => {
    stack([
      c(Rank.Ten), c(Rank.Ten, Suit.Spades), c(Rank.Nine, Suit.Clubs),
      c(Rank.Six), c(Rank.Six, Suit.Spades), c(Rank.Eight, Suit.Diamonds),
    ])
    sitDown({ hands: 2 })
    expect(screen.getAllByText(/★/)).toHaveLength(1)
    fireEvent.click(screen.getByTestId('confirm-bet'))
    tick(10_000)
    expect(screen.getAllByTestId('human-seat')).toHaveLength(2)
    expect(screen.getAllByText(/★/)).toHaveLength(1)
    expect(screen.getAllByTestId('hand-number').map(e => e.textContent)).toEqual(['Hand 1', 'Hand 2'])
  })
})
