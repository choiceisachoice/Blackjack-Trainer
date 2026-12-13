import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { BotSeat, HumanSeat, type HandSettlement } from './SeatView'
import { CARD_FLIGHT_MS } from './useLandedCount'
import { Rank, Suit, type Card } from '../../engine/shoe/types'
import type { BotPlayer, BotRoundResult } from '../../engine/casino-session/types'
import type { GameStep } from './helpers'

const c = (rank: Rank, suit: Suit = Suit.Spades): Card => ({ rank, suit })

interface Over {
  gameStep?: GameStep
  settlement?: HandSettlement | null
  hands?: Card[][]
  handResults?: (HandSettlement | undefined)[]
  doubled?: number[]
  handNumber?: number
  plate?: boolean
  fullWords?: boolean
  slotWidth?: number
  splitWidth?: number
  surrendered?: boolean
}

function human(cards: Card[], over: Over = {}) {
  return (
    <HumanSeat
      humanHands={over.hands ?? [cards]}
      humanVisibleCards={cards.length}
      activeHandIndex={0}
      currentBet={25}
      bankroll={1000}
      handDoubled={new Set(over.doubled ?? [])}
      isSurrendered={over.surrendered ?? false}
      humanSettlement={over.settlement ?? null}
      gameStep={over.gameStep ?? 'settlement'}
      isActivePlayer={false}
      isDimmed={false}
      isDealPhase={false}
      handResults={over.handResults}
      handNumber={over.handNumber}
      plate={over.plate}
      fullWords={over.fullWords}
      slotWidth={over.slotWidth}
      splitWidth={over.splitWidth}
    />
  )
}

const bot = (over: Partial<BotPlayer> = {}): BotPlayer => ({
  id: 'b1', name: 'Emma', seatIndex: 1, bankroll: 900, currentBet: 50,
  hands: [{ cards: [c(Rank.Ten), c(Rank.Six), c(Rank.Nine)], bet: 50, result: 'loss', profit: -50 }],
  ...over,
} as BotPlayer)

function botSeat(step: GameStep, result: Partial<BotRoundResult> = {}, player: BotPlayer = bot()) {
  return render(
    <BotSeat
      bot={player}
      botStatus="loss"
      botSettlement={{ id: 'b1', result: 'loss', profit: -50, ...result } as BotRoundResult}
      visibleLimit={undefined}
      gameStep={step}
      isActivePlayer={false}
      isDimmed={false}
      activeSplitHand={-1}
    />,
  )
}

afterEach(() => { vi.useRealTimers() })

/**
 * What the dealer took stays taken (audit, 12 Dec 2026): the paid-out picture
 * existed during `settlement` only, and one press later — the count check, the
 * hand review — every lost bet was back in its circle.
 */
describe('the settled table stays settled until the next bet', () => {
  it.each(['settlement', 'count_check', 'hand_review'] as const)('keeps a lost bet off the felt and its line under the seat in %s', step => {
    render(human([c(Rank.Ten), c(Rank.Nine)], { gameStep: step, settlement: { result: 'loss', profit: -25 } }))
    expect(screen.getByTestId('bet-stack')).toHaveAttribute('data-outcome', 'loss')
    expect(screen.getByTestId('human-settlement')).toHaveTextContent('Loss −$25')
  })

  it.each(['count_check', 'hand_review'] as const)('keeps a won bet paid and its plate on the cards in %s', step => {
    render(human([c(Rank.Ten), c(Rank.Nine)], { gameStep: step, settlement: { result: 'win', profit: 25 } }))
    expect(screen.getByTestId('payout-stack')).toBeInTheDocument()
    expect(screen.getByTestId('hand-banner')).toHaveAttribute('data-moment', 'win')
  })

  it.each(['count_check', 'hand_review'] as const)('keeps a bot settled in %s: chips gone, the figure in place of the badge', step => {
    botSeat(step)
    expect(screen.getByTestId('bet-stack')).toHaveAttribute('data-outcome', 'loss')
    expect(screen.getByTestId('bot-settlement')).toHaveTextContent('Loss −$50')
    expect(screen.queryByTestId('bot-status')).toBeNull()
  })

  it('shows nothing of the last round once bets are placed again', () => {
    render(human([], { gameStep: 'betting', settlement: null }))
    expect(screen.getByTestId('bet-stack')).not.toHaveAttribute('data-outcome')
    expect(screen.queryByTestId('human-settlement')).toBeNull()
  })
})

describe('a surrender', () => {
  it('leaves half the bet in the circle and spells the word where there is room', () => {
    render(human([c(Rank.Ten), c(Rank.Six)], { settlement: { result: 'surrender', profit: -12.5 }, surrendered: true }))
    expect(screen.getByTestId('bet-stack')).toHaveAttribute('data-outcome', 'half')
    expect(screen.getByTestId('surrender-stack')).toBeInTheDocument()
    expect(screen.getByTestId('human-settlement')).toHaveTextContent('Surrender −$12.50')
  })

  it('keeps the short word in a seat without the room', () => {
    render(human([c(Rank.Ten), c(Rank.Six)], { settlement: { result: 'surrender', profit: -12.5 }, fullWords: false }))
    expect(screen.getByTestId('human-settlement')).toHaveTextContent('Surr −$12.50')
  })

  it('a bot that surrenders keeps half its chips too', () => {
    botSeat('hand_review', { result: 'surrender', profit: -25 })
    expect(screen.getByTestId('bet-stack')).toHaveAttribute('data-outcome', 'half')
    expect(screen.getByTestId('bot-settlement')).toHaveTextContent('Surrender −$25')
  })
})

