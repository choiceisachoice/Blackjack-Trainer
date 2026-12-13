import { useContext, useEffect, useRef, type MouseEvent, type ReactNode } from 'react'
import { ModalClosingContext } from './modal-closing'
import { isTopDialog, useFocusTrap } from './use-focus-trap'

/** How many dialogs hold the page, and what its styles were before the first. */
let holds = 0
let before = { overflow: '', paddingRight: '' }

/**
 * Stops the page from scrolling until every dialog has let go.
 *
 * Counted, not saved per dialog: two dialogs that close together (a route
 * change under both) each restored what they had found, and the upper one had
 * found the lock of the lower — the page stayed frozen.
 */
function holdPage(): () => void {
  const body = document.body
  if (holds++ === 0) {
    before = { overflow: body.style.overflow, paddingRight: body.style.paddingRight }
    const inner = document.documentElement.clientWidth
    const gap = inner > 0 ? window.innerWidth - inner : 0
    body.style.overflow = 'hidden'
    if (gap > 0) body.style.paddingRight = `calc(${getComputedStyle(body).paddingRight || '0px'} + ${gap}px)`
  }
  return () => {
    if (--holds > 0) return
    body.style.overflow = before.overflow
    body.style.paddingRight = before.paddingRight
  }
}

/**
 * The dimmed layer behind a modal, with the behaviours every modal in this
 * app needs and only some of them had: Escape, a click on the backdrop, the
 * page held still, the keyboard held inside and handed back on close
 * (`useFocusTrap`), and one entrance (`.modal-in` in `index.css`: the layer
 * fades up in 200ms, the dialog rises 10px in 240ms — the level-up popup's
 * move, shorter).
 *
 * The exit (`.modal-out`, 160ms) needs the caller to hold the dialog in a
 * `ModalPresence` instead of `{open && …}`. The moment it closes, everything
 * here lets go — keys, page, focus — and what is left is a picture that fades
 * and answers nothing, so no button can be pressed twice.
 *
 * Three dialogs each built their own: `LeaveSessionDialog`, `UpgradeModalHost`
 * and `LevelUpPopup`, whose own comment records that its "overlay pattern
 * [was] copied from UpgradeModalHost". Copies drift, and this set had already
 * drifted in a way that mattered — **`UpgradeModalHost` had no Escape handler
 * at all.** The paywall was the one dialog in the app a keyboard user could not
 * dismiss, and it is the dialog that opens uninvited.
 *
 * `LevelUpPopup` deliberately keeps its own: it dismisses on Enter as well as
 * Escape, animates in, and writes a "don't show again" preference. Wrapping it
 * here would mean parameterising all of that, which is how a shared component
 * turns into a worse version of three specific ones.
 */
export function ModalBackdrop({
  onClose,
  children,
  z = 'z-50',
  scroll = false,
  testId,
  className = '',
}: {
  /** Called on Escape and on a click that lands on the backdrop itself. */
  onClose: () => void
  children: ReactNode
  /** Tailwind z-index class. The three dialogs sit at deliberately different depths. */
  z?: string
  /** Allow the backdrop to scroll when the dialog is taller than the viewport. */
  scroll?: boolean
  testId?: string
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const closing = useContext(ModalClosingContext)
  useFocusTrap(ref, !closing)

  useEffect(() => {
    if (closing) return
    const onKey = (e: KeyboardEvent) => {
      // One press, one layer: with the paywall over the account dialog both listen.
      if (e.key === 'Escape' && isTopDialog(ref.current)) onClose()
    }
    window.addEventListener('keydown', onKey)
    // Hold the page still underneath. Without this the document behind a modal
    // scrolls under the pointer, which reads as the dialog sliding away.
    // The lock takes the scrollbar away, and where a scrollbar has a width
    // (Windows, a mouse on macOS) the page behind grew by it and every
    // centred thing jumped 5px sideways, then back on close. The width it
    // had is given back as padding for as long as the lock holds.
    const release = holdPage()
    return () => {
      window.removeEventListener('keydown', onKey)
      release()
    }
  }, [onClose, closing])

  /** A click on a dialog that is already answered goes nowhere (`inert` stops a finger; this stops the rest). */
  const swallow = (e: MouseEvent) => { e.stopPropagation(); e.preventDefault() }

  return (
    <div
      ref={ref}
      className={`${closing ? 'modal-out' : 'modal-in'} fixed inset-0 ${z} grid place-items-center p-4 bg-black/70 backdrop-blur-sm
        ${scroll ? 'overflow-y-auto' : ''} ${className}`}
      onClick={onClose}
      onClickCapture={closing ? swallow : undefined}
      inert={closing}
      data-closing={closing || undefined}
      data-testid={testId}
    >
      {children}
    </div>
  )
}
