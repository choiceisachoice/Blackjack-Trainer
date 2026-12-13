/**
 * Whether a dialog lies over the screen right now.
 *
 * The drills and the tables listen for keys on the window, and a dialog that
 * opens over them (a level-up, the leave-session question) does not stop
 * that: Enter on its Continue button also answered the question behind it.
 * Every window-wide key handler of a drill or a table asks here first.
 */
export function modalOpen(): boolean {
  return document.querySelector('[aria-modal="true"]') !== null
}
