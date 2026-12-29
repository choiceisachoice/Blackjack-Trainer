import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { DealerView } from './DealerView'
import { CARD_FLIGHT_MS } from './useLandedCount'
import { dealerRoom, shoeMouth } from './deal-origin'
import { DEALER_CARD } from './helpers'
import { Rank, Suit, type Card } from '../../engine/shoe/types'

const c = (rank: Rank, suit: Suit = Suit.Spades): Card => ({ rank, suit })
const banner = () => screen.queryByTestId('hand-banner')?.getAttribute('data-moment') ?? null

afterEach(() => { vi.useRealTimers() })

describe('the dealer hand', () => {
  it('shows the upcard alone until the hole card is turned', () => {
    render(<DealerView dealerCards={[c(Rank.Six), c(Rank.Ten)]} dealerHoleRevealed={false} />)
    expect(screen.getByTestId('dealer-total')).toHaveTextContent('6')
    expect(banner()).toBeNull()
  })

  it('says a bust on the cards, as a seat does', () => {
    render(<DealerView dealerCards={[c(Rank.Six), c(Rank.Ten), c(Rank.King)]} dealerHoleRevealed />)
    expect(screen.getByTestId('dealer-total')).toHaveTextContent('26')
    expect(banner()).toBe('bust')
  })

  it('says a blackjack once the hole card shows, and not before', () => {
    const cards = [c(Rank.Ace), c(Rank.King)]
    const { rerender } = render(<DealerView dealerCards={cards} dealerHoleRevealed={false} />)
    expect(banner()).toBeNull()
    vi.useFakeTimers()
    rerender(<DealerView dealerCards={cards} dealerHoleRevealed />)
    // Not while the card is still turning.
    expect(banner()).toBeNull()
    act(() => { vi.advanceTimersByTime(300) })
    expect(banner()).toBe('blackjack')
  })

  it('counts the hole card once it shows its face, not while it is still turning', () => {
    const cards = [c(Rank.Six), c(Rank.Ten)]
    const { rerender } = render(<DealerView dealerCards={cards} dealerHoleRevealed={false} />)
    vi.useFakeTimers()
    rerender(<DealerView dealerCards={cards} dealerHoleRevealed />)
    expect(screen.getByTestId('dealer-total')).toHaveTextContent(/^6$/)
    act(() => { vi.advanceTimersByTime(300) })
    expect(screen.getByTestId('dealer-total')).toHaveTextContent(/^16$/)
  })

  it('a three-card 21 is not a blackjack', () => {
    render(<DealerView dealerCards={[c(Rank.Six), c(Rank.Five), c(Rank.King)]} dealerHoleRevealed />)
    expect(banner()).toBeNull()
  })

  it('keeps the total of the cards that are down while a drawn card is in the air', () => {
    vi.useFakeTimers()
    const two = [c(Rank.Six), c(Rank.Ten)]
    const { rerender } = render(<DealerView dealerCards={two} dealerHoleRevealed />)
    rerender(<DealerView dealerCards={[...two, c(Rank.King)]} dealerHoleRevealed />)
    expect(screen.getByTestId('dealer-total')).toHaveTextContent('16')
    expect(banner()).toBeNull()
    act(() => { vi.advanceTimersByTime(CARD_FLIGHT_MS) })
    expect(screen.getByTestId('dealer-total')).toHaveTextContent('26')
    expect(banner()).toBe('bust')
  })

  describe('beside the shoe', () => {
    const hand = (n: number) => Array.from({ length: n }, () => c(Rank.Two))
    const lefts = () => screen.getAllByTestId('dealer-card-place').map(el => parseFloat(el.style.left))
    // An upright table: 560 wide, the shoe at 0.55.
    const room = dealerRoom(560, shoeMouth(560, 0.55))

    it.each([4, 5, 6])('closes a hand of %i cards up so that it ends before the shoe', n => {
      render(<DealerView dealerCards={hand(n)} dealerHoleRevealed room={room} />)
      expect(Math.max(...lefts()) + DEALER_CARD.width).toBeLessThanOrEqual(room + 0.01)
      // Each card still shows its index.
      expect(lefts()[1]).toBeGreaterThanOrEqual(20)
    })

    it('leaves up to three cards where they are', () => {
      render(<DealerView dealerCards={hand(3)} dealerHoleRevealed room={room} />)
      expect(lefts()).toEqual([0, 42, 84])
    })

    it('leaves a long hand alone where there is room', () => {
      render(<DealerView dealerCards={hand(5)} dealerHoleRevealed room={dealerRoom(1120, shoeMouth(1120))} />)
      expect(lefts()).toEqual([0, 42, 84, 126, 168])
    })
  })

  it('does not change the size of its box for the plate', () => {
    const { container } = render(<DealerView dealerCards={[c(Rank.Six), c(Rank.Ten), c(Rank.King)]} dealerHoleRevealed />)
    const box = container.querySelector<HTMLElement>('[data-testid=hand-banner]')!.parentElement!
    expect(box.style.width).toBe('126px')
    expect(box.style.height).toBe('118px')
  })
})
