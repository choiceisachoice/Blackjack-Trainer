import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

// `vi.hoisted`, because the mock factory below is lifted above these lines and
// would otherwise reference the spy before it exists.
const { invoke } = vi.hoisted(() => ({
  invoke: vi.fn<(name: string, opts?: unknown) => Promise<{ data: unknown; error: unknown }>>(),
}))

// The visitor's region, pinned: a dollar-zone browser for the currency test.
vi.mock('../price-currency', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../price-currency')>()),
  visitorCurrency: () => 'usd',
}))

vi.mock('./client', () => ({
  isSupabaseConfigured: true,
  requireSupabase: () => ({ functions: { invoke } }),
  supabase: { functions: { invoke } },
}))

import { setPendingCheckout, consumePendingCheckout, startCheckout, fetchMySubscription } from './billing'
import { fetchPlanPrices } from './plan-prices'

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

describe('the currency checkout is asked to bill', () => {
  beforeEach(() => invoke.mockReset())

  it('is the currency the prices were shown in, so page and till agree', async () => {
    // Shown before: none (the test above checks the body has no currency).
    invoke.mockResolvedValueOnce({
      data: {
        plans: [
          { id: 'monthly', amount: 890, currency: 'chf', interval: 'month', options: { chf: 890, usd: 999 } },
          { id: 'yearly', amount: 6900, currency: 'chf', interval: 'year', options: { chf: 6900, usd: 7900 } },
        ],
      },
      error: null,
    })
    // One currency for everyone: the price's own, even where Stripe carries
    // other fixed amounts (a regional choice once showed Americans francs).
    const plans = await fetchPlanPrices()
    expect(plans.map(p => `${p.amount} ${p.currency}`)).toEqual(['890 chf', '6900 chf'])

    invoke.mockResolvedValueOnce({ data: { url: 'https://checkout.stripe.com/x' }, error: null })
    await startCheckout('yearly')
    expect(invoke).toHaveBeenLastCalledWith('create-checkout-session', {
      body: { plan: 'yearly', locale: expect.any(String), currency: 'chf' },
    })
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
