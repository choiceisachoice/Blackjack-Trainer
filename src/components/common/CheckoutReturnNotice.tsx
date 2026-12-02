import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../../store/auth-store'
import { useEntitlementStore, selectIsPro } from '../../store/entitlement-store'
import { LEGAL_META } from '../../pages/legal/legal-meta'

type Phase = 'hidden' | 'activating' | 'done' | 'slow' | 'cancelled'

/** `?checkout=success|cancelled` from Stripe's return URL, removed from the address bar. */
function readOutcome(): 'success' | 'cancelled' | null {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.search)
  const outcome = params.get('checkout')
  if (outcome !== 'success' && outcome !== 'cancelled') return null
  params.delete('checkout')
  const qs = params.toString()
  window.history.replaceState({}, '', window.location.pathname + (qs ? `?${qs}` : ''))
  return outcome
}

/** How long the "welcome to Pro" and "not charged" lines stay. */
export const NOTICE_VISIBLE_MS = 7000

/**
 * What a buyer sees right after Stripe Checkout sends them back.
 *
 * Stripe returns to `/app?checkout=success` or `?checkout=cancelled`. The
 * parameter is cleared at once (no re-trigger on refresh). After success the
 * entitlement is polled until the webhook has granted Pro — and the buyer is
 * told so, because a locked app with no word right after paying is the moment
 * people call their bank. If the webhook is late, they are told the payment
 * went through and how to reach us.
 */
export function CheckoutReturnNotice() {
  const { t } = useTranslation()
  const authStatus = useAuthStore(s => s.status)
  // Read once, on the first render: the parameter is cleared straight away so
  // a refresh does not show the notice again.
  const [outcome] = useState(readOutcome)
  const [phase, setPhase] = useState<Phase>(
    outcome === 'success' ? 'activating' : outcome === 'cancelled' ? 'cancelled' : 'hidden',
  )

  // After a payment: wait for the webhook to grant Pro (once signed in).
  useEffect(() => {
    if (outcome !== 'success' || authStatus !== 'signedIn') return
    let alive = true
    void useEntitlementStore.getState().refreshUntilPro().then(() => {
      if (alive) setPhase(selectIsPro(useEntitlementStore.getState()) ? 'done' : 'slow')
    })
    return () => { alive = false }
  }, [outcome, authStatus])

  useEffect(() => {
    if (phase !== 'done' && phase !== 'cancelled') return
    const id = setTimeout(() => setPhase('hidden'), NOTICE_VISIBLE_MS)
    return () => clearTimeout(id)
  }, [phase])

  if (phase === 'hidden' || authStatus !== 'signedIn') return null
  const text = phase === 'activating' ? t('checkoutReturn.activating')
    : phase === 'done' ? t('checkoutReturn.done')
      : phase === 'slow' ? t('checkoutReturn.slow', { email: LEGAL_META.contactEmail })
        : t('checkoutReturn.cancelled')

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="checkout-return-notice"
      className="fixed inset-x-4 bottom-6 z-[60] mx-auto max-w-md rounded-xl border border-gold/40 bg-surface px-5 py-4 text-base text-content shadow-2xl flex items-start gap-3"
    >
      <p className="flex-1">{text}</p>
      {phase !== 'activating' && (
        <button
          type="button"
          onClick={() => setPhase('hidden')}
          className="text-content/70 hover:text-content text-sm font-semibold"
        >
          {t('checkoutReturn.close')}
        </button>
      )}
    </div>
  )
}
