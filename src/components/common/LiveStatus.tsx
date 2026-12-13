import { useEffect, useState } from 'react'

/**
 * Says a result to a screen reader, and shows nothing.
 *
 * A live region only speaks when its text changes after it is in the page; a
 * verdict that arrives together with its own `role="status"` is often not
 * read. This one is empty when it mounts and gets its sentence a moment later,
 * so it can live inside the verdict it speaks for.
 */
export function LiveStatus({ text }: { text: string }) {
  const [said, setSaid] = useState('')
  useEffect(() => {
    const id = window.setTimeout(() => setSaid(text), 60)
    return () => window.clearTimeout(id)
  }, [text])
  return <span role="status" aria-live="polite" className="sr-only" data-testid="live-status">{said}</span>
}