describe('the word in front of the figure', () => {
  it('calls an insured blackjack against a dealer blackjack even money, not a push that pays', () => {
    render(human([c(Rank.Ace), c(Rank.King)], { settlement: { result: 'push', profit: 25 } }))
    expect(screen.getByTestId('human-settlement')).toHaveTextContent('Even money +$25')
  })

  it('leaves a plain push a push', () => {
    render(human([c(Rank.Ten), c(Rank.Nine)], { settlement: { result: 'push', profit: 0 } }))
    expect(screen.getByTestId('human-settlement')).toHaveTextContent('Push $0')
  })
})

describe('split hands of the player', () => {
  const hands = [[c(Rank.Eight), c(Rank.Eight, Suit.Hearts)], [c(Rank.Eight, Suit.Clubs), c(Rank.Queen)], [c(Rank.Eight, Suit.Diamonds), c(Rank.King), c(Rank.Three)]]
  const results: HandSettlement[] = [{ result: 'loss', profit: -25 }, { result: 'push', profit: 0 }, { result: 'win', profit: 50 }]

  it('say hand by hand how they ended', () => {
    render(human(hands[0], { hands, handResults: results, doubled: [2], settlement: { result: 'win', profit: 25 } }))
    const labels = screen.getAllByTestId('split-hand-result')
    // The winner has the plate across its cards instead of a second word.
    expect(labels.map(l => l.getAttribute('data-result'))).toEqual(['loss', 'push'])
    expect(screen.getAllByTestId('hand-banner').map(b => b.getAttribute('data-moment'))).toEqual(['win'])
    expect(screen.getByTestId('human-settlement')).toHaveTextContent('Win +$25')
  })

  it('say nothing of it while the round is played', () => {
    render(human(hands[0], { hands, handResults: results, gameStep: 'human_playing' }))
    expect(screen.queryAllByTestId('split-hand-result')).toHaveLength(0)
  })

  it('stand in one row where the seat has the row to itself', () => {
    const four = [...hands, [c(Rank.Eight), c(Rank.Nine)]]
    const scale = () => Number(/scale\(([\d.]+)\)/.exec(screen.getByTestId('split-hands').style.transform)?.[1] ?? 1)
    // Four hands in a 252-wide seat: two rows, scaled down to the height.
    const narrow = render(human(four[0], { hands: four, gameStep: 'human_playing', slotWidth: 252 }))
    expect(screen.getByTestId('split-hands')).toHaveAttribute('data-rows', '2')
    const small = scale()
    expect(small).toBeLessThan(0.7)
    narrow.unmount()
    // The same four with 500 of free felt: one row, and larger.
    render(human(four[0], { hands: four, gameStep: 'human_playing', slotWidth: 252, splitWidth: 500 }))
    expect(screen.getByTestId('split-hands')).toHaveAttribute('data-rows', '1')
    expect(scale()).toBeGreaterThan(small)
  })
})

describe('several boxes of one player', () => {
  it('number each box for the whole round and name the player once', () => {
    const { unmount } = render(human([c(Rank.Ten), c(Rank.Nine)], { gameStep: 'human_playing', handNumber: 1, plate: false }))
    expect(screen.getByTestId('hand-number')).toHaveTextContent('Hand 1')
    expect(screen.queryByText(/YOU/)).toBeNull()
    unmount()
    render(human([c(Rank.Ten), c(Rank.Nine)], { gameStep: 'human_playing', handNumber: 2 }))
    expect(screen.getByText(/YOU/)).toBeInTheDocument()
    expect(screen.getByText('$1,000')).toBeInTheDocument()
  })

  it('give the line to the result once the round is settled', () => {
    render(human([c(Rank.Ten), c(Rank.Nine)], { handNumber: 2, plate: false, settlement: { result: 'win', profit: 25 } }))
    expect(screen.queryByTestId('hand-number')).toBeNull()
    expect(screen.getByTestId('human-settlement')).toHaveTextContent('Win +$25')
  })
})

/**
 * The total is read from the cards that are down: it used to be on the felt
 * 0.6 s before the card that made it.
 */
describe('a hand total waits for its card', () => {
  it('shows the new total, and a bust, only when the card has landed', () => {
    vi.useFakeTimers()
    const two = [c(Rank.Ten), c(Rank.Seven)]
    const { rerender } = render(human(two, { gameStep: 'human_playing' }))
    expect(screen.getByTestId('hand-total')).toHaveTextContent('17')
    rerender(human([...two, c(Rank.Eight)], { gameStep: 'human_playing' }))
    expect(screen.getByTestId('hand-total')).toHaveTextContent('17')
    expect(screen.queryByTestId('hand-banner')).toBeNull()
    act(() => { vi.advanceTimersByTime(CARD_FLIGHT_MS) })
    expect(screen.getByTestId('hand-total')).toHaveTextContent('25')
    expect(screen.getByTestId('hand-banner')).toHaveAttribute('data-moment', 'bust')
  })
})
