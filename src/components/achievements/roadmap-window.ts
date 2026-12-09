/** One rung of the level roadmap: its 92px width plus the 4px gap (`gap-1`). */
export const ROADMAP_STEP = 96
/** Width of one rung. */
const RUNG = 92
/** The row's side padding (`px-11`): where the first rung starts. */
export const ROADMAP_PAD = 44

/**
 * Which rungs of the level roadmap sit wholly inside the strip's window at
 * this scroll position, as `[first, last]` indexes.
 *
 * The others keep their medal — the edge fade says "this continues" — but not
 * their name: a name cut by the edge read as a typo ("ard Enthusiast").
 *
 * @param scrollLeft - The strip's scroll offset
 * @param width - The strip's visible width
 * @param count - Number of rungs
 */
export function wholeRungs(scrollLeft: number, width: number, count: number): [number, number] {
  const first = Math.max(0, Math.ceil((scrollLeft - ROADMAP_PAD) / ROADMAP_STEP))
  const last = Math.min(count - 1, Math.floor((scrollLeft + width - ROADMAP_PAD - RUNG) / ROADMAP_STEP))
  return [first, last]
}
