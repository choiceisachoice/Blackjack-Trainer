import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

/** A subscription that could not be read is asked for again, without a reload. */

vi.mock('./client', () => ({
  isSupabaseConfigured: true,
  supabase: null,
  requireSupabase: () => { throw new Error('not used in this test') },
}))

// The module installs its listeners on import, as in the app.
const { UPLOAD_RETRY_MIN_MS, RENEWAL_ASK_AFTER_MS, RENEWAL_ASK_GAP_MS } = await import('./cloud-sync')
const { useEntitlementStore } = await import('../../store/entitlement-store')
const { useAuthStore } = await import('../../store/auth-store')

const load = vi.fn(async () => {})

beforeEach(() => {
  vi.useFakeTimers()
  load.mockClear()
  useAuthStore.setState({ status: 'signedIn' })
  useEntitlementStore.setState({ failed: false, status: 'free', currentPeriodEnd: null, loadEntitlement: load })
})

afterEach(() => {
  useEntitlementStore.setState({ failed: false, status: 'free', currentPeriodEnd: null })
  vi.useRealTimers()
})

describe('after a failed subscription load', () => {
  it('asks again when the network is back', () => {
    useEntitlementStore.setState({ failed: true })
    window.dispatchEvent(new Event('online'))
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('asks again by itself after a while', () => {
    useEntitlementStore.setState({ failed: true })
    vi.advanceTimersByTime(UPLOAD_RETRY_MIN_MS)
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('leaves an answered question alone', () => {
    window.dispatchEvent(new Event('online'))
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(UPLOAD_RETRY_MIN_MS * 4)
    expect(load).not.toHaveBeenCalled()
  })

  it('does not ask for somebody who has signed out', () => {
    useEntitlementStore.setState({ failed: true })
    useAuthStore.setState({ status: 'signedOut' })
    vi.advanceTimersByTime(UPLOAD_RETRY_MIN_MS)
    expect(load).not.toHaveBeenCalled()
  })
})

describe('when the paid period ends while the app is open', () => {
  const MINUTE = 60_000

  it('asks for the renewed period shortly after the end, and once more', () => {
    useEntitlementStore.setState({ status: 'active', currentPeriodEnd: Date.now() + MINUTE })
    vi.advanceTimersByTime(MINUTE)
    expect(load).not.toHaveBeenCalled()
    vi.advanceTimersByTime(RENEWAL_ASK_AFTER_MS[0])
    expect(load).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(RENEWAL_ASK_AFTER_MS[1] - RENEWAL_ASK_AFTER_MS[0])
    expect(load).toHaveBeenCalledTimes(2)
    // A subscription that really lapsed keeps its old end: no polling.
    vi.advanceTimersByTime(60 * MINUTE)
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('stops once the answer brings the new end', () => {
    useEntitlementStore.setState({ status: 'active', currentPeriodEnd: Date.now() + MINUTE })
    load.mockImplementationOnce(async () => {
      useEntitlementStore.setState({ currentPeriodEnd: Date.now() + 30 * 24 * 60 * MINUTE })
    })
    vi.advanceTimersByTime(MINUTE + RENEWAL_ASK_AFTER_MS[0])
    expect(load).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(10 * MINUTE)
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('asks on return to the tab, at most once a minute', () => {
    useEntitlementStore.setState({ status: 'active', currentPeriodEnd: Date.now() - 60 * MINUTE })
    document.dispatchEvent(new Event('visibilitychange'))
    document.dispatchEvent(new Event('visibilitychange'))
    expect(load).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(RENEWAL_ASK_GAP_MS)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('does not ask while the period is still running', () => {
    useEntitlementStore.setState({ status: 'active', currentPeriodEnd: Date.now() + 60 * MINUTE })
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('online'))
    expect(load).not.toHaveBeenCalled()
  })
})
