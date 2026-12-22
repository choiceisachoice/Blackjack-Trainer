import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CountingPractice } from './CountingPractice'
import { Rank, type Card } from '../../types'
import type { PracticeRound } from '../../services/count-practice'

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: React.PropsWithChildren<Record<string, unknown>>) => {
      const { initial, animate, exit, transition, ...rest } = props
      return <div {...rest}>{children}</div>
    },
  },
  AnimatePresence: ({ children }: React.PropsWithChildren) => <>{children}</>,
  useReducedMotion: () => false,
}))

/** The last round the service dealt, captured so the test knows the cards. */
const dealt: { round: PracticeRound | null } = { round: null }
vi.mock('../../services/count-practice', async importOriginal => {
  const actual = await importOriginal<typeof import('../../services/count-practice')>()
  return {
    ...actual,
    dealPracticeRound: (n: number) => {
      dealt.round = actual.dealPracticeRound(n)
      return dealt.round
    },
  }
})

/** Hi-Lo by hand, independent of the engine. */
function hiLo(card: Card): number {
  if ([Rank.Two, Rank.Three, Rank.Four, Rank.Five, Rank.Six].includes(card.rank)) return 1
  if ([Rank.Seven, Rank.Eight, Rank.Nine].includes(card.rank)) return 0
  return -1
}

const minus = (n: number) => (n < 0 ? `−${-n}` : String(n))

function renderDrill() {
  return render(<MemoryRouter><CountingPractice header={<h1>Card Counting Practice</h1>} /></MemoryRouter>)
}

/** Start a round at the default speed (1 s a card) and run every card out. */
function playOut() {
  fireEvent.click(screen.getByTestId('practice-start'))
  const n = dealt.round!.cards.length
  for (let i = 0; i < n; i++) act(() => { vi.advanceTimersByTime(1000) })
}

describe('CountingPractice', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    dealt.round = null
  })
  afterEach(() => {
    vi.useRealTimers()
    cleanup()
  })

  it('opens on the rule in three cards and a button that deals', () => {
    renderDrill()
    expect(screen.getByTestId('counting-practice')).toHaveAttribute('data-phase', 'ready')
    expect(screen.getAllByTestId('sample-value').map(e => e.textContent)).toEqual(['+1', '0', '−1'])
    expect(screen.getByTestId('practice-start')).toHaveTextContent('Deal 20 cards')
  })

  it('offers short rounds and three speeds', () => {
    renderDrill()
    fireEvent.click(screen.getByRole('button', { name: '15' }))
    expect(screen.getByTestId('practice-start')).toHaveTextContent('Deal 15 cards')
    fireEvent.click(screen.getByRole('button', { name: 'Slow' }))
    expect(screen.getByTestId('practice-speed-help')).toHaveTextContent('2 s per card')
  })

  it('deals one card at a time and shows no count while they run', () => {
    renderDrill()
    fireEvent.click(screen.getByTestId('practice-start'))
    const round = dealt.round!
    expect(screen.getByTestId('drill-card')).toHaveAttribute('data-rank', round.cards[0].rank)
    act(() => { vi.advanceTimersByTime(1000) })
    expect(screen.getByTestId('drill-card')).toHaveAttribute('data-rank', round.cards[1].rank)
    expect(screen.queryByTestId('review-count')).toBeNull()
  })

  it('takes the right count, and the count under every card is the Hi-Lo count', () => {
    renderDrill()
    playOut()
    const round = dealt.round!
    let rc = 0
    const expected = round.cards.map(c => (rc += hiLo(c)))
    expect(round.finalCount).toBe(rc)

    fireEvent.change(screen.getByTestId('count-input'), { target: { value: minus(rc) } })
    fireEvent.click(screen.getByTestId('submit-answer'))

    expect(screen.getByTestId('counting-practice')).toHaveAttribute('data-phase', 'result')
    expect(screen.getByTestId('speed-verdict').closest('[data-feedback]')).toHaveAttribute('data-feedback', 'right')
    const counts = screen.getAllByTestId('review-count').map(e => e.textContent)
    expect(counts).toEqual(expected.map(n => (n > 0 ? `+${n}` : minus(n))))
  })

  it('marks a wrong count and says how far off it was', () => {
    renderDrill()
    playOut()
    const rc = dealt.round!.finalCount
    fireEvent.change(screen.getByTestId('count-input'), { target: { value: minus(rc + 3) } })
    fireEvent.click(screen.getByTestId('submit-answer'))
    expect(screen.getByTestId('speed-verdict').closest('[data-feedback]')).toHaveAttribute('data-feedback', 'wrong')
    expect(document.body.textContent).toMatch(/3 too high/)
    expect(screen.getByTestId('speed-hint')).toBeInTheDocument()
  })

  it('ends on two ways on: another round, and the trainer through the sign-up', () => {
    renderDrill()
    playOut()
    fireEvent.change(screen.getByTestId('count-input'), { target: { value: '0' } })
    fireEvent.click(screen.getByTestId('submit-answer'))
    expect(screen.getByTestId('practice-signup')).toHaveAttribute('href', '/login?mode=signup')
    expect(screen.getByTestId('practice-to-calculator')).toHaveAttribute('href', '/true-count-calculator')
    const first = dealt.round
    fireEvent.click(screen.getByTestId('practice-again'))
    expect(screen.getByTestId('counting-practice')).toHaveAttribute('data-phase', 'drill')
    expect(dealt.round).not.toBe(first)
  })

  it('Enter answers, Escape stops a running round', () => {
    renderDrill()
    fireEvent.click(screen.getByTestId('practice-start'))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.getByTestId('counting-practice')).toHaveAttribute('data-phase', 'ready')
    playOut()
    // An empty field is no answer: Enter leaves the question standing.
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(screen.getByTestId('counting-practice')).not.toHaveAttribute('data-phase', 'result')
    fireEvent.change(screen.getByTestId('count-input'), { target: { value: '0' } })
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(screen.getByTestId('counting-practice')).toHaveAttribute('data-phase', 'result')
  })

  it('records nothing and sends nothing', () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    renderDrill()
    playOut()
    fireEvent.click(screen.getByTestId('submit-answer'))
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(setItem.mock.calls.filter(([k]) => /session|xp|level|stats/i.test(String(k)))).toEqual([])
    vi.unstubAllGlobals()
    setItem.mockRestore()
  })
})
