import { describe, it, expect, beforeEach } from 'vitest'
import { setPendingCheckout, consumePendingCheckout } from '../../services/supabase/billing'
import { peekPendingCheckout } from './pending-checkout'

beforeEach(() => { localStorage.clear() })

describe('peekPendingCheckout', () => {
  it('reads what setPendingCheckout wrote, without taking it away', () => {
    expect(peekPendingCheckout()).toBeNull()
    setPendingCheckout('yearly')
    expect(peekPendingCheckout()).toBe('yearly')
    // Still there for the resume after sign-in.
    expect(consumePendingCheckout()).toBe('yearly')
    expect(peekPendingCheckout()).toBeNull()
  })
  it('forgets a choice made more than an hour ago, as the resume does', () => {
    setPendingCheckout('monthly')
    localStorage.setItem('bjt_pending_checkout_at', String(Date.now() - 61 * 60 * 1000))
    expect(peekPendingCheckout()).toBeNull()
    expect(consumePendingCheckout()).toBeNull()
  })
})
