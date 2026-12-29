import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '../../store/app-store'
import { PausableTimers } from './pausable-timers'
import { CARD_FLIGHT_MS, CARD_LANDED_MS } from './useLandedCount'
import { useStepAnimation } from './useStepAnimation'

const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

describe('useStepAnimation', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers(); useAppStore.setState({ dealingSpeed: 'normal' }) })

  /** Runs one dealt card and the word about it; returns the word's spy. */
  function dealThenSay(minDelayMs?: number) {
    useAppStore.setState({ dealingSpeed: 'fast' })
    const say = vi.fn()
    const { result } = renderHook(() => useStepAnimation(new PausableTimers()))
    act(() => result.current.run([{ execute: () => {}, delayMs: 800, minDelayMs }, { execute: say, delayMs: 0 }]))
    return say
  }

  it('halves a step at the fast speed', () => {
    const say = dealThenSay()
    tick(400)
    expect(say).toHaveBeenCalledOnce()
  })

  it('does not speak about a card before it has landed, however fast the deal', () => {
    // 800 ms halved is 400, and the card needs 620: "Bust" stood over a 12.
    const say = dealThenSay(CARD_LANDED_MS)
    tick(CARD_FLIGHT_MS)
    expect(say).not.toHaveBeenCalled()
    tick(CARD_LANDED_MS - CARD_FLIGHT_MS)
    expect(say).toHaveBeenCalledOnce()
  })
})
