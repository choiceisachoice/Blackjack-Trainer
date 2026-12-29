import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { CasinoTable } from './CasinoTable'
import { TABLE_CARD, TABLE_DESIGN, TABLE_MAX_SCALE } from './helpers'
import { Rank, Suit } from '../../engine/shoe/types'
import type { Card } from '../../engine/shoe/types'

const card = (rank: Rank, suit: Suit = Suit.Spades): Card => ({ rank, suit })

/**
 * jsdom has no layout: every box measures 0x0 and `ResizeObserver` does not
 * exist. Both are stubbed so the wiring — measure, compute, apply — can be
 * exercised. The arithmetic itself is covered against real numbers in
 * `helpers.test.ts`; what is checked here is that the result reaches the DOM.
 */
function withBox(width: number, height: number) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    width, height, top: 0, left: 0, right: width, bottom: height, x: 0, y: 0,
    toJSON: () => ({}),
  } as DOMRect)
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const props = {
  dealerCards: [card(Rank.Ten, Suit.Diamonds), card(Rank.Six)],
  dealerHoleRevealed: true,
  gameStep: 'human_playing' as const,
  isDealPhase: false,
  seatLayout: [{ type: 'human' as const, seatIndex: 0 }],
  humanHands: [[card(Rank.Nine), card(Rank.Seven, Suit.Hearts)]],
  humanVisibleCards: 2,
  activeHandIndex: 0,
  currentBet: 100,
  handDoubled: new Set<number>(),
  isSurrendered: false,
  humanSettlement: null,
  activeBotId: null,
  botStatuses: {},
  botResults: [],
  botVisibleCards: {},
  botActiveSplitHands: {},
  botSplitHands: {},
  bankroll: 5000,
  cardsRemaining: 200,
  cardsDealt: 112,
  discardCount: 112,
  totalCards: 312,
  penetration: 0.75,
  blackjackPays: 1.5,
  dealerHitsSoft17: false,
}

/** The scale actually applied to the felt, read back off the element. */
function appliedScale(): number {
  const felt = screen.getByTestId('felt-table')
  const match = /scale\(([\d.]+)\)/.exec(felt.style.transform)
  return match ? Number(match[1]) : NaN
}

describe('what the empty dealer place says', () => {
  const empty = { ...props, dealerCards: [], humanHands: [], currentBet: 0 }
  const prompt = 'Place your bet to deal'

  it('asks for the bet while betting, and is silent once the deal has begun', () => {
    withBox(TABLE_DESIGN.width, TABLE_DESIGN.height)
    const { rerender } = render(<CasinoTable {...empty} gameStep="betting" />)
    expect(screen.getByText(prompt)).toBeInTheDocument()
    rerender(<CasinoTable {...empty} gameStep="dealing" />)
    expect(screen.queryByText(prompt)).toBeNull()
  })
})

describe('the name plate', () => {
  it.each([
    { own: 1, seats: [1, 3, 5], box: 0 },
    { own: 5, seats: [1, 3, 5], box: 2 },
    // The own seat was given up: the middle of the ones left.
    { own: 0, seats: [1, 3, 5], box: 1 },
  ])('is on box $box when the own seat is $own of $seats', ({ own, seats, box }) => {
    withBox(TABLE_DESIGN.width, TABLE_DESIGN.height)
    render(
      <CasinoTable
        {...props}
        seatLayout={[{ type: 'human', seatIndex: own }]}
        boxSeats={seats}
        humanHands={seats.map(() => [card(Rank.Nine), card(Rank.Seven)])}
        humanHandInfo={seats.map((_, i) => ({ box: i, split: false }))}
        humanVisibleCards={6}
      />,
    )
    const named = screen.getAllByTestId('human-seat').map(el => /★/.test(el.textContent ?? ''))
    expect(named).toEqual([0, 1, 2].map(i => i === box))
  })
})

