import { useRef, useCallback, useEffect } from 'react'
import type { PausableTimers } from './pausable-timers'
import { useAppStore, DEALING_SPEED_MULTIPLIER } from '../../store/app-store'

export interface AnimStep {
  execute: () => void
  /** How long the step is held, at the normal dealing speed. */
  delayMs: number
  /**
   * The least it is held in real time, at any dealing speed. For a step that
   * deals a card the next step speaks about: the card's flight is not scaled.
   */
  minDelayMs?: number
}

/**
 * Pure setTimeout-based animation sequencer. Immune to React re-render interference.
 *
 * Its delays run on the table's timers, so a pause holds the sequence between
 * two steps.
 *
 * Usage:
 *   const anim = useStepAnimation(timers)
 *   anim.run([
 *     { execute: () => setFoo(1), delayMs: 400 },
 *     { execute: () => setFoo(2), delayMs: 400 },
 *   ], () => console.log('done'))
 */
export function useStepAnimation(timers: PausableTimers) {
  const stepsRef = useRef<AnimStep[]>([])
  const indexRef = useRef(0)
  const cancelRef = useRef<(() => void) | null>(null)
  const animatingRef = useRef(false)
  const onCompleteRef = useRef<(() => void) | null>(null)

  // Live dealing-speed multiplier (slow/normal/fast) — kept in a ref so the
  // running sequencer always uses the latest value without restarting.
  const dealingSpeed = useAppStore(s => s.dealingSpeed)
  const speedMultiplierRef = useRef(DEALING_SPEED_MULTIPLIER[dealingSpeed])
  useEffect(() => {
    speedMultiplierRef.current = DEALING_SPEED_MULTIPLIER[dealingSpeed]
  }, [dealingSpeed])

  const clearTimer = useCallback(() => {
    cancelRef.current?.()
    cancelRef.current = null
  }, [])

  const executeNext = useCallback(() => {
    const steps = stepsRef.current
    const idx = indexRef.current

    if (idx >= steps.length) {
      animatingRef.current = false
      const cb = onCompleteRef.current
      onCompleteRef.current = null
      cb?.()
      return
    }

    const step = steps[idx]
    indexRef.current = idx + 1
    step.execute()

    if (step.delayMs <= 0) {
      // Self-recursion for zero-delay steps. Flagged because the callback names
      // the const it is being assigned to, but by the time it can run, the
      // binding holds this very (memoised, stable deps) function — the recursion
      // resolves correctly on every render.
      // eslint-disable-next-line react-hooks/immutability -- deliberate self-recursion
      executeNext()
    } else {
      cancelRef.current = timers.set(executeNext, Math.max(step.delayMs * speedMultiplierRef.current, step.minDelayMs ?? 0))
    }
  }, [timers])

  const run = useCallback((steps: AnimStep[], onComplete?: () => void) => {
    clearTimer()
    stepsRef.current = steps
    indexRef.current = 0
    animatingRef.current = true
    onCompleteRef.current = onComplete ?? null
    executeNext()
  }, [clearTimer, executeNext])

  const clear = useCallback(() => {
    clearTimer()
    stepsRef.current = []
    indexRef.current = 0
    animatingRef.current = false
    onCompleteRef.current = null
  }, [clearTimer])

  const isAnimating = useCallback(() => animatingRef.current, [])

  useEffect(() => {
    return () => { clearTimer() }
  }, [clearTimer])

  return { run, clear, isAnimating }
}
