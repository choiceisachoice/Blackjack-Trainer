import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

// `vi.hoisted`, because the mock factory below is lifted above these lines and
// would otherwise reference the spy before it exists.
const { invoke } = vi.hoisted(() => ({
  invoke: vi.fn<(name: string, opts?: unknown) => Promise<{ data: unknown; error: unknown }>>(),
}))

vi.mock('./client', () => ({
  isSupabaseConfigured: true,
  requireSupabase: () => ({ functions: { invoke } }),
  supabase: { functions: { invoke } },
}))

import { setPendingCheckout, consumePendingCheckout, startCheckout, fetchMySubscription, PENDING_CHECKOUT_TTL_MS } from './billing'

describe('pending checkout intent', () => {
  beforeEach(() => localStorage.clear())

  it('round-trips a remembered plan and clears it on consume', () => {
    setPendingCheckout('yearly')
    expect(consumePendingCheckout()).toBe('yearly')
    // consuming clears it — a second read is empty.
    expect(consumePendingCheckout()).toBeNull()
  })

  it('returns null when nothing is pending', () => {
    expect(consumePendingCheckout()).toBeNull()
  })

  it('ignores a corrupt stored value', () => {
    localStorage.setItem('bjt_pending_checkout', 'nonsense')
    expect(consumePendingCheckout()).toBeNull()
  })

  describe('for an hour only', () => {
    // Until 22 Dec 2026 the intent never expired: whoever signed in on that
    // browser days later was sent to Stripe Checkout without having asked.
    const T0 = new Date('2026-12-22T10:00:00Z').getTime()
    beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T0) })
    afterEach(() => { vi.useRealTimers() })

    it('is still honoured just inside the hour', () => {
      setPendingCheckout('monthly')
      vi.setSystemTime(T0 + PENDING_CHECKOUT_TTL_MS)
      expect(consumePendingCheckout()).toBe('monthly')
    })

    it('is dropped, and cleared, once the hour has passed', () => {
      setPendingCheckout('yearly')
      vi.setSystemTime(T0 + PENDING_CHECKOUT_TTL_MS + 1)
      expect(consumePendingCheckout()).toBeNull()
      expect(localStorage.getItem('bjt_pending_checkout')).toBeNull()
      expect(localStorage.getItem('bjt_pending_checkout_at')).toBeNull()
    })

    it('counts a value stored without a time as expired', () => {
      // What every browser holds that clicked "Go Pro" before this change.
      localStorage.setItem('bjt_pending_checkout', 'yearly')
      expect(consumePendingCheckout()).toBeNull()
      expect(localStorage.getItem('bjt_pending_checkout')).toBeNull()
    })

    it('does not trust a time that is not one, or lies ahead', () => {
      localStorage.setItem('bjt_pending_checkout', 'yearly')
      localStorage.setItem('bjt_pending_checkout_at', 'soon')
      expect(consumePendingCheckout()).toBeNull()
      localStorage.setItem('bjt_pending_checkout', 'yearly')
      localStorage.setItem('bjt_pending_checkout_at', String(T0 + 60_000))
      expect(consumePendingCheckout()).toBeNull()
    })

    it('keeps the plan readable in the form the sign-in page looks for', () => {
      setPendingCheckout('yearly')
      expect(localStorage.getItem('bjt_pending_checkout')).toBe('yearly')
    })
  })
})

/**
 * What `startCheckout` does with the Edge Function's answer.
 *
 * The function can now come back with a third thing besides a URL and a
 * failure: a refusal, because this customer already has a subscription Stripe
 * is billing. That has to reach the caller as a value it can act on — swallowed
 * or thrown, the user is left with a button that appeared to do nothing.
 */
