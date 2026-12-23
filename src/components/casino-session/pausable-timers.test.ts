import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { PausableTimers } from './pausable-timers'

describe('PausableTimers', () => {
  let timers: PausableTimers
  const fn = vi.fn()
  beforeEach(() => { vi.useFakeTimers(); fn.mockReset(); timers = new PausableTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('fires once, after its time', () => {
    timers.set(fn, 500)
    vi.advanceTimersByTime(499)
    expect(fn).not.toHaveBeenCalled()
    vi.advanceTimersByTime(5000)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('goes on after a pause with the time it had left, also after a second one', () => {
    timers.set(fn, 500)
    vi.advanceTimersByTime(200)
    timers.setPaused(true)
    timers.setPaused(true)
    vi.advanceTimersByTime(60_000)
    timers.setPaused(false)
    vi.advanceTimersByTime(200)
    timers.setPaused(true)
    vi.advanceTimersByTime(60_000)
    timers.setPaused(false)
    vi.advanceTimersByTime(99)
    expect(fn).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('holds one that is set during a pause', () => {
    timers.setPaused(true)
    timers.set(fn, 100)
    vi.advanceTimersByTime(1000)
    expect(fn).not.toHaveBeenCalled()
    timers.setPaused(false)
    vi.advanceTimersByTime(100)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('cancels one, or all, held or running', () => {
    const cancel = timers.set(fn, 100)
    timers.set(fn, 100)
    timers.setPaused(true)
    cancel()
    timers.setPaused(false)
    timers.clear()
    vi.advanceTimersByTime(1000)
    expect(fn).not.toHaveBeenCalled()
  })
})
