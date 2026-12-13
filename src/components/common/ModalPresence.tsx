import { memo, useEffect, useState, type ReactNode } from 'react'
import { useReducedMotion } from 'framer-motion'
import { MODAL_EXIT_MS, ModalClosingContext } from './modal-closing'

/** Holds what the dialog last showed while it fades: no text may change on the way out. */
const Held = memo(
  function Held({ children }: { closing: boolean; children: ReactNode }) { return <>{children}</> },
  (_before, now) => now.closing,
)

/**
 * The open state of a dialog built on `ModalBackdrop`, so that it can leave
 * as it arrived.
 *
 * `{open && <Dialog/>}` takes the dialog off the page in the frame it is
 * answered. `<ModalPresence open={open}><Dialog/></ModalPresence>` keeps it
 * for `MODAL_EXIT_MS` more, as a picture: the answer has already been acted
 * on, the page scrolls again and the focus is back where it was — the backdrop
 * lets go of all of that in the frame `open` turns false — and the fading
 * dialog takes no click and no key. With reduced motion there is no fade.
 *
 * The end is a timer, not `animationend`: in a hidden tab the animation may
 * never run, and the dialog must be gone all the same.
 *
 * Opened again during the fade, it starts afresh (a new dialog, focus on its
 * safe button), not as the half-faded old one.
 *
 * @param open - Whether the dialog is open
 * @param children - The dialog, whose outermost element is a `ModalBackdrop`
 */
export function ModalPresence({ open, children }: { open: boolean; children: ReactNode }) {
  const calm = useReducedMotion()
  const [state, setState] = useState({ open, fading: false, turn: 0 })
  if (open !== state.open) {
    // Adjusted during render: an effect would draw one frame without the dialog.
    setState({ open, fading: !open && !calm, turn: open ? state.turn + 1 : state.turn })
  }
  const { fading } = state
  useEffect(() => {
    if (!fading) return
    const id = setTimeout(() => setState(s => ({ ...s, fading: false })), MODAL_EXIT_MS)
    return () => clearTimeout(id)
  }, [fading])

  if (!open && !fading) return null
  return (
    <ModalClosingContext.Provider value={!open}>
      <Held key={state.turn} closing={!open}>{children}</Held>
    </ModalClosingContext.Provider>
  )
}
