import { useEffect, type RefObject } from 'react'

/** What Tab can land on inside a dialog. */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * The traps that are open, oldest first. Only the last one answers a Tab:
 * the paywall can open over the account dialog, and two traps both pulling
 * the focus to their own first button would fight over every key press.
 */
const open: HTMLElement[] = []

/** Whether `root` is the topmost open dialog: the one Tab and Escape are for. */
export function isTopDialog(root: HTMLElement | null): boolean {
  return root !== null && open[open.length - 1] === root
}

/** The elements Tab may stop on inside `root`, in document order, skipping what is not drawn. */
export function focusableIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE))
    .filter(el => !el.hasAttribute('inert') && el.getAttribute('aria-hidden') !== 'true' && !el.closest('[inert]'))
}

/**
 * Keeps the keyboard inside a modal while it is open and hands the focus
 * back when it closes.
 *
 * Three things, the ones `aria-modal="true"` promises and does not do by
 * itself (audit 12 Dec 2026: Tab left the leave-session dialog after its
 * second button and walked through the table behind the backdrop; after
 * Escape the focus stayed there):
 *
 *  - **In.** If nothing inside has the focus once the dialog is up, its first
 *    control takes it. A dialog that focuses its own safe button (the
 *    children's effects run first) keeps that choice.
 *  - **Held.** Tab on the last control goes to the first, Shift+Tab on the
 *    first to the last, and a Tab from anywhere outside comes back in.
 *  - **Back.** On close the focus returns to what had it before — if that is
 *    still on the page; a dialog that navigates away leaves nothing to
 *    return to, and then nothing is forced.
 *
 * `LevelUpPopup` keeps its own handling (see `ModalBackdrop`).
 *
 * @param ref - The element whose inside holds the focus
 * @param active - Off leaves the keyboard alone (a dialog that is not open)
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, active = true): void {
  useEffect(() => {
    const root = ref.current
    if (!active || !root) return
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    open.push(root)
    if (!root.contains(document.activeElement)) focusableIn(root)[0]?.focus({ preventScroll: true })

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || open[open.length - 1] !== root) return
      const items = focusableIn(root)
      if (items.length === 0) { e.preventDefault(); return }
      const first = items[0]
      const last = items[items.length - 1]
      const at = document.activeElement
      if (!root.contains(at)) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
      } else if (e.shiftKey && at === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && at === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      const i = open.lastIndexOf(root)
      if (i >= 0) open.splice(i, 1)
      if (before && before.isConnected && before !== document.body) before.focus({ preventScroll: true })
    }
  }, [ref, active])
}
