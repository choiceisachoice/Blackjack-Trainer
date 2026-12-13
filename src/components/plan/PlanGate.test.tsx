import '../../i18n'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup, act } from '@testing-library/react'
import { PlanGate } from './PlanGate'
import { useStatsStore } from '../../store/stats-store'

afterEach(cleanup)

describe('PlanGate', () => {
  beforeEach(() => {
    useStatsStore.setState({ sessions: [], lifetimeStats: null, isLoading: false, loaded: false })
  })

  it('shows the outline, not the plan, while the history is on its way', () => {
    let finish: () => void = () => {}
    const loadStats = vi.fn(() => new Promise<void>(resolve => { finish = resolve }))
    useStatsStore.setState({ loadStats })

    render(<PlanGate><p>the plan</p></PlanGate>)
    expect(screen.queryByText('the plan')).toBeNull()
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true')
    expect(loadStats).toHaveBeenCalledTimes(1)
    finish()
  })

  it('lets the plan through once the load has ended, even with nothing found', () => {
    useStatsStore.setState({ loadStats: vi.fn(() => new Promise<void>(() => {})) })
    render(<PlanGate><p>the plan</p></PlanGate>)
    // A failed load, or a new account: no sessions, no lifetime figures.
    act(() => { useStatsStore.setState({ loaded: true, lifetimeStats: null }) })
    expect(screen.getByText('the plan')).toBeInTheDocument()
    expect(screen.queryByTestId('plan-gate')).toBeNull()
  })

  it('waits and loads again when the history is dropped (another account on this device)', () => {
    const loadStats = vi.fn(() => new Promise<void>(() => {}))
    useStatsStore.setState({ loaded: true, loadStats })
    render(<PlanGate><p>the plan</p></PlanGate>)
    act(() => { useStatsStore.setState({ sessions: [], lifetimeStats: null, loaded: false }) })
    expect(screen.queryByText('the plan')).toBeNull()
    expect(loadStats).toHaveBeenCalledTimes(1)
  })

  it('draws the plan even if the load never ends', () => {
    vi.useFakeTimers()
    try {
      useStatsStore.setState({ loadStats: vi.fn(() => new Promise<void>(() => {})) })
      render(<PlanGate><p>the plan</p></PlanGate>)
      act(() => { vi.advanceTimersByTime(11_000) })
      expect(screen.queryByText('the plan')).toBeNull()
      act(() => { vi.advanceTimersByTime(1_000) })
      expect(screen.getByText('the plan')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not wait, and does not load again, when the history is already there', () => {
    const loadStats = vi.fn(() => Promise.resolve())
    useStatsStore.setState({ loaded: true, loadStats })
    render(<PlanGate><p>the plan</p></PlanGate>)
    expect(screen.getByText('the plan')).toBeInTheDocument()
    expect(loadStats).not.toHaveBeenCalled()
  })
})
