import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'

/**
 * How long a dealt card is in the air, in milliseconds: the duration of the
 * deal in `AnimatedTableCard` (0.62 s). One number, so what waits for a card
 * waits exactly as long as the card takes.
 */
export const CARD_FLIGHT_MS = 620

/**
 * When a card dealt now is certainly down and counted in its hand's total: the
 * flight, and a little for the render that starts its clock. What is said
 * about a hand (Bust, 21, a win) waits this long after its last card.
 */
export const CARD_LANDED_MS = CARD_FLIGHT_MS + 40

/**
 * How many of a hand's cards have landed.
 *
 * A card is in the hand's array the moment it is dealt and on the felt 0.62 s
 * later. The total under the hand was worked out from the array, so the number
 * announced the card before the card was there: the dealer showed "9" under an
 * empty place. A counting trainer must not give the card away ahead of the
 * card — the total, a bust and a blackjack are read from the cards that are
 * down.
 *
 * Every card gets its own 0.62 s from the moment it was dealt; the waits do
 * not queue, so at the fast speed the total follows each card as it lands. A
 * hand that is mounted with its cards (a split hand's first card, a table
 * drawn in a test) counts them as down. With reduced motion nothing flies and
 * nothing waits.
 *
 * @param count - Cards in the hand now
 * @param delayMs - How long a card is in the air
 * @returns How many of them are on the felt
 */
export function useLandedCount(count: number, delayMs: number = CARD_FLIGHT_MS): number {
  const reduced = useReducedMotion()
  const [landed, setLanded] = useState(count)
  // Fewer cards than have landed: a new round. Adjusted during render, the
  // documented alternative to an effect that would show a stale total for a frame.
  if (count < landed) setLanded(count)

  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  const before = useRef(count)
  useEffect(() => {
    const was = before.current
    before.current = count
    const pending = timers.current
    if (count < was) {
      // The cards were collected: nothing that was in the air lands any more.
      pending.forEach(clearTimeout)
      pending.clear()
      return
    }
    if (count === was) return
    const id = setTimeout(() => {
      pending.delete(id)
      setLanded(n => Math.max(n, count))
    }, delayMs)
    pending.add(id)
  }, [count, delayMs])
  useEffect(() => {
    const pending = timers.current
    return () => { pending.forEach(clearTimeout); pending.clear() }
  }, [])

  return reduced ? count : Math.min(landed, count)
}
