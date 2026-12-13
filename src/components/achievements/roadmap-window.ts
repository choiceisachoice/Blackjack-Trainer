/** One rung of the level roadmap: its 92px width plus the 4px gap (`gap-1`). */
export const ROADMAP_STEP = 96
/** Width of one rung. */
const RUNG = 92
/** The row's side padding (`px-11`): where the first rung starts. */
export const ROADMAP_PAD = 44

/** Width of the fade at each edge of the strip (the mask in `LevelRoadmap`). */
export const ROADMAP_FADE = 44

/**
 * Which rungs of the level roadmap sit wholly inside the *clear* part of the
 * strip's window at this scroll position, as `[first, last]` indexes.
 *
 * The others keep their medal — the edge fade says "this continues" — but not
 * their name: a name cut by the edge read as a typo ("ard Enthusiast"). Clear
 * means inside the two fades as well: a name that fitted the window but lay
 * in the 44px fade was drawn half dissolved ("Grossspieler" at the right edge).
 *
 * The row's padding equals the fade, so at either end of the scroll the first
 * and the last rung are clear and keep their names.
 *
 * @param scrollLeft - The strip's scroll offset
 * @param width - The strip's visible width
 * @param count - Number of rungs
 */
export function wholeRungs(scrollLeft: number, width: number, count: number): [number, number] {
  // Rung i spans [PAD + i·STEP, PAD + i·STEP + RUNG]; the clear window is
  // [scrollLeft + FADE, scrollLeft + width − FADE].
  const first = Math.max(0, Math.ceil((scrollLeft + ROADMAP_FADE - ROADMAP_PAD) / ROADMAP_STEP))
  const last = Math.min(
    count - 1,
    Math.floor((scrollLeft + width - ROADMAP_FADE - ROADMAP_PAD - RUNG) / ROADMAP_STEP),
  )
  return [first, last]
}

/**
 * How far along the row the connecting line is gold: to the middle of the
 * current level's rung, in px from the row's left edge.
 *
 * @param currentLevel - The learner's level, 1-based
 */
export function reachedLength(currentLevel: number): number {
  return ROADMAP_PAD + (Math.max(1, currentLevel) - 1) * ROADMAP_STEP + RUNG / 2
}
