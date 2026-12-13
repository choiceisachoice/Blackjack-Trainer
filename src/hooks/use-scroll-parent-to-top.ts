import { useLayoutEffect, useRef, type RefObject } from 'react'

/**
 * Start a screen at the top of whatever it scrolls in.
 *
 * The app's screens are swapped inside one shared scroller, and the mode
 * change resets it (`use-mode-url`). The steps of the first run — welcome,
 * "where are you starting?", "how much time?", the first home screen — are
 * not mode changes: each took over the scroll position of the one before, so
 * after scrolling to a button the next screen opened with its heading cut off.
 *
 * On mount, every scrolled ancestor of the returned ref is put back to 0.
 * Instantly and before paint: a smooth scroll would be seen, and the guided
 * tour measures right after it scrolls.
 *
 * ## `'after-step'`: the screen the steps lead to
 *
 * The home screen's greeting follows the last question, so it resets too —
 * but only then. Home also mounts on every return from a mode, and the shell
 * decides that scroll position (top on a tap, the old place on Back): a reset
 * from here, running after the shell's, put Back at 0 again. So a screen
 * mounted with `'after-step'` resets only if a step was the last thing shown.
 *
 * @param when - `'step'` (default): always reset, and note that a step was
 *   shown. `'after-step'`: reset only directly after a step
 * @returns A ref for the screen's root (or any element inside the scroller)
 */
export function useScrollParentToTop<T extends HTMLElement>(
  when: 'step' | 'after-step' = 'step',
): RefObject<T | null> {
  const ref = useRef<T | null>(null)
  useLayoutEffect(() => {
    const reset = when === 'step' || stepShown
    stepShown = when === 'step'
    if (!reset) return
    for (let el = ref.current?.parentElement ?? null; el; el = el.parentElement) {
      if (el.scrollTop > 0) el.scrollTop = 0
    }
  }, [when])
  return ref
}

/** Whether the screen mounted last through this hook was a first-run step. */
let stepShown = false
