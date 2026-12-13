import { useEffect, useLayoutEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useUpgradePrompt } from '../../store/upgrade-prompt-store'
import { UpgradePanel } from './UpgradePanel'
import { ModalBackdrop } from '../common/ModalBackdrop'
import { ModalPresence } from '../common/ModalPresence'
import type { PaywallSubject } from './paywall-subject'

/** The backdrop's padding (`p-4`), which the card's offset is measured past. */
const BACKDROP_PAD = 16

/**
 * Renders the Pro paywall as a modal when any gated surface opens it via
 * `useUpgradePrompt`. Mounted once at the app root, and on the public pages
 * that can open it.
 *
 * @param subject - What the page's locked parts are about, for a page that is
 *   not a mode of the app and so cannot be read from it (the public strategy
 *   chart: the deviations). Inside the app the panel works it out.
 */
export function UpgradeModalHost({ subject }: { subject?: PaywallSubject } = {}) {
  const open = useUpgradePrompt(s => s.open)
  const headline = useUpgradePrompt(s => s.headline)
  return (
    <ModalPresence open={open}>
      <UpgradeModal subject={subject} headline={headline} />
    </ModalPresence>
  )
}

/** The open paywall: a labelled dialog whose card stays where it opened. */
function UpgradeModal({ subject, headline }: { subject?: PaywallSubject; headline: string | null }) {
  const { t } = useTranslation()
  const hide = useUpgradePrompt(s => s.hide)
  const cardRef = useRef<HTMLDivElement>(null)

  /*
    The card opens centred and then keeps its top edge. Centred for good, it
    moved whenever it grew: opening "compare Free and Pro" made it 350px
    taller, so the whole card snapped 177px upward and the line just clicked
    was no longer under the pointer. Once it is laid out, the centred position
    is written down as a top margin and the card is aligned to the top, so it
    grows downward only. A resize measures again.
  */
  useLayoutEffect(() => {
    const card = cardRef.current
    if (!card) return
    const pin = () => {
      card.style.marginTop = ''
      card.style.marginBottom = ''
      card.style.alignSelf = ''
      const top = Math.max(0, card.offsetTop - BACKDROP_PAD)
      card.style.marginTop = `${top}px`
      card.style.marginBottom = '0'
      card.style.alignSelf = 'start'
    }
    pin()
    window.addEventListener('resize', pin)
    return () => window.removeEventListener('resize', pin)
  }, [])

  // A card taller than the screen after it grew scrolls inside the backdrop;
  // the opened table is brought into view rather than left below the fold.
  useEffect(() => {
    const card = cardRef.current
    if (!card) return
    const onToggle = (e: Event) => {
      const details = e.target
      if (details instanceof HTMLDetailsElement && details.open) {
        const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
        details.scrollIntoView?.({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' })
      }
    }
    // `toggle` does not bubble: caught on the way down.
    card.addEventListener('toggle', onToggle, true)
    return () => card.removeEventListener('toggle', onToggle, true)
  }, [])

  return (
    <ModalBackdrop onClose={hide} z="z-50" scroll testId="upgrade-modal">
      {/* `w-full` so the landscape card can take its width: a grid item
          centred by `place-items` is otherwise only as wide as its content.
          Announced as a dialog: it was a plain div, so a screen reader was
          never told a window had opened over the page. */}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('paywall.goProHeading')}
        data-testid="upgrade-dialog"
        className="relative my-auto w-full max-w-[68rem]"
        onClick={e => e.stopPropagation()}
      >
        <button
          onClick={hide}
          aria-label={t('common.close')}
          className="absolute -top-2 -right-2 z-10 grid place-items-center w-8 h-8 rounded-full surface text-content/60 hover:text-content cursor-pointer"
        >
          <X size={16} />
        </button>
        <UpgradePanel headline={headline ?? undefined} subject={subject} />
      </div>
    </ModalBackdrop>
  )
}
