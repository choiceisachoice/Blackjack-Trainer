import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

/** A subscription that could not be read is asked for again, without a reload. */

vi.mock('./client', () => ({
  isSupabaseConfigured: true,
  supabase: null,
  requireSupabase: () => { throw new Error('not used in this test') },
}))

// The module installs its listeners on import, as in the app.
const { UPLOAD_RETRY_MIN_MS } = await import('./cloud-sync')
const { useEntitlementStore } = await import('../../store/entitlement-store')
const { useAuthStore } = await import('../../store/auth-store')

const load = vi.fn(async () => {})

beforeEach(() => {
  vi.useFakeTimers()
  load.mockClear()
  useAuthStore.setState({ status: 'signedIn' })
  useEntitlementStore.setState({ failed: false, loadEntitlement: load })
})

afterEach(() => {
  useEntitlementStore.setState({ failed: false })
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
