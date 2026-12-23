/** A timer waiting to fire, or held by a pause with what was left of it. */
interface Timer {
  fn: () => void
  remainingMs: number
  startedAt: number
  handle: ReturnType<typeof setTimeout> | null
}

/**
 * The casino table's timeouts, which a pause can hold.
 *
 * Pause used to stop the clocks and nothing else: behind the panel the dealer
 * dealt on, the bots played and the hand was settled, unseen. Every delay of
 * the game goes through one of these, so holding it holds the table. A held
 * timer goes on with the time it had left, and one set during a pause waits
 * for the end of it.
 */
export class PausableTimers {
  private timers = new Set<Timer>()
  private paused = false

  /**
   * Like `setTimeout`.
   *
   * @param fn - What to run
   * @param ms - After how long, not counting pauses
   * @returns A function that cancels it
   */
  set(fn: () => void, ms: number): () => void {
    const timer: Timer = { fn, remainingMs: ms, startedAt: 0, handle: null }
    this.timers.add(timer)
    if (!this.paused) this.start(timer)
    return () => {
      this.stop(timer)
      this.timers.delete(timer)
    }
  }

  /** Hold everything, or let it go on. Repeating the same answer does nothing. */
  setPaused(paused: boolean): void {
    if (paused === this.paused) return
    this.paused = paused
    this.timers.forEach(timer => {
      if (!paused) { this.start(timer); return }
      this.stop(timer)
      timer.remainingMs = Math.max(0, timer.remainingMs - (Date.now() - timer.startedAt))
    })
  }

  /** Cancel everything that is waiting. */
  clear(): void {
    this.timers.forEach(timer => this.stop(timer))
    this.timers.clear()
  }

  private start(timer: Timer): void {
    timer.startedAt = Date.now()
    timer.handle = setTimeout(() => {
      this.timers.delete(timer)
      timer.fn()
    }, timer.remainingMs)
  }

  private stop(timer: Timer): void {
    if (timer.handle !== null) clearTimeout(timer.handle)
    timer.handle = null
  }
}
