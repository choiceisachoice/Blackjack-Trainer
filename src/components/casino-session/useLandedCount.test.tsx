import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'

const motion = vi.hoisted(() => ({ reduced: false }))
vi.mock('framer-motion', () => ({ useReducedMotion: () => motion.reduced }))

import { CARD_FLIGHT_MS, useLandedCount } from './useLandedCount'

describe('useLandedCount: a total waits for its card', () => {
  beforeEach(() => { vi.useFakeTimers(); motion.reduced = false })
  afterEach(() => { vi.useRealTimers() })

  it('counts the cards a hand is mounted with as down', () => {
    const { result } = renderHook(() => useLandedCount(2))
    expect(result.current).toBe(2)
  })

  it('counts a dealt card only once its flight is over', () => {
    const { result, rerender } = renderHook(({ n }) => useLandedCount(n), { initialProps: { n: 0 } })
    rerender({ n: 1 })
    expect(result.current).toBe(0)
    act(() => { vi.advanceTimersByTime(CARD_FLIGHT_MS - 1) })
    expect(result.current).toBe(0)
    act(() => { vi.advanceTimersByTime(1) })
    expect(result.current).toBe(1)
  })

  it('gives every card its own flight: the waits do not queue', () => {
    const { result, rerender } = renderHook(({ n }) => useLandedCount(n), { initialProps: { n: 0 } })
    rerender({ n: 1 })
    act(() => { vi.advanceTimersByTime(300) })
    rerender({ n: 2 })
    // The first card lands 620 ms after it was dealt, not after the second.
    act(() => { vi.advanceTimersByTime(320) })
    expect(result.current).toBe(1)
    act(() => { vi.advanceTimersByTime(300) })
    expect(result.current).toBe(2)
  })

  it('forgets the cards in the air when the hand is collected', () => {
    const { result, rerender } = renderHook(({ n }) => useLandedCount(n), { initialProps: { n: 2 } })
    rerender({ n: 3 })
    rerender({ n: 0 })
    expect(result.current).toBe(0)
    act(() => { vi.advanceTimersByTime(CARD_FLIGHT_MS) })
    rerender({ n: 1 })
    // The stale flight of the old third card must not count the new first card as down.
    expect(result.current).toBe(0)
  })

  it('waits for nothing with reduced motion', () => {
    motion.reduced = true
    const { result, rerender } = renderHook(({ n }) => useLandedCount(n), { initialProps: { n: 0 } })
    rerender({ n: 2 })
    expect(result.current).toBe(2)
  })
})