describe('starting checkout', () => {
  const realLocation = window.location

  beforeEach(() => {
    invoke.mockReset()
    // jsdom refuses a real navigation, so stand in a plain object and read the
    // href we would have sent the browser to.
    Object.defineProperty(window, 'location', { value: { href: '' }, writable: true, configurable: true })
  })

  afterEach(() => {
    Object.defineProperty(window, 'location', { value: realLocation, writable: true, configurable: true })
  })

  it('sends the browser to Stripe when a session was created', async () => {
    invoke.mockResolvedValue({ data: { url: 'https://checkout.stripe.com/c/pay/cs_test_123' }, error: null })

    await expect(startCheckout('yearly')).resolves.toBe('redirecting')
    expect(window.location.href).toBe('https://checkout.stripe.com/c/pay/cs_test_123')
  })

  it('reports the refusal instead of navigating when a subscription already exists', async () => {
    invoke.mockResolvedValue({ data: { alreadySubscribed: true, subscriptionId: 'sub_123' }, error: null })

    await expect(startCheckout('yearly')).resolves.toBe('already-subscribed')
    expect(window.location.href).toBe('')
  })

  it('never sends a price or an amount — only the plan name', async () => {
    // The server picks the price from its own allowlist. If the client were the
    // one naming a price, anyone could name a cheaper one.
    invoke.mockResolvedValue({ data: { url: 'https://checkout.stripe.com/x' }, error: null })

    await startCheckout('monthly')

    expect(invoke).toHaveBeenCalledWith('create-checkout-session', { body: { plan: 'monthly', locale: expect.any(String) } })
    const body = (invoke.mock.calls[0][1] as { body: Record<string, unknown> }).body
    expect(Object.keys(body).sort()).toEqual(['locale', 'plan'])
  })

  it('sends the app language, so Checkout and its withdrawal consent are in it', async () => {
    invoke.mockResolvedValue({ data: { url: 'https://checkout.stripe.com/x' }, error: null })
    const i18n = (await import('../../i18n')).default
    await i18n.changeLanguage('de')
    try {
      await startCheckout('yearly')
      expect(invoke).toHaveBeenCalledWith('create-checkout-session', { body: { plan: 'yearly', locale: 'de' } })
    } finally {
      await i18n.changeLanguage('en')
    }
  })

  it('fails loudly when the answer contains neither a url nor a refusal', async () => {
    invoke.mockResolvedValue({ data: {}, error: null })

    await expect(startCheckout('yearly')).rejects.toThrow(/could not start checkout/i)
    expect(window.location.href).toBe('')
  })

  it('propagates a transport failure rather than pretending to redirect', async () => {
    invoke.mockResolvedValue({ data: null, error: new Error('Failed to send a request to the Edge Function') })

    await expect(startCheckout('yearly')).rejects.toThrow(/failed to send a request/i)
  })
})

describe('fetchMySubscription', () => {
  beforeEach(() => invoke.mockReset())

  it('asks get-subscription and passes the plan and amount on', async () => {
    invoke.mockResolvedValue({ data: { subscription: { plan: 'yearly', amount: 7900, currency: 'usd' } }, error: null })
    await expect(fetchMySubscription()).resolves.toEqual({ plan: 'yearly', amount: 7900, currency: 'usd' })
    expect(invoke).toHaveBeenCalledWith('get-subscription', {})
  })

  it('answers null when there is no running subscription', async () => {
    invoke.mockResolvedValue({ data: { subscription: null }, error: null })
    await expect(fetchMySubscription()).resolves.toBeNull()
  })

  it('drops a plan name it does not know but keeps the amount', async () => {
    invoke.mockResolvedValue({ data: { subscription: { plan: 'weekly', amount: 300, currency: 'usd' } }, error: null })
    await expect(fetchMySubscription()).resolves.toEqual({ plan: null, amount: 300, currency: 'usd' })
  })

  it('throws on a failed request, so the caller can stay silent instead of guessing', async () => {
    invoke.mockResolvedValue({ data: null, error: new Error('non-2xx') })
    await expect(fetchMySubscription()).rejects.toThrow('non-2xx')
  })
})
