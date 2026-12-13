import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'

const FADE = 'linear-gradient(to bottom, black calc(100% - 28px), transparent)'

/**
 * The fade at the foot of a list that is clipped, not scrolled: there only
 * while something is cut off.
 *
 * The fade says "there is more". Over a list that fits it washed out the
 * oldest row above empty panel. Measured before paint, again whenever `rows`
 * changes and on every resize.
 *
 * @param rows - How many rows the list has now
 * @returns The list's ref, whether it is clipped, and the style to give it
 */
export function useClippedFade<T extends HTMLElement>(rows: number): {
  ref: RefObject<T | null>
  clipped: boolean
  style: CSSProperties | undefined
} {
  const ref = useRef<T>(null)
  const [clipped, setClipped] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setClipped(el.scrollHeight > el.clientHeight + 1)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [rows])
  return { ref, clipped, style: clipped ? { maskImage: FADE, WebkitMaskImage: FADE } : undefined }
}
