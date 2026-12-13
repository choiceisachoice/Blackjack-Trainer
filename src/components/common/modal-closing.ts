import { createContext } from 'react'

/** How long a closed dialog takes to fade out, in milliseconds: `.modal-out` in `index.css`. */
export const MODAL_EXIT_MS = 160

/**
 * True for a dialog that has been answered and is only fading out
 * (`ModalPresence` sets it, `ModalBackdrop` reads it).
 */
export const ModalClosingContext = createContext(false)
