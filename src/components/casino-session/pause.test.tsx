import React from 'react'
import { render, screen, fireEvent, act, cleanup, within } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { CasinoSession } from './CasinoSession'
import { useAppStore } from '../../store/app-store'
import { useCasinoSessionTrackerStore } from '../../store/casino-session-tracker-store'
import { Shoe } from '../../engine/shoe/shoe'
import { Rank, Suit, type Card } from '../../engine/shoe/types'

/**
 * Pause holds the table, not only its clocks. It used to stop the clocks and
 * cover the felt, and the deal, the bots and the dealer went on behind it.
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

/** The player's hand first, then 9 and 8 for the dealer: every round the same. */
function stack(first: Rank, second: Rank, next: Rank) {
  const round = [c(first), c(Rank.Nine, Suit.Clubs), c(second, Suit.Spades), c(Rank.Eight, Suit.Diamonds), c(next)]
  let n = 0
  vi.spyOn(Shoe.prototype, 'deal').mockImplementation(() => round[Math.min(n++, round.length - 1)])
}

function sitDown(bots: string) {
  render(<CasinoSession />)
  fireEvent.click(within(screen.getByRole('group', { name: 'Bots at the table' })).getByRole('button', { name: bots }))
  fireEvent.click(within(screen.getByRole('group', { name: 'Session Length' })).getByRole('button', { name: 'Unlimited' }))
  fireEvent.click(screen.getByRole('button', { name: 'Just Blackjack' }))
  fireEvent.click(screen.getByTestId('start-session'))
  tick(100)
}

function deal() {
  fireEvent.click(screen.getByText('+$25'))
  fireEvent.click(screen.getByTestId('confirm-bet'))
}

const pause = () => fireEvent.click(screen.getByTestId('pause-button'))
const resume = () => act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })) })

const cardsOut = () => document.body.innerHTML.split('/cards/').length

/**
 * Pause and wait five minutes. A card already in the air lands and its total
 * appears; no card is dealt, and after that second nothing changes at all.
 */
function expectFrozen(at: string) {
  pause()
  const cards = cardsOut()
  tick(1000)
  const settled = document.body.innerHTML
  tick(5 * 60_000)
  expect(cardsOut(), `cards dealt during the pause, ${at}`).toBe(cards)
  expect(document.body.innerHTML === settled, `the table moved during the pause, ${at}`).toBe(true)
  resume()
}

describe('the pause', () => {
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

  it('holds the deal at every moment, and the deal then goes on to the player', () => {
    stack(Rank.Ten, Rank.Six, Rank.Two)
    sitDown('0')
    deal()
    for (let ms = 0; ms < 4000 && !screen.queryByTestId('action-stand'); ms += 150) {
      expectFrozen(`${ms} ms into the deal`)
      tick(150)
    }
    tick(4000)
    expect(screen.getByTestId('action-stand')).toBeInTheDocument()
  })

  it('holds the dealer after the player stood, and the hand is then settled', () => {
    stack(Rank.Ten, Rank.Six, Rank.Two)
    sitDown('0')
    deal()
    tick(8000)
    fireEvent.click(screen.getByTestId('action-stand'))
    for (let ms = 0; ms < 3000 && !screen.queryByTestId('next-hand'); ms += 150) {
      expectFrozen(`${ms} ms after standing`)
      tick(150)
    }
    tick(8000)
    expect(screen.getByTestId('next-hand')).toBeInTheDocument()
  })

  it('holds the bots', () => {
    sitDown('3')
    deal()
    for (let ms = 0; ms < 9000; ms += 450) {
      if (screen.queryByTestId('next-hand')) break
      expectFrozen(`${ms} ms with bots`)
      tick(450)
    }
  })

  it('does not stand a 21 behind the panel', () => {
    stack(Rank.Seven, Rank.Four, Rank.Ten)
    sitDown('0')
    deal()
    tick(8000)
    fireEvent.click(screen.getByTestId('action-hit'))
    tick(100)
    expectFrozen('21')
    tick(12_000)
    expect(screen.getByTestId('next-hand')).toBeInTheDocument()
  })
})
