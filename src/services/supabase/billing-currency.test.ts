import { describe, it, expect, beforeEach, vi } from 'vitest'

// `vi.hoisted`, because the mock factory below is lifted above these lines and
// would otherwise reference the spy before it exists.
const { invoke } = vi.hoisted(() => ({
  invoke: vi.fn<(name: string, opts?: unknown) => Promise<{ data: unknown; error: unknown }>>(),
}))

// The visitor's region, pinned: a dollar-zone browser, so a regional choice
// would show here as 'usd' instead of the price's own currency.
vi.mock('../price-currency', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../price-currency')>()),
  visitorCurrency: () => 'usd',
}))

vi.mock('./client', () => ({
  isSupabaseConfigured: true,
  requireSupabase: () => ({ functions: { invoke } }),
  supabase: { functions: { invoke } },
}))

import { startCheckout } from './billing'
import { fetchPlanPrices } from './plan-prices'

/**
 * Kept apart from `billing.test.ts` on purpose: once prices have been shown,
 * `plan-prices` remembers their currency for the rest of the module's life, and
 * every later checkout body carries it. In a file of its own that memory cannot
 * leak into the tests that expect a body without a currency, whatever order the
 * tests run in.
 */
describe('the currency checkout is asked to bill', () => {
  beforeEach(() => invoke.mockReset())

  it('is the currency the prices were shown in, so page and till agree', async () => {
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
