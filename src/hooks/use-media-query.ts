import { useCallback, useSyncExternalStore } from 'react'

/**
 * Whether a media query matches, kept current while the window changes.
 *
 * Only for what CSS cannot do, such as deciding in which of two places a
 * panel is rendered. Everything that is only layout stays in classes.
 *
 * @param query - The media query, e.g. `(min-width: 1024px)`
 * @returns false where `matchMedia` is missing and while prerendering
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback((onChange: () => void) => {
    if (typeof window.matchMedia !== 'function') return () => {}
    const mq = window.matchMedia(query)
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [query])
  return useSyncExternalStore(
    subscribe,
    () => typeof window.matchMedia === 'function' && window.matchMedia(query).matches,
    () => false,
  )
}