describe('the table fits its box', () => {
  it('renders at design scale in a design-sized box', () => {
    withBox(TABLE_DESIGN.width, TABLE_DESIGN.height)
    render(<CasinoTable {...props} />)
    expect(appliedScale()).toBeCloseTo(1, 2)
  })

  it('grows on a large screen — the whole point of the change', () => {
    // Previously the felt stopped at max-w-[1120px] and everything inside kept
    // its hard-coded pixel size, so a 3440px monitor showed a postage stamp.
    withBox(3400, 1240)
    render(<CasinoTable {...props} />)
    expect(appliedScale()).toBeGreaterThan(1.5)
  })

  it('respects the ceiling on an absurdly large box', () => {
    withBox(10_000, 10_000)
    render(<CasinoTable {...props} />)
    expect(appliedScale()).toBeCloseTo(TABLE_MAX_SCALE, 2)
  })

  it('does not shrink a laptop window that has the height', () => {
    // The regression guard: fitting both axes made this case 19% smaller.
    // Measured in what the player sees — a card — since the cards grew from
    // 56 to 76 units and the scene's floor with them.
    withBox(1250, 620)
    render(<CasinoTable {...props} />)
    expect(appliedScale()).toBeGreaterThan(0.95)
    expect(TABLE_CARD.width * appliedScale()).toBeGreaterThan(56)
  })

  it('shows the whole table in a short window instead of cutting both ends off', () => {
    // 1536x730 viewport, 13 Nov 2026: the felt was 576px in a 386px box, with
    // 93px of dealer gone above and 97px of the player's seat below.
    withBox(1536, 386)
    render(<CasinoTable {...props} />)
    const box = screen.getByTestId('felt-box')
    expect(parseFloat(box.style.height)).toBeLessThanOrEqual(386)
    expect(parseFloat(box.style.width)).toBeLessThanOrEqual(1536)
    expect(appliedScale()).toBeLessThan(1)
    // And nothing scrolls: there is nothing outside the box to scroll to.
    expect(screen.getByTestId('casino-table').className).toContain('overflow-hidden')
  })

  it('leaves the status line to the caller on a sideways phone, where cards cover it', () => {
    withBox(540, 320)
    render(<CasinoTable {...props} gameStep="bot_playing" statusUnderFelt />)
    expect(screen.getByTestId('table-status').firstElementChild?.className).toContain('short:hidden')
    cleanup()
    // Without somebody to say it elsewhere it stays on the felt.
    render(<CasinoTable {...props} gameStep="bot_playing" />)
    expect(screen.getByTestId('table-status').firstElementChild?.className).not.toContain('short:hidden')
  })

  it('gives the scaled scene a box of the size it is drawn at', () => {
    // A transformed element keeps its unscaled layout size; left in the flow
    // it made the wrapper scroll sideways on a phone.
    withBox(390, 532)
    render(<CasinoTable {...props} />)
    const box = screen.getByTestId('felt-box')
    const felt = screen.getByTestId('felt-table')
    expect(parseFloat(box.style.width)).toBeCloseTo(parseFloat(felt.style.width) * appliedScale(), 0)
    expect(parseFloat(box.style.width)).toBeLessThanOrEqual(390)
    expect(felt.className).toContain('absolute')
  })

  it('draws the scene at the design width when the box is wide and tall enough', () => {
    withBox(3400, 1240)
    render(<CasinoTable {...props} />)
    const felt = screen.getByTestId('felt-table')
    // The width is fixed and the scale does the work — that is what keeps the
    // cards in proportion to the felt.
    expect(felt.style.width).toBe(`${TABLE_DESIGN.width}px`)
  })

  it('is visible on the first frame even before anything is measured', () => {
    // No getBoundingClientRect stub at all: the box reads 0x0, as it does on
    // the very first paint. A scale of 0 here would render an empty screen.
    render(<CasinoTable {...props} />)
    expect(appliedScale()).toBeCloseTo(1, 2)
    expect(screen.getByTestId('felt-table')).toBeInTheDocument()
  })

  it('still renders the table when ResizeObserver is unavailable', () => {
    // Older Safari, and jsdom without the stub. The table must not disappear
    // just because it cannot watch its own size.
    vi.unstubAllGlobals()
    // @ts-expect-error — deliberately removing the API to prove the fallback.
    delete globalThis.ResizeObserver
    withBox(1860, 880)
    render(<CasinoTable {...props} />)
    expect(screen.getByTestId('felt-table')).toBeInTheDocument()
    expect(appliedScale()).toBeGreaterThan(1)
  })
})

describe('the table still shows what it showed before', () => {
  beforeEach(() => withBox(1860, 880))

  it('renders the felt and the seats', () => {
    render(<CasinoTable {...props} />)
    expect(screen.getByTestId('casino-table')).toBeInTheDocument()
    expect(screen.getByTestId('felt-table')).toBeInTheDocument()
    // "Dealer" in the markup; the capitals on screen come from `uppercase`.
    expect(screen.getByText('Dealer')).toBeInTheDocument()
  })

  it('keeps the rules legend on the felt', () => {
    render(<CasinoTable {...props} />)
    expect(screen.getByText(/BLACKJACK PAYS/i)).toBeInTheDocument()
  })
})
